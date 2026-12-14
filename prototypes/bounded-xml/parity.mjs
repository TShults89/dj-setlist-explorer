import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {performance} from 'node:perf_hooks';
import {setImmediate as eventTurn} from 'node:timers/promises';
import {LIMITS, readCollection, createImportGate} from './parser.mjs';
import {legacyProjection} from './projection.mjs';

const checkout=resolve(process.argv[2]||'.');
const build=pathToFileURL(resolve(process.argv[3]));
const load=path=>import(pathToFileURL(resolve(checkout,path)));
const {makeCatalog,toXml}=await load('tests/helpers/synthetic.mjs');
const {chromium}=await load('node_modules/playwright/index.mjs');
const settings={...await legacyProjection(checkout),yieldTask:()=>eventTurn()};
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const browser=await chromium.launch(), page=await browser.newPage({offline:true});
const requests=[];
await page.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
await page.goto(build.href);
await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');

const rows=[];
function synthetic(count){
 return toXml(makeCatalog(count)).replace('TrackID="1"','TrackID="0001" Remixer="Fictional Marais" Mix="Remix"')
  .replace('TrackID="2"','TrackID="9007199254740993"')
  .replace('AverageBpm="120"','AverageBpm="120,25"')
  .replace('AverageBpm="121"','AverageBpm="0"')
  .replace('Synthetic Track 00001','Synthetic Écho &amp; &#x1F3B6;');
}
function peak(phase,before,now){
 return {phase,heapBefore:before.heapUsed,heapDuring:now.heapUsed,rssBefore:before.rss,rssDuring:now.rss};
}
let previous=null;
try{
 for(const count of [3206,10_000]){
  const xml=synthetic(count), file=new Blob([xml]), before=process.memoryUsage();
  let observed=before, frames=0,maxTurnMs=0,last=performance.now();
  const parsed=await readCollection(file,{...settings,onChunk:()=>{
   const memory=process.memoryUsage();
   if(memory.heapUsed>observed.heapUsed)observed=memory;
  },yieldTask:async()=>{await eventTurn();const now=performance.now();maxTurnMs=Math.max(maxTurnMs,now-last);last=now;frames++;}});
  const legacy=await page.evaluate(text=>JSON.stringify(extractRekordboxXML(text)),xml);
  assert.equal(JSON.stringify(parsed.catalog),legacy);
  assert.equal(parsed.catalog[0].id,'0001');
  assert.equal(parsed.catalog[1].id,'9007199254740993');
  assert.equal(parsed.catalog[0].versionEvidence.remixer,'Fictional Marais');
  const concurrent=process.memoryUsage();
  rows.push({count,sha256:hash(legacy),fileSha256:hash(xml),stats:parsed.stats,frames,maxTurnMs,
   combinedCatalogEntries:(previous?.length||0)+parsed.catalog.length,
   memory:[peak('tokenization plus growing catalog and existing catalog',before,observed),
           peak('normalized catalog and retained old catalog',before,concurrent)]});
  previous=parsed.catalog;
 }
 const small='<DJ_PLAYLISTS><COLLECTION Entries="1"><TRACK TrackID="007" Name="Synthetic &quot;Écho&quot;" Artist="Fictional" TotalTime="240"/></COLLECTION></DJ_PLAYLISTS>';
 const tiny=await readCollection(new Blob([small]),{...settings,chunkBytes:3});
 assert.equal(tiny.catalog[0].title,'Synthetic "Écho"');
 const namespaced=small.replace(/<(\/?)(DJ_PLAYLISTS|COLLECTION|TRACK)/g,'<$1r:$2')
  .replace('<r:DJ_PLAYLISTS>','<r:DJ_PLAYLISTS xmlns:r="urn:synthetic:rekordbox">');
 assert.equal(JSON.stringify((await readCollection(new Blob([namespaced]),settings)).catalog),
  await page.evaluate(text=>JSON.stringify(extractRekordboxXML(text)),namespaced));
 const original=JSON.stringify(previous), store={catalog:previous};
 const gate=createImportGate(result=>{store.catalog=result.catalog;});
 let release;
 const blocked=gate.run(async () => {await new Promise(resolve=>{release=resolve;});return tiny;});
 gate.cancel();
 release();
 assert.deepEqual(await blocked,{status:'discarded'});
 assert.equal(JSON.stringify(store.catalog),original);
 let releaseOlder;
 const older=gate.run(async()=>{await new Promise(resolve=>{releaseOlder=resolve;});return {catalog:[]};});
 const latest=gate.run(signal=>readCollection(new Blob([small]),{...settings,signal}));
 assert.deepEqual(await latest,{status:'accepted'});
 assert.equal(store.catalog[0].id,'007');
 releaseOlder();
 assert.deepEqual(await older,{status:'discarded'});
 assert.equal(store.catalog[0].id,'007');
 const controller=new AbortController();
 let chunks=0;
 await assert.rejects(readCollection(new Blob([synthetic(10000)]),{...settings,signal:controller.signal,
  onChunk:()=>{if(++chunks===1)controller.abort();}}),{name:'AbortError'});
 assert.equal(chunks,1);
 const failures=[
  [small.replace('TrackID="007"','TrackID="007" TrackID="008"'),{},/Duplicate/],
  [small.replace('</TRACK>','').replace('</COLLECTION>','</WRONG>'),{},/unbalanced/],
  [small.replace('Synthetic','Synthetic &xx;'),{},/entity/],
  [small.replace('<TRACK','<r:TRACK'),{},/namespace prefix/],
  [small.replace('<TRACK','<TRACK xmlns:a="urn:synthetic" xmlns:b="urn:synthetic" a:x="a" b:x="b"'),{},/Duplicate expanded/],
  [small.replace('<DJ_PLAYLISTS>','<!--bad---><DJ_PLAYLISTS>'),{},/Invalid XML comment/],
  [small.replace('<DJ_PLAYLISTS>','<!DOCTYPE DJ_PLAYLISTS><DJ_PLAYLISTS>'),{},/DTD/],
  [small.replace('Entries="1"','Entries="2"'),{},/Incomplete entries/],
  [small.replace('TrackID="007"','TrackID=""'),{},/Invalid ID/],
  [small.replace('TotalTime="240"','TotalTime="2.5"'),{},/Invalid TotalTime/],
  [small.replace('TotalTime="240"','Location="https://fixture.invalid"'),{},/Unsupported media/],
  [small.replace('Synthetic','Synthetic'+'A'.repeat(17000)),{},/oversized XML attribute/],
  [small,{limits:{...LIMITS,bytes:10}},/file byte ceiling/],
  [small,{limits:{...LIMITS,depth:1}},/nesting ceiling/],
  [small,{limits:{...LIMITS,elements:2}},/element or nesting ceiling/],
  [new Uint8Array([0x3c,0xff,0x3e]),{},/valid for encoding UTF-8/i],
 ];
 for(const [input,mod,reason] of failures)await assert.rejects(readCollection(new Blob([input]),{...settings,...mod}),reason);
 assert.deepEqual(requests,[]);
 console.log(JSON.stringify({buildSha256:hash(await readFile(build)),browser:browser.version(),rows,
  splitUtf8:true,namespacedProjectionParity:true,rejectedInputs:failures.length,cancelledAtChunk:chunks,latePromotionSuppressed:true,priorExactBeforeCommit:true,zeroOutbound:true},null,2));
}finally{await browser.close();}
