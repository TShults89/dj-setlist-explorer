import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createHash} from 'node:crypto';
import {workerProgram} from './bundle.mjs';

const [checkout,artifact,playlistFixture]=process.argv.slice(2);
const {chromium}=createRequire(resolve(checkout,'package.json'))('playwright');
const code=await workerProgram(checkout),sha=bytes=>createHash('sha256').update(bytes).digest('hex');
const browser=await chromium.launch(),context=await browser.newContext({offline:true});
const page=await context.newPage(),requests=[];
await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});
await page.goto(pathToFileURL(resolve(artifact)).href);
await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
const cdp=await context.newCDPSession(page),system=await browser.newBrowserCDPSession();
const mainHeap=()=>cdp.send('Runtime.getHeapUsage');
async function rss(){
 const {processInfo}=await system.send('SystemInfo.getProcessInfo');
 const rows=await Promise.all(processInfo.map(async ({type,id})=>{
  const text=await readFile('/proc/'+id+'/status','utf8').catch(()=>null);
  return {type,rssKiB:text?Number(text.match(/^VmRSS:\s+(\d+)/m)?.[1]||0):null};
 }));
 return {rssKiB:rows.reduce((sum,row)=>sum+(row.rssKiB||0),0),processes:rows};
}
let sequence=0;
async function workerHeap(){
 const target=(await cdp.send('Target.getTargets')).targetInfos.find(row=>row.type==='worker'&&row.url.startsWith('blob:'));
 if(!target)return {unavailable:'Single dedicated worker target was not exposed by Chromium CDP.'};
 let sessionId;
 try{
  ({sessionId}=await cdp.send('Target.attachToTarget',{targetId:target.targetId,flatten:false}));
  const id=++sequence;
  return await new Promise((ok,fail)=>{
   const end=()=>{
    clearTimeout(timer);
    cdp.off('Target.receivedMessageFromTarget',receive);
   };
   const receive=message=>{
    if(message.sessionId!==sessionId)return;
    const response=JSON.parse(message.message);
    if(response.id!==id)return;
    end();
    if(response.error)fail(Error(response.error.message));
    else ok(response.result);
   };
   const timer=setTimeout(()=>{end();fail(Error('Worker CDP heap response unavailable.'));},1000);
   cdp.on('Target.receivedMessageFromTarget',receive);
   cdp.send('Target.sendMessageToTarget',{sessionId,message:JSON.stringify({id,method:'Runtime.getHeapUsage'})}).catch(error=>{end();fail(error);});
  });
 }catch(error){return {unavailable:error.message};}
 finally{if(sessionId)await cdp.send('Target.detachFromTarget',{sessionId}).catch(()=>{});}
}
function xml(count,suffix=''){
 const track=(id,i)=>{
  const location=i===1?'apple-music://synthetic/nosound':i===2?'file://localhost/synthetic/%53ampler/a.mp3':
   'file://localhost/synthetic/Apple%20Music/Echo'+i+'.wav';
  return '<TRACK TrackID="'+id+'" Name="Synthetic Écho '+i+'" Artist="Fictional A &amp; B" AverageBpm="'+
   (i===0?'126,5':i===3?'0':'126')+'" TotalTime="240" Kind="WAV" Tonality="8A" Location="'+location+'"'+
   (i===0?' Remixer="Fictional Cobalt" Mix="Remix"':'')+'/>';
 };
 return '<?xml version="1.0" encoding="UTF-8"?><DJ_PLAYLISTS><COLLECTION Entries="'+count+'">'+
  Array.from({length:count},(_,i)=>track(i===0?'0007':i===1?'9007199254740993':String(i+8),i)).join('')+
  '</COLLECTION>'+suffix+'</DJ_PLAYLISTS>';
}
await page.evaluate(source=>{
 const url=URL.createObjectURL(new Blob([source],{type:'text/javascript'}));
 const w=new Worker(url),messages=[],start=new Map(),transfers=new Map(),longTasks=[],phases=[];
 performance.setResourceTimingBufferSize(100);
 if(PerformanceObserver.supportedEntryTypes.includes('longtask')){
  const observer=new PerformanceObserver(records=>longTasks.push(...records.getEntries().map(e=>({start:e.startTime,duration:e.duration}))));
  observer.observe({type:'longtask',buffered:false});
 }
 let active=0,current=null;
 w.onmessage=({data})=>{
  if(data.kind==='transferred'&&data.id===active){
   current=data.catalog;
   transfers.get(data.id)?.(performance.now());
  }
  const {catalog,...receipt}=data;
  messages.push({...receipt,elapsed:performance.now()-start.get(data.id)});
 };
 window.workerReplay={
  send(kind,id,mode,text){if(kind==='parse'){active=id;start.set(id,performance.now());}
   w.postMessage({kind,id,mode,file:text===undefined?null:new File([text],'synthetic-worker.xml')});},
  messages,longTasks,phases,transfers, catalog:()=>current, clear:()=>{current=null;},
  stop:()=>{w.terminate();URL.revokeObjectURL(url);}
 };
},code);
const waitReceipt=async(id,kind)=>{
 await page.waitForFunction(({id,kind})=>workerReplay.messages.some(m=>m.id===id&&(m.kind===kind||m.kind==='rejected')),{id,kind});
 return page.evaluate(({id,kind})=>workerReplay.messages.find(m=>m.id===id&&(m.kind===kind||m.kind==='rejected')),{id,kind});
};
const readDigest=()=>page.evaluate(async()=>{
 const result=workerReplay.catalog(), bytes=new TextEncoder().encode(JSON.stringify(result));
 const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join('');
 return {hash,length:result.length,ids:result.slice(0,3).map(t=>t.id)};
});
const startPayload=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
const phase=label=>page.evaluate(label=>workerReplay.phases.push({label,at:performance.now()}),label);
const reports=[];
let id=0;
try{
 for(const count of [3206,10000,100000]){
  const input=xml(count);
  await phase('production DOM reference '+count);
  const legacy=await page.evaluate(async text=>{
   const previous=extractRekordboxXML(text);
   window.oldCatalog=previous;
   const bytes=new TextEncoder().encode(JSON.stringify(previous));
   return {hash:Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),b=>b.toString(16).padStart(2,'0')).join(''),length:previous.length};
  },input);
  const retain=await mainHeap();
  await page.evaluate(()=>{window.savedOld=window.oldCatalog;window.oldCatalog=null;});
  for(const mode of ['tokenizer','candidate','concurrent']){
   if(mode==='concurrent')await page.evaluate(()=>{window.oldCatalog=window.savedOld;window.savedOld=null;});
   else await page.evaluate(()=>{window.savedOld=null;window.oldCatalog=null;});
   const request=++id;
   const before={main:await mainHeap(),worker:await workerHeap(),processes:await rss()};
   await phase('worker input and '+mode+' '+count);
   await page.evaluate(({id,mode,input})=>workerReplay.send('parse',id,mode==='tokenizer'?'tokenizer':'catalog',input),{id:request,mode,input});
   const first=await waitReceipt(request,'chunk');
   assert.equal(first.kind,'chunk',JSON.stringify(first));
   const during={main:await mainHeap(),worker:await workerHeap(),processes:await rss()};
   const ready=await waitReceipt(request,'ready');
   assert.equal(ready.kind,'ready',JSON.stringify(ready));
   assert.equal(ready.stats.tracks,count);
   const workerHeld={main:await mainHeap(),worker:await workerHeap(),processes:await rss()};
   let afterCopy=null,copyTime=null;
   if(mode!=='tokenizer'){
    await phase('structured clone '+mode+' '+count);
    copyTime=await page.evaluate(id=>new Promise(resolve=>{
     const started=performance.now();
     workerReplay.transfers.set(id,done=>{workerReplay.transfers.delete(id);resolve(done-started);});
     workerReplay.send('transfer',id);
    }),request);
    afterCopy={main:await mainHeap(),worker:await workerHeap(),processes:await rss()};
    await phase('main-thread exact digest '+mode+' '+count);
    const actual=await readDigest();
    assert.equal(actual.hash,legacy.hash);
    assert.equal(actual.length,count);
    assert.deepEqual(actual.ids,['0007','9007199254740993','10']);
   }
   await page.evaluate(id=>{workerReplay.send('release',id);workerReplay.clear();},request);
   await waitReceipt(request,'released');
   const released={main:await mainHeap(),worker:await workerHeap(),processes:await rss()};
   reports.push({count,mode,inputSha256:sha(input),priorCatalogHeap:retain,chunks:ready.chunks,stats:ready.stats,
    parseMs:ready.elapsed,cloneAndReceiveMs:copyTime,legacyDigest:legacy.hash,before,during,workerHeld,afterCopy,released});
   if(mode==='candidate'){
    await phase('production DOM reference for concurrent old catalog '+count);
    await page.evaluate(text=>{window.savedOld=extractRekordboxXML(text);},input);
   }
  }
  await page.evaluate(()=>{window.oldCatalog=null;window.savedOld=null;});
 }
 const ordered=++id,fixture=await readFile(playlistFixture,'utf8');
 await phase('playlist grammar and negative controls');
 await page.evaluate(({id,fixture})=>workerReplay.send('parse',id,'playlist',fixture),{id:ordered,fixture});
 const grammar=(await waitReceipt(ordered,'ready')).playlists;
 assert.deepEqual(grammar.leaves.map(l=>l.mode),['0','1']);
 assert.deepEqual(grammar.leaves[0].entries.map(e=>e.rawKey),['007','0007','007','7']);
 assert.deepEqual(grammar.leaves[0].ordinals,[0,0]);
 assert.deepEqual(grammar.leaves[1].ordinals,[0,1]);
 assert.ok(grammar.leaves[1].entries[0].rawKey.includes('%C3%89cho'));
 for(const mutation of [
  fixture.replace('KeyType="1"','KeyType="9"'),
  fixture.replace('Type="0" Count="2"','Type="0" Count="1"'),
  fixture.replace('<TRACK Key="7" />','<TRACK Key="7"><TRACK Key="007"/></TRACK>'),
  xml(100001),xml(2).replace('126,5','0x7e'),xml(2).replace('DJ_PLAYLISTS','BROKEN')
 ]){
  const bad=++id;
  await page.evaluate(({id,mutation})=>workerReplay.send('parse',id,'playlist',mutation),{id:bad,mutation});
  assert.equal((await waitReceipt(bad,'ready')).kind,'rejected');
 }
 const rejectedMemory={main:await mainHeap(),worker:await workerHeap(),processes:await rss()};
 const cancelling=++id,replacement=++id;
 await phase('worker cancellation and supersession');
 await page.evaluate(({id,input})=>workerReplay.send('parse',id,'catalog',input),{id:cancelling,input:xml(100000)});
 await waitReceipt(cancelling,'chunk');
 const cancellationStart=await page.evaluate(({id,next,input})=>{
  const started=performance.now();
  workerReplay.send('cancel',id);
  workerReplay.send('parse',next,'catalog',input);
  return started;
 },{id:cancelling,next:replacement,input:xml(3206)});
 await waitReceipt(cancelling,'cancelled');
 const cancellationLatencyMs=await page.evaluate(start=>performance.now()-start,cancellationStart);
 assert.equal((await waitReceipt(replacement,'ready')).stats.tracks,3206);
 assert.equal(await page.evaluate(id=>workerReplay.messages.some(m=>m.id===id&&['ready','transferred'].includes(m.kind)),cancelling),false);
 assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),startPayload);
 assert.deepEqual(requests,[]);
 console.log(JSON.stringify({artifactSha256:sha(await readFile(artifact)),workerSha256:sha(code),browser:browser.version(),
  reports,grammar,rejectedCases:6,rejectedMemory,cancellationLatencyMs,lateSuppression:true,unchangedProductionPayload:true,
  longTasks:await page.evaluate(()=>workerReplay.longTasks.map(task=>({...task,
   phase:[...workerReplay.phases].reverse().find(mark=>mark.at<=task.start)?.label??'setup'}))),zeroOutbound:true},null,2));
}finally{await page.evaluate(()=>workerReplay.stop()).catch(()=>{});await browser.close();}
