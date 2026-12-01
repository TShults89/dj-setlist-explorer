import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium,firefox,webkit} from 'playwright';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

const engine=process.env.DJ_C08_ENGINE||'chromium';
const network=/^https?:\/\//;
const hash=value=>createHash('sha256').update(value).digest('hex');
let browser,url,artifactSha256,fileOffline=true;
before(async()=>{
 url=process.env.DJ_C08_HTML?pathToFileURL(process.env.DJ_C08_HTML).href:(await build()).href;
 artifactSha256=hash(await readFile(new URL(url)));
 browser=await {chromium,firefox,webkit}[engine].launch({executablePath:engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined});
 if(engine==='webkit'){
  const probe=await browser.newContext({offline:true});
  await probe.route(network,route=>route.abort());
  try{await (await probe.newPage()).goto(url);}catch{fileOffline=false;}
  finally{await probe.close();}
 }
});
after(()=>browser?.close());

const nav=(page,screen)=>page.locator('.application-nav [data-application-screen="'+screen+'"]').click();
const close=(page,id)=>page.locator('#'+id+' [data-editor-close]').click();
const working=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
const durable=(page,id)=>page.evaluate(async id=>JSON.stringify(await readProject(id)),id);
const idOf=page=>page.evaluate(()=>activeProject?.id??null);
const ready=page=>page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const flush=page=>page.evaluate(()=>flushAutoSave(true));
const title=data=>JSON.parse(data).session.frame.cfg.setName;
async function exactReadback(page,id){
 const current=JSON.parse(await working(page)),record=JSON.parse(await durable(page,id));
 assert.match(record.summary.integrity,/^[0-9a-f]{64}$/);
 assert.deepEqual(record.payload,current,'decoded durable record must match the entire working session');
 return JSON.stringify(record);
}
async function open(t,count){
 const context=await browser.newContext({offline:fileOffline,viewport:{width:1150,height:900},acceptDownloads:true});
 const requests=[],errors=[],decisions=[];
 await context.route(network,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.type()==='beforeunload'||decisions.shift()===true?dialog.accept():dialog.dismiss());
 });
 t.after(async()=>{
  await context.close();
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
 });
 const page=await context.newPage();
 await page.goto(url);await ready(page);
 assert.deepEqual(await page.evaluate(()=>[library.length,playlist.length,Object.keys(cfg.energyRatings).length,JSON.parse(document.getElementById('sessionData').textContent)]),[0,0,0,null]);
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-c08.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(count)))});
 await page.waitForFunction(count=>library.length===count&&!importBusy,count);
 await close(page,'homeImportDialog');
 return {page,context,decisions};
}
async function draft(page,name,profile,requirements){
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildSetName').fill(name);
 await page.locator('#buildProfile').selectOption(profile);
 await page.locator('[data-build-open="buildTracks"]').click();
 for(const [id] of requirements){
  await page.locator('#buildTrackSearch').fill('Track '+id);
  await page.locator('[data-build-add-track="'+id+'"]').click();
 }
 await page.locator('#buildTracks [data-build-close]').click();
 for(const [id,placement] of requirements){
  await page.locator('[data-build-track="'+id+'"][data-placement-field="placement"]').selectOption(placement);
  await page.locator('[data-build-track="'+id+'"][data-placement-field="locked"]').check();
 }
}
async function generate(page){
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
}
async function saveAs(page,name){
 await nav(page,'home');
 await page.locator('#projectSaveAs').click();
 await page.locator('#projectName').fill(name);
 await page.locator('#projectNameForm [type=submit]').click();
 await page.waitForFunction(name=>activeProject?.name===name&&!projectBusy&&!projectSaveAsOpen,name);
 return idOf(page);
}
async function openNamed(page,name){
 await page.getByRole('button',{name:'Open '+name,exact:true}).click();
 await page.waitForFunction(name=>activeProject?.name===name&&!projectBusy,name);
 await page.locator('#application-editor').waitFor();
}
async function move(page,from,to){
 const track=await page.evaluate(slot=>playlist[slot].id,from);
 await page.locator('[data-studio-select="'+track+'"]').click();
 await page.locator('#editorMove').click();
 await page.locator('#studioPosition').selectOption(String(to+1));
 await close(page,'editorTrackDialog');
}
async function assertNewHistory(page){
 assert.deepEqual(await page.evaluate(()=>[manualUndo.length,lockUndo.length,swapUndo.length,lastFullRefresh,lastReflow,moveAssist,undoState]),[0,0,0,null,null,null,null]);
 assert.equal(await page.locator('#undoOrder').isDisabled(),true);
 await page.locator('#editorMore').click();
 for(const selector of ['#legacyUndoEdit','[data-editor-command="undoSwap"]','[data-editor-command="restoreFullSet"]','[data-editor-command="restoreReflow"]']){
  assert.equal(await page.locator(selector).isDisabled(),true,selector);
 }
 assert.equal(await page.locator('#undoXmlImport').isDisabled(),true);
 await close(page,'editorSetDialog');
}

for(const count of [3206,10000])test('C08 '+count+' tracks: named source, independent New Set, Save As fork, forced durability and reopen',{timeout:180000},async t=>{
 const {page,context,decisions}=await open(t,count);
 await draft(page,'A opens','build',[[String(count),'opening']]);
 await generate(page);
 const aId=await saveAs(page,'Named source A');
 await page.locator('#homeContinue').click();
 await page.evaluate(()=>{setSongLock(playlist[2].id,'keep');setTrackEnergy(playlist[2].id,'8');});
 await page.locator('#refreshOrder').click();
 await page.waitForFunction(()=>!refreshBusy&&!!lastFullRefresh);
 const swapId=await page.evaluate(()=>playlist[3].id);
 await page.locator('[data-studio-select="'+swapId+'"]').click();
 await page.locator('#editorSwap').click();
 await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();
 await move(page,6,7);
 decisions.push(true);
 await page.evaluate(()=>reflowAroundMoved());
 assert.deepEqual(await page.evaluate(()=>[!!lastFullRefresh,!!lastReflow,swapUndo.length>0,manualUndo.length>0]),[true,true,true,true]);
 const aWorking=await working(page);
 assert.equal(await flush(page),true);
 const aReadback=await exactReadback(page,aId);

 await nav(page,'home');
 await draft(page,'B closes','peak',[[String(count-1),'closing']]);
 assert.deepEqual(await page.evaluate(()=>[cfg.setName,!!lastFullRefresh,!!lastReflow,swapUndo.length>0,manualUndo.length>0]),['A opens',true,true,true,true]);
 await generate(page);
 await assertNewHistory(page);
 const firstB=await working(page);
 assert.equal(title(firstB),'B closes');
 assert.equal(JSON.parse(firstB).session.frame.playlist.at(-1),String(count-1));
 assert.deepEqual(JSON.parse(firstB).session.frame.cfg.energyRatings,JSON.parse(aWorking).session.frame.cfg.energyRatings);
 const bId=await saveAs(page,'Named target B');
 assert.equal(await working(page),firstB);
 const bReadback=await exactReadback(page,bId);

 await page.locator('#homeContinue').click();
 await move(page,3,6);
 const moved=await working(page);
 assert.notEqual(moved,firstB);
 assert.equal(await flush(page),true);
 const movedBReadback=await exactReadback(page,bId);
 const copyId=await saveAs(page,'Named variation B copy');
 assert.notEqual(copyId,bId);
 assert.equal(await working(page),moved);
 await page.locator('#homeContinue').click();
 await page.locator('#undoOrder').click();
 assert.equal(await idOf(page),copyId);
 assert.equal(await working(page),firstB);
 assert.equal(await flush(page),true);
 const copyReadback=await exactReadback(page,copyId);

 const reopened=await context.newPage();
 await reopened.goto(url);await ready(reopened);
 await openNamed(reopened,'Named source A');
 assert.equal(await working(reopened),aWorking);
 assert.equal(await durable(reopened,aId),aReadback);
 await nav(reopened,'home');
 await openNamed(reopened,'Named target B');
 assert.equal(await working(reopened),moved);
 assert.equal(await durable(reopened,bId),movedBReadback);
 await reopened.locator('#undoOrder').click();
 assert.equal(await working(reopened),firstB);
 await assertNewHistory(reopened);
 assert.equal(await flush(reopened),true);
 await exactReadback(reopened,bId);
 await nav(reopened,'home');
 await openNamed(reopened,'Named variation B copy');
 assert.equal(await working(reopened),firstB);
 await assertNewHistory(reopened);
 assert.equal(await durable(reopened,copyId),copyReadback);
 assert.equal(await durable(reopened,aId),aReadback);
 t.diagnostic(JSON.stringify({engine,artifactSha256,count,aId,bId,copyId,aWorking:hash(aWorking),aDurable:hash(aReadback),bInitial:hash(bReadback),bMoved:hash(movedBReadback),copyDurable:hash(copyReadback),sourceUnchanged:true,zeroOutbound:true}));
});

test('C08 untitled: interrupted and delayed checkpoint, failed generation, explicit recovery and portable reopen',{timeout:150000},async t=>{
 const {page,context}=await open(t,3206);
 await draft(page,'Recoverable opening','build',[['3206','opening']]);
 await generate(page);
 await move(page,3,6);
 await nav(page,'home');
 await draft(page,'Pending close','peak',[['3204','closing'],['3205','closing']]);
 const conflicting=await working(page);
 await page.locator('#buildGenerate').click();
 await page.locator('#buildError').getByText(/conflict|locked slot/i).waitFor();
 assert.equal(await working(page),conflicting);
 await page.locator('#buildDiscard').click();
 assert.equal(title(await working(page)),'Recoverable opening');
 assert.equal(await page.evaluate(()=>manualUndo.length),1);
 await nav(page,'home');
 await draft(page,'New closing','peak',[['3205','closing']]);
 const prior=await working(page);

 await page.evaluate(()=>{
  window.c08Add=IDBObjectStore.prototype.add;
  IDBObjectStore.prototype.add=function(value,...args){
   const request=window.c08Add.call(this,value,...args);
   if(value?.reason==='before-new-set')this.transaction.abort();
   return request;
  };
 });
 await page.locator('#buildGenerate').click();
 await page.locator('#buildError').getByText(/Could not protect the previous set/).waitFor();
 assert.equal(await working(page),prior);
 assert.equal(await idOf(page),null);
 await page.evaluate(()=>{
  IDBObjectStore.prototype.add=window.c08Add;
  window.c08Store=storeRecoveryPayload;
  storeRecoveryPayload=async (...args)=>{
   if(args[1]==='before-new-set')await new Promise(resolve=>{window.c08Release=resolve;});
   return window.c08Store(...args);
  };
 });
 await page.locator('#buildGenerate').click();
 await page.waitForFunction(()=>!!window.c08Release);
 await page.locator('#buildSetName').fill('New closing after retry');
 const updated=await working(page);
 await page.evaluate(()=>{storeRecoveryPayload=window.c08Store;window.c08Release();});
 await page.locator('#buildError').getByText(/changed during recovery protection/).waitFor();
 assert.equal(await working(page),updated);
 await generate(page);
 const current=await working(page);
 const chosen=await page.evaluate(async previous=>{
  const {valid}=await listRecoveryCheckpoints();
  const exact=valid.find(({record,payload})=>record.reason==='before-new-set'&&
   JSON.stringify(Object.fromEntries(Object.entries(payload).filter(([name])=>name!=='integrity')))===previous);
  return exact&&{id:exact.record.id,text:exact.record.text};
 },updated);
 assert.ok(chosen,'the exact previous session, including its draft and Undo, must have a verified readback');
 await assertNewHistory(page);

 await nav(page,'home');
 const portableEvent=page.waitForEvent('download');
 await page.locator('#projectExport').click();
 const portable=await portableEvent;
 const portableBytes=await readFile(await portable.path());
 await page.locator('[data-home-task="homeBackupsDialog"]').click();
 const htmlEvent=page.waitForEvent('download');
 await page.locator('#homeBackupsDialog [data-save-session]').click();
 const directory=await mkdtemp(join(tmpdir(),'dj-c08-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const htmlPath=join(directory,'Synthetic-saved-C08.html');
 await (await htmlEvent).saveAs(htmlPath);
 const isolated=await browser.newContext({offline:fileOffline,viewport:{width:1150,height:900}});
 const portableRequests=[];
 await isolated.route(network,route=>{portableRequests.push(route.request().url());return route.abort();});
 t.after(async()=>{await isolated.close();assert.deepEqual(portableRequests,[]);});
 const imported=await isolated.newPage();
 await imported.goto(url);await ready(imported);
 await imported.locator('#projectFile').setInputFiles({name:'synthetic-c08.djset',mimeType:'application/json',buffer:portableBytes});
 await imported.locator('#application-editor').waitFor();
 assert.equal(await working(imported),current);
 await assertNewHistory(imported);
 const html=await isolated.newPage();
 await html.goto(pathToFileURL(htmlPath).href);await ready(html);
 await nav(html,'editor');
 assert.equal(await working(html),current);
 await assertNewHistory(html);

 const reopened=await context.newPage();
 await reopened.goto(url);await ready(reopened);
 await reopened.locator('#homeOpenRecovery').click();
 await ready(reopened);
 const choice=reopened.locator('#recoveryChoices option[value="'+chosen.id+'"]');
 assert.match(await choice.textContent(),/Recoverable opening.*Before New Set/);
 await reopened.locator('#recoveryChoices').selectOption(String(chosen.id));
 await reopened.locator('#resumeLastSession').click();
 await reopened.waitForFunction(()=>!autoRecovering&&(/Session resumed|Recovery failed/.test(document.getElementById('recoveryNotice').textContent)));
 assert.match(await reopened.locator('#recoveryNotice').textContent(),/^Session resumed explicitly/);
 assert.equal(await working(reopened),updated);
 assert.equal(await reopened.locator('#undoOrder').isEnabled(),true);
 t.diagnostic(JSON.stringify({engine,artifactSha256,checkpointId:chosen.id,checkpointSha256:hash(chosen.text),beforeSha256:hash(updated),newSha256:hash(current),portableSha256:hash(portableBytes),interruptedWriteExact:true,delayedDraftExact:true,failedGenerationExact:true}));
});

test('C08 named storage failure, cancelled Save As, and a saved pending draft cannot place the new set in the source project',{timeout:120000},async t=>{
 const {page}=await open(t,3206);
 await draft(page,'Prior working set','build',[['3206','opening']]);
 await generate(page);
 const sourceId=await saveAs(page,'Original source');
 const original=await durable(page,sourceId);
 await page.locator('#homeContinue').click();
 await move(page,3,5);
 const unsaved=await working(page);
 await page.evaluate(()=>{
  window.c08Put=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   if(this.name==='projects')throw new DOMException('Synthetic quota limit','QuotaExceededError');
   return window.c08Put.apply(this,args);
  };
 });
 await nav(page,'home');
 const prompt=page.waitForEvent('dialog');
 await page.locator('#appStartNewSet').click();
 assert.match((await prompt).message(),/could not be saved/i);
 await page.waitForFunction(()=>!projectBusy);
 assert.equal(await idOf(page),sourceId);
 assert.equal(await working(page),unsaved);
 assert.equal(await durable(page,sourceId),original);
 await page.evaluate(()=>{IDBObjectStore.prototype.put=window.c08Put;});
 assert.equal(await flush(page),true);
 const saved=await exactReadback(page,sourceId);

 await draft(page,'Pending saved draft','peak',[['3205','closing']]);
 await nav(page,'home');
 const pending=await working(page);
 await page.locator('#projectSaveAs').click();
 await close(page,'projectNameDialog');
 assert.equal(await working(page),pending);
 assert.equal(await idOf(page),null);
 await page.evaluate(()=>{
  IDBObjectStore.prototype.put=function(...args){
   const request=window.c08Put.apply(this,args);
   if(this.name==='projects')this.transaction.abort();
   return request;
  };
 });
 await page.locator('#projectSaveAs').click();
 await page.locator('#projectName').fill('Interrupted draft copy');
 await page.locator('#projectNameForm [type=submit]').click();
 await page.locator('#projectNameDialog .project-dialog-status').getByText(/abort|cancel|interrupt/i).waitFor();
 assert.equal(await working(page),pending);
 assert.equal(await idOf(page),null);
 assert.equal(await durable(page,sourceId),saved);
 assert.equal(await page.evaluate(async()=> (await listProjects()).projects.some(project=>project.name==='Interrupted draft copy')),false);
 await page.evaluate(()=>{IDBObjectStore.prototype.put=window.c08Put;});
 await close(page,'projectNameDialog');
 const pendingId=await saveAs(page,'Saved pending draft');
 const pendingRecord=await exactReadback(page,pendingId);
 await nav(page,'build');
 await generate(page);
 assert.equal(await idOf(page),null);
 assert.equal(title(await working(page)),'Pending saved draft');
 await assertNewHistory(page);
 assert.equal(await durable(page,sourceId),saved);
 assert.equal(await durable(page,pendingId),pendingRecord);
 t.diagnostic(JSON.stringify({engine,artifactSha256,sourceId,pendingId,declinedNavigationExact:true,saveAsCancelExact:true,saveAsAbortExact:true,sourceSha256:hash(saved),pendingSha256:hash(pendingRecord)}));
});
