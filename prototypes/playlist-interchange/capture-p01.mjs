import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const [checkout,html,xml]=process.argv.slice(2).map(input=>resolve(input));
const {chromium}=await import(pathToFileURL(resolve(checkout,'node_modules/playwright/index.mjs')));
const bytes=await readFile(xml),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const browser=await chromium.launch();
try{
 const context=await browser.newContext({offline:true}),page=await context.newPage(),outbound=[];
 await context.route(/^https?:\/\//,route=>{outbound.push(route.request().url());return route.abort();});
 await page.goto(pathToFileURL(html).href);
 await page.locator('#source').setInputFiles({name:'synthetic-p02.xml',mimeType:'text/xml',buffer:bytes});
 await page.waitForFunction(()=>Boolean(revision));
 const output={sourceSha256:await page.evaluate(()=>snapshot.sourceSha256),revisions:{},prototypeSha256:sha(await readFile(html))};
 const rows=kind=>page.evaluate(kind=>{
  const entries=kind==='original'?original.entries:revision.entries();
  return entries.map(row=>({occurrenceId:row.occurrenceId,rawKey:row.rawKey,id:row.track?.id??null,state:row.state}));
 },kind);
 for(const mode of ['0','1']){
  if(mode==='1'){
   await page.locator('#playlist').selectOption('1');
   await page.getByRole('button',{name:'Discard edits'}).click();
   await page.waitForFunction(()=>original.mode==='1');
  }
  const original=await rows('original');
  const startingDigest=await page.evaluate(()=>revision.checksum());
  // Move the third occurrence up two slots, then remove the extra fourth
  // ID-mode occurrence. The prototype keeps Original immutable.
  for(const position of [3,2])await page.getByRole('button',{name:'Move up revision row '+position,exact:true}).click();
  if(mode==='0')await page.getByRole('button',{name:'Remove revision row 4',exact:true}).click();
  const edited=await rows('edited');
  const revisionDigest=await page.evaluate(()=>revision.checksum());
  assert.deepEqual(edited,[original[2],original[0],original[1]]);
  assert.deepEqual(await rows('original'),original);
  assert.notEqual(revisionDigest,startingDigest);
  output.revisions[mode]={original,edited,startingDigest,revisionDigest};
 }
 assert.equal(output.sourceSha256,sha(bytes));
 assert.deepEqual(outbound,[]);
 console.log(JSON.stringify({...output,zeroOutbound:true},null,2));
}finally{await browser.close();}
