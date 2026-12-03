import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';
import {versionXml} from '../helpers/version-evidence.mjs';

const engine=process.env.DJ_C10_ENGINE||'chromium';
const measure=process.env.DJ_C10_PROFILE==='1';
const http=/^https?:\/\//;
const hash=text=>createHash('sha256').update(text).digest('hex');
let browser,url,digest,fileOffline=true;
before(async()=>{
 url=process.env.DJ_C10_HTML?pathToFileURL(process.env.DJ_C10_HTML).href:(await build()).href;
 digest=hash(await readFile(new URL(url)));
 if(measure)assert.equal(engine,'chromium','heap sampling requires Chromium CDP');
 browser=await {chromium,firefox,webkit}[engine].launch({executablePath:engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined});
 if(engine==='webkit'){
  const probe=await browser.newContext({offline:true});
  await probe.route(http,route=>route.abort());
  try{await (await probe.newPage()).goto(url);}catch{fileOffline=false;}
  finally{await probe.close();}
 }
});
after(()=>browser?.close());

const nav=(p,screen)=>p.locator('.application-nav [data-application-screen="'+screen+'"]').click();
const close=(p,id)=>p.locator('#'+id+' [data-editor-close]').click();
const exact=(p,withUndo=true)=>p.evaluate(withUndo=>JSON.stringify(payloadFromSession(null,withUndo)),withUndo);
const payloadFromUndo=p=>p.evaluate(()=>JSON.stringify(payloadFromSession().importUndo));
const force=p=>p.evaluate(()=>flushAutoSave(true));
const ready=p=>p.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const choose=p=>p.locator('#homeImportDialog #newXmlFile');
const undo=p=>p.locator('#homeImportDialog #undoXmlImport');
const graph=p=>p.evaluate(()=>{
 const nodes=new Set(),catalogs=new Set();
 for(let cursor=undoState;cursor;cursor=cursor.undoState){
  if(nodes.has(cursor))throw Error('Import Undo ancestry cycle');
  nodes.add(cursor);
  catalogs.add(cursor.portable?.library||cursor.library);
 }
 const payload=payloadFromSession().importUndo;
 return {depth:nodes.size,priorCatalogs:catalogs.size,includesActive:catalogs.has(library),
  portableDepth:payload?(payload.importUndo?2:1):0,undoEnabled:!document.getElementById('undoXmlImport').disabled,
  latestRevision:undoState?.portable?.info.revision??undoState?.libraryInfo?.revision??null};
});
function catalog(count){
 const tracks=makeCatalog(count);
 if(count===10000)tracks[0].xml={Remixer:'Fictional Cobalt',Mix:'Extended Remix'};
 return tracks;
}
async function open(t){
 const context=await browser.newContext({offline:fileOffline,acceptDownloads:true,viewport:{width:1200,height:900}});
 const requests=[],errors=[],dialogs=[];
 await context.route(http,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{
  dialogs.push(d.message());
  return d.type()==='beforeunload'?d.accept():d.dismiss();
 });});
 t.after(async()=>{await context.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 const p=await context.newPage();await p.goto(url);await ready(p);
 return {p,context,dialogs};
}
async function importDialog(p){
 const dialog=p.locator('#homeImportDialog');
 if(!await dialog.evaluate(el=>el.open)){
  await nav(p,'home');
  await p.locator('[data-home-task="homeImportDialog"]').click();
 }
}
async function upload(p,name,xml,mode){
 await importDialog(p);
 await p.locator('#xmlImportMode').selectOption(mode);
 await choose(p).setInputFiles({name,mimeType:'text/xml',buffer:Buffer.from(xml)});
 await p.waitForFunction(()=>!importBusy);
}
async function acceptXml(p,tracks,revision,mode='update'){
 const name='synthetic-c10-'+revision+'.xml';
 const rows=tracks.map((track,i)=>i===0?{...track,bpm:120+revision}:track);
 await upload(p,name,versionXml(rows),mode);
 assert.match(await p.locator('#libraryImportMessage').textContent(),/^ACTIVE LIBRARY VERIFIED:/);
 await p.waitForFunction(({name,count})=>libraryInfo.name===name&&library.length===count,{name,count:rows.length});
}
async function protectedSet(p,tracks){
 await acceptXml(p,tracks,0,'new');
 await close(p,'homeImportDialog');
 await p.locator('#appStartNewSet').click();
 await p.locator('#buildSetName').fill('Synthetic C10 protected set');
 await p.locator('[data-build-open="buildTracks"]').click();
 await p.locator('#buildTrackSearch').fill(tracks[0].title);
 await p.locator('[data-build-add-track="1"]').click();
 await p.locator('#buildTracks [data-build-close]').click();
 await p.locator('[data-build-track="1"][data-placement-field="placement"]').selectOption('opening');
 await p.locator('[data-build-track="1"][data-placement-field="locked"]').check();
 await p.locator('#buildGenerate').click();
 await p.locator('#application-editor').waitFor();
 await p.evaluate(()=>{
  setSongLock(playlist[3].id,'keep');
  setTrackEnergy(playlist[3].id,8);
  moveTrack(5,7);
  addArtist('Fictional Producer 01');
  setRecommendationExclusion(library.find(track=>!playlist.some(chosen=>chosen.id===track.id)),'recording');
 });
 const start=JSON.parse(await exact(p));
 assert.equal(start.session.frame.playlist[0],'1');
 assert.ok(start.session.frame.cfg.mustPlay[0]?.locked);
 assert.ok(start.session.frame.cfg.locks.some(lock=>lock.mode==='keep'));
 assert.ok(start.session.frame.cfg.manualOrder?.length);
 assert.ok(start.session.history.manualUndo.length);
 assert.equal(start.session.frame.cfg.preferredArtists[0],'Fictional Producer 01');
 assert.ok(Object.keys(start.session.frame.cfg.energyRatings).length);
 assert.ok(start.exclusions?.entries.length);
 assert.equal(start.importUndo,null,'New Set begins with no Import Undo');
}
async function heap(p,cdp,step){
 assert.equal(await force(p),true);
 await cdp.send('HeapProfiler.collectGarbage');
 const {usedSize,totalSize,embedderHeapUsedSize,backingStorageSize}=await cdp.send('Runtime.getHeapUsage');
 return {step,usedSize,totalSize,embedderHeapUsedSize,backingStorageSize};
}

for(const [count,updates] of [[3206,8],[10000,20]])test(`C10 ${count} tracks: confirmed XML updates retain exactly one latest Undo`,async t=>{
 const {p,context}=await open(t),tracks=catalog(count);
 await protectedSet(p,tracks);
 const cdp=measure?await context.newCDPSession(p):null;
 const browserInfo=cdp?await cdp.send('Browser.getVersion'):null;
 const samples=cdp?[await heap(p,cdp,0)]:[];
 const checkpoints=[];
 let expectedPrevious,current;
 const start=performance.now();
 for(let step=1;step<=updates;step++){
  expectedPrevious=await exact(p,false);
  await acceptXml(p,tracks,step);
  const actualPrevious=await payloadFromUndo(p);
  assert.equal(actualPrevious,expectedPrevious,'portable Undo must contain the immediately preceding exact payload');
  if([1,2,8,20].includes(step)){
   current=await exact(p);
   const runtime=await graph(p);
   const previousInfo=JSON.parse(expectedPrevious).info;
   assert.equal(runtime.latestRevision,previousInfo.revision);
   assert.equal(runtime.portableDepth,1);assert.equal(runtime.undoEnabled,true);assert.equal(runtime.includesActive,false);
   checkpoints.push({step,...runtime,previousSha256:hash(expectedPrevious),currentSha256:hash(current)});
   if(cdp)samples.push(await heap(p,cdp,step));
  }
 }
 const updatesMs=Math.round(performance.now()-start);
 assert.equal(await force(p),true);
 const verified=await p.evaluate(async()=>{
  const {payload}=await validateRecoveryRecord(await readRecoveryRecord(autoLastSaved.id));
  delete payload.integrity;
  return JSON.stringify(payload);
 });
 assert.equal(verified,current);
 await undo(p).click();
 assert.match(await p.locator('#libraryImportMessage').textContent(),/^Reverted to previous library/);
 const rolledBack=await exact(p);
 assert.equal(rolledBack,expectedPrevious);
 assert.equal(await undo(p).isDisabled(),true);
 assert.deepEqual(await graph(p),{depth:0,priorCatalogs:0,includesActive:false,portableDepth:0,undoEnabled:false,latestRevision:null});
 if(cdp)samples.push(await heap(p,cdp,'after-undo'));
 t.diagnostic(JSON.stringify({finding:'WB-IMPORT-CHAIN',engine,digest,count,updates,checkpoints,updatesMs,
  afterUndoSha256:hash(rolledBack),verifiedSha256:hash(verified),zeroOutbound:true}));
 if(cdp)t.diagnostic(JSON.stringify({measurement:'chromium-renderer-cdp',digest,count,browserInfo,samples,updatesMs}));
 assert.deepEqual(checkpoints.map(c=>[c.depth,c.priorCatalogs]),checkpoints.map(()=>[1,1]),'one-step Undo must retain only one prior runtime catalog');
});

async function saveAs(p,name){
 await nav(p,'home');
 await p.locator('#projectSaveAs').click();
 await p.locator('#projectName').fill(name);
 await p.locator('#projectNameForm [type=submit]').click();
 await p.waitForFunction(name=>activeProject?.name===name&&!projectBusy&&!projectSaveAsOpen,name);
 return p.evaluate(()=>activeProject.id);
}
const project=(p,id)=>p.evaluate(async id=>JSON.stringify(await readProject(id)),id);
const recovery=(p,id)=>p.evaluate(async id=>JSON.stringify(await readRecoveryRecord(id)),id);
const storage=p=>p.evaluate(()=>JSON.stringify(Object.entries(localStorage).sort(([a],[b])=>a.localeCompare(b))));
const notice=p=>p.locator('#libraryImportMessage').textContent();
async function fresh(context,source=url){
 const p=await context.newPage();await p.goto(source);await ready(p);return p;
}
async function openNamed(p,name){
 await nav(p,'home');
 await p.getByRole('button',{name:'Open '+name,exact:true}).click();
 await p.waitForFunction(name=>activeProject?.name===name&&!projectBusy,name);
}
async function assertLatest(p,expected){
 assert.equal(await payloadFromUndo(p),expected);
 const runtime=await graph(p);
 assert.equal(runtime.depth,1);
 assert.equal(runtime.priorCatalogs,1);
 assert.equal(runtime.portableDepth,1);
 assert.equal(runtime.undoEnabled,true);
 assert.equal(runtime.includesActive,false);
}

for(const count of [3206,10000])test(`C10 ${count} tracks: rejected, stale and storage-failed updates preserve usable Undo`,async t=>{
 const {p,dialogs}=await open(t),tracks=catalog(count);
 await protectedSet(p,tracks);
 await acceptXml(p,tracks,1);
 assert.equal(await force(p),true);
 const recoveryId=await p.evaluate(()=>autoLastSaved.id);
 const originalRecovery=await recovery(p,recoveryId);
 await close(p,'homeImportDialog');
 const id=await saveAs(p,'C10 named rollback');
 const before=await exact(p),prior=await payloadFromUndo(p),durable=await project(p,id),browserStorage=await storage(p);
 assert.deepEqual(JSON.parse(durable).payload,JSON.parse(before));
 assert.equal(JSON.parse(prior).version,count===10000?2:1);
 await importDialog(p);
 await p.evaluate(()=>{
  window.c10Instance={catalog:library,undo:undoState,row:document.getElementById('studioTracks').firstElementChild};
 });
 async function failure(name,xml,message){
  await upload(p,name,xml,'update');
  assert.match(await notice(p),message);
  await assertLatest(p,prior);
  assert.equal(await exact(p),before);
  assert.equal(await p.evaluate(()=>library===window.c10Instance.catalog&&undoState===window.c10Instance.undo&&
   document.getElementById('studioTracks').firstElementChild===window.c10Instance.row),true);
  assert.equal(await force(p),true);
  assert.equal(await project(p,id),durable);
  assert.equal(await recovery(p,recoveryId),originalRecovery);
  assert.equal(await storage(p),browserStorage);
 }
 await failure('c10-malformed.xml','<DJ_PLAYLISTS><COLLECTION></DJ_PLAYLISTS>',/^Import cancelled:/);
 const reassigned=tracks.map((track,i)=>i?track:count===10000?
  {...track,xml:{...track.xml,Remixer:'Fictional Violet'}}:{...track,artist:'Fictional unrelated credit'});
 await failure('c10-reassigned.xml',versionXml(reassigned),count===10000?/recording version/i:/artist credit/i);
 const update=versionXml(tracks.map((track,i)=>i?track:{...track,bpm:122}));
 await p.evaluate(()=>{
  const original=historyReferences;
  historyReferences=()=>{
   historyReferences=original;
   throw new RecordingVersionConflict('Synthetic C10 history validation');
  };
 });
 await failure('c10-history.xml',update,/Synthetic C10 history validation/);
 await p.evaluate(()=>{
  window.c10Render=render;
  render=()=>{window.c10Render();throw Error('Synthetic C10 import paint failure');};
 });
 await failure('c10-paint.xml',update,/Synthetic C10 import paint failure/);
 await p.evaluate(()=>{
  render=window.c10Render;
  const control=document.getElementById('undoXmlImport');
  const native=Object.getOwnPropertyDescriptor(HTMLButtonElement.prototype,'disabled');
  Object.defineProperty(control,'disabled',{configurable:true,get(){return native.get.call(this);},set(value){
   native.set.call(this,value);
   if(undoState!==window.c10Instance.undo)throw Error('Synthetic C10 failure after Undo publication');
  }});
 });
 await failure('c10-publication.xml',update,/Synthetic C10 failure after Undo publication/);
 await p.evaluate(()=>{delete document.getElementById('undoXmlImport').disabled;delete window.c10Instance;});

 await close(p,'homeImportDialog');
 await p.locator('#appCompatibility').click();
 await p.locator('#xmlImportMode').selectOption('review');
 await p.locator('#newXmlFile').setInputFiles({name:'c10-cancelled-review.xml',mimeType:'text/xml',buffer:Buffer.from(update)});
 await p.waitForFunction(()=>!importBusy);
 assert.ok(dialogs.some(message=>message.startsWith('Treat this XML as an update to the SAME collection?')));
 assert.match(await notice(p),/Start a new set before importing a different collection/);
 assert.equal(await exact(p),before);
 await assertLatest(p,prior);

 await p.locator('#applicationCompatNotice [data-application-screen="editor"]').click();
 await p.locator('#studioConfigure').click();
 await p.locator('#buildSetName').fill('Synthetic C10 pending');
 await p.evaluate(()=>{
  window.c10Read=File.prototype.text;
  File.prototype.text=async function(){
   const text=await window.c10Read.call(this);
   if(this.name==='c10-stale.xml')await new Promise(resolve=>{window.c10Release=resolve;});
   return text;
  };
 });
 await importDialog(p);
 await p.locator('#xmlImportMode').selectOption('update');
 await choose(p).setInputFiles({name:'c10-stale.xml',mimeType:'text/xml',buffer:Buffer.from(update)});
 await p.waitForFunction(()=>!!window.c10Release);
 await close(p,'homeImportDialog');
 await nav(p,'build');
 await p.locator('#buildSetName').fill('Synthetic C10 edit while reading');
 const afterDraft=await exact(p);
 await p.evaluate(()=>{File.prototype.text=window.c10Read;window.c10Release();});
 await p.waitForFunction(()=>!importBusy);
 assert.match(await notice(p),/Working changes arrived while reading the XML/);
 assert.equal(await exact(p),afterDraft);
 await assertLatest(p,prior);
 assert.equal(await force(p),true);
 const beforeDenial=await project(p,id),expectedPrevious=await exact(p,false);
 await p.evaluate(()=>{
  window.c10Put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   if(this.name==='projects')throw new DOMException('Synthetic C10 quota denial','QuotaExceededError');
   return window.c10Put.apply(this,args);
  };
 });
 await acceptXml(p,tracks,2);
 await assertLatest(p,expectedPrevious);
 assert.equal(await force(p),false);
 assert.match(await p.locator('#autoSaveStatus').textContent(),/Save Failed/);
 assert.equal(await project(p,id),beforeDenial);
 assert.equal(await recovery(p,recoveryId),originalRecovery);
 await undo(p).click();
 assert.match(await notice(p),/^Reverted to previous library/);
 assert.equal(await exact(p),expectedPrevious);
 assert.equal(await undo(p).isDisabled(),true);
 await p.evaluate(()=>{IDBObjectStore.prototype.put=window.c10Put;});
 assert.equal(await force(p),true);
 const recovered=await project(p,id);
 assert.deepEqual(JSON.parse(recovered).payload,JSON.parse(expectedPrevious));
 t.diagnostic(JSON.stringify({finding:'WB-IMPORT-CHAIN',engine,digest,count,scenario:'rollback',working:hash(before),project:hash(durable),
  recovery:hash(originalRecovery),beforeQuota:hash(beforeDenial),restoredProject:hash(recovered),
  malformed:true,reassigned:true,historyFailure:true,paintFailure:true,latePublicationFailure:true,cancelledReview:true,staleFile:true,quotaFailure:true}));
});

test('C10 portable v1, explicit browser recovery, named project and Save As each restore their latest Import Undo',async t=>{
 const {p,context}=await open(t),tracks=catalog(3206);
 await protectedSet(p,tracks);
 await acceptXml(p,tracks,1);
 const prior=await exact(p,false);
 // New collection with overlapping TrackIDs still uses the preceding collection.
 const unrelated=tracks.map(track=>({...track,title:'Synthetic C10 second library '+track.id}));
 await acceptXml(p,unrelated,2,'new');
 const current=await exact(p),payload=JSON.parse(current);
 await assertLatest(p,prior);
 assert.equal(payload.version,1);
 assert.equal(payload.importUndo.version,1);
 assert.equal(payload.importUndo.importUndo,null);
 assert.notEqual(payload.info.collectionId,payload.importUndo.info.collectionId);

 assert.equal(await force(p),true);
 const recoveryId=await p.evaluate(()=>autoLastSaved.id);
 const rawRecovery=await recovery(p,recoveryId);
 await close(p,'homeImportDialog');
 const recovered=await fresh(context);
 await recovered.locator('#homeOpenRecovery').click();await ready(recovered);
 await recovered.locator('#recoveryChoices').selectOption(String(recoveryId));
 await recovered.locator('#resumeLastSession').click();
 await recovered.locator('#application-editor').waitFor();
 assert.equal(await exact(recovered),current);
 await assertLatest(recovered,prior);

 const originalId=await saveAs(p,'C10 first project');
 const original=await project(p,originalId);
 const branchId=await saveAs(p,'C10 Save As fork');
 const branch=await project(p,branchId);
 assert.deepEqual(JSON.parse(original).payload,payload);
 assert.deepEqual(JSON.parse(branch).payload,payload);
 await p.locator('[data-home-task="homeBackupsDialog"]').click();
 const htmlDownload=p.waitForEvent('download');
 await p.locator('#homeBackupsDialog [data-save-session]').click();
 const directory=await mkdtemp(join(tmpdir(),'dj-c10-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const savedHtml=join(directory,'synthetic-c10.html');
 await (await htmlDownload).saveAs(savedHtml);
 await close(p,'homeBackupsDialog');
 const saved=await fresh(context,pathToFileURL(savedHtml).href);
 assert.equal(await exact(saved),current);
 await assertLatest(saved,prior);
 await importDialog(saved);
 await undo(saved).click();
 assert.equal(await exact(saved),prior);
 assert.equal(await undo(saved).isDisabled(),true);
 await saved.close();

 const downloaded=p.waitForEvent('download');
 await p.locator('#projectExport').click();
 const portableBytes=await readFile(await (await downloaded).path());
 const {p:portable}=await open(t);
 await portable.locator('#projectFile').setInputFiles({name:'c10-portable.djset',mimeType:'application/json',buffer:portableBytes});
 await portable.locator('#application-editor').waitFor();
 assert.equal(await exact(portable),current);
 await assertLatest(portable,prior);
 await importDialog(portable);
 await undo(portable).click();
 assert.equal(await exact(portable),prior);
 assert.equal(await undo(portable).isDisabled(),true);
 await portable.close();

 const reopened=await fresh(context);
 await openNamed(reopened,'C10 Save As fork');
 assert.equal(await exact(reopened),current);
 await assertLatest(reopened,prior);

 await importDialog(reopened);
 await undo(reopened).click();
 assert.equal(await exact(reopened),prior);
 assert.equal(await undo(reopened).isDisabled(),true);
 assert.equal(await force(reopened),true);
 assert.deepEqual(JSON.parse(await project(reopened,branchId)).payload,JSON.parse(prior));
 assert.equal(await project(reopened,originalId),original);
 assert.equal(await recovery(p,recoveryId),rawRecovery);
 const source=await fresh(context);
 await openNamed(source,'C10 first project');
 assert.equal(await exact(source),current);
 await assertLatest(source,prior);
 t.diagnostic(JSON.stringify({finding:'WB-IMPORT-CHAIN',engine,digest,count:3206,scenario:'reopen',session:hash(current),
  previous:hash(prior),checkpoint:hash(rawRecovery),project:hash(original),fork:hash(branch),
  portableSha256:hash(portableBytes),savedHtmlSha256:hash(await readFile(savedHtml)),
  saveAsIsolated:true,explicitRecovery:true,legacyPortableV1:true}));
});
