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

const engine=process.env.DJ_C09_ENGINE||'chromium';
const network=/^https?:\/\//;
const hash=value=>createHash('sha256').update(value).digest('hex');
let browser,url,digest,fileOffline=true;
before(async()=>{
 url=process.env.DJ_C09_HTML?pathToFileURL(process.env.DJ_C09_HTML).href:(await build()).href;
 digest=hash(await readFile(new URL(url)));
 browser=await {chromium,firefox,webkit}[engine].launch({executablePath:engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined});
 if(engine==='webkit'){
  const probe=await browser.newContext({offline:true});
  await probe.route(network,route=>route.abort());
  try{await (await probe.newPage()).goto(url);}catch{fileOffline=false;}
  finally{await probe.close();}
 }
});
after(()=>browser?.close());

async function nav(p,screen){
 const compat=p.locator('#applicationCompatNotice [data-application-screen="editor"]');
 if(await compat.isVisible()){
  await compat.click();
  if(screen==='editor')return;
 }
 await p.locator('.application-nav [data-application-screen="'+screen+'"]').click();
}
const close=(p,id)=>p.locator('#'+id+' [data-editor-close]').click();
const ready=p=>p.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const exact=p=>p.evaluate(()=>JSON.stringify(payloadFromSession()));
const force=p=>p.evaluate(()=>flushAutoSave(true));
const scopedRating=p=>p.evaluate(()=>localStorage.getItem(scopedStorageKey('dj_energy_ratings_v1')));
const storedPrefs=p=>p.evaluate(()=>localStorage.getItem(PREF_KEY));
const livePrefs=p=>p.evaluate(()=>({artists:cfg.preferredArtists,influence:cfg.influence,feature:cfg.featureArtists,manualStyles:cfg.manualStyles}));
const prefRevision=p=>p.evaluate(()=>sessionPreferenceRevision);
const readProjectExact=(p,id)=>p.evaluate(async id=>JSON.stringify(await readProject(id)),id);
const readCheckpoint=(p,id)=>p.evaluate(async id=>JSON.stringify(await readRecoveryRecord(id)),id);

async function cleanWindow(context,artifact=url){
 const p=await context.newPage();await p.goto(artifact);await ready(p);return p;
}
async function open(t,count){
 const context=await browser.newContext({offline:fileOffline,acceptDownloads:true,viewport:{width:1200,height:900}});
 const requests=[],errors=[];
 await context.route(network,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.accept());});
 t.after(async()=>{await context.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 const p=await cleanWindow(context);
 assert.deepEqual(await p.evaluate(()=>[library.length,playlist.length,JSON.parse(document.getElementById('sessionData').textContent)]),[0,0,null]);
 await importXml(p,makeCatalog(count));
 return {p,context};
}
async function importXml(p,tracks){
 await p.locator('[data-home-task="homeImportDialog"]').click();
 const prior=await p.evaluate(()=>collectionScope());
 await p.locator('#xmlImportMode').selectOption('new');
 await p.locator('#newXmlFile').setInputFiles({name:'synthetic-c09.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
 await p.waitForFunction(({count,prior})=>library.length===count&&!importBusy&&collectionScope()!==prior,{count:tracks.length,prior});
 await close(p,'homeImportDialog');
}
async function ratingControl(p,index){
 const id=await p.evaluate(index=>playlist[index].id,index);
 await p.locator('[data-studio-select="'+id+'"]').click();
 await p.locator('#editorTrackMore').click();
 return id;
}
async function refresh(p){
 await p.locator('#refreshOrder').click();
 await p.waitForFunction(()=>!refreshBusy&&!!lastFullRefresh);
}
async function swap(p,index){
 const id=await p.evaluate(index=>playlist[index].id,index);
 await p.locator('[data-studio-select="'+id+'"]').click();
 await p.locator('#editorSwap').click();
 await p.locator('#swapResults [data-use-track]:not([disabled])').first().click();
}
async function saveAs(p,name){
 await nav(p,'home');
 await p.locator('#projectSaveAs').click();
 await p.locator('#projectName').fill(name);
 await p.locator('#projectNameForm [type=submit]').click();
 await p.waitForFunction(name=>activeProject?.name===name&&!projectBusy&&!projectSaveAsOpen,name);
 return p.evaluate(()=>activeProject.id);
}
async function openNamed(p,name){
 await p.getByRole('button',{name:'Open '+name,exact:true}).click();
 await p.waitForFunction(name=>activeProject?.name===name&&!projectBusy,name);
}
async function compatibility(p){
 await nav(p,'home');
 await p.locator('#appCompatibility').click();
 const details=p.locator('#studioArtistOptions');
 if(!await details.evaluate(el=>el.open))await details.locator('summary').click();
}
async function checkPrefs(p,expected){
 assert.deepEqual(await livePrefs(p),expected);
 assert.deepEqual(JSON.parse(await storedPrefs(p)),expected);
}
async function undo(p,selector='#undoOrder'){
 const before=await prefRevision(p);
 await p.locator(selector).click();
 assert.equal(await prefRevision(p),before+1);
}
async function addArtist(p,name){
 await p.locator('#artistSearch').fill(name);
 await p.locator('#artistAdd').click();
}
async function importInfluence77(p){
 // Compatibility uses intervals of five; preference files support exact values.
 await p.locator('#importArtistPrefs').setInputFiles({name:'synthetic-preference-77.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({preferredArtists:[],influence:77,featurePreferredArtists:true}))});
 await p.locator('#notify').getByText('Preferences loaded.',{exact:true}).waitFor();
 assert.equal((await livePrefs(p)).influence,77);
}
async function fullHtml(p,t,context){
 await nav(p,'home');
 await p.locator('[data-home-task="homeBackupsDialog"]').click();
 const download=p.waitForEvent('download');
 await p.locator('#homeBackupsDialog [data-save-session]').click();
 const directory=await mkdtemp(join(tmpdir(),'dj-c09-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const path=join(directory,'synthetic-c09-saved.html');
 await (await download).saveAs(path);
 await close(p,'homeBackupsDialog');
 return cleanWindow(context,pathToFileURL(path).href);
}

for(const count of [3206,10000])test('C09 '+count+' rating writes only committed values and preserves protected history and real durable reads',{timeout:150000},async t=>{
 const {p,context}=await open(t,count);
 await p.locator('#homeContinue').click();
 const kept=await p.evaluate(()=>playlist[2].id);
 await p.locator('[data-studio-select="'+kept+'"]').click();
 await p.locator('#editorProtection').click();
 await p.locator('#studioLock').selectOption('keep');
 await close(p,'editorTrackDialog');
 await refresh(p);
 const swapAt=await p.evaluate(()=>playlist.findIndex((track,index)=>index>=3&&!selectedLock(track.id)));
 await swap(p,swapAt);
 const id=await ratingControl(p,5);
 await p.locator('#studioRating').selectOption('6');
 assert.equal(await scopedRating(p),JSON.stringify({[id]:6}));
 await close(p,'editorTrackDialog');
 const previous=await exact(p);
 assert.ok(JSON.parse(previous).session.history.manualUndo.length);
 assert.ok(JSON.parse(previous).session.history.swapUndo.length);
 assert.ok(JSON.parse(previous).session.history.lastFullRefresh);
 assert.ok(JSON.parse(previous).session.frame.cfg.locks.some(lock=>lock.id===kept&&lock.mode==='keep'));
 assert.equal(await force(p),true);
 const checkpointId=await p.evaluate(()=>autoLastSaved.id);
 const checkpointBefore=await readCheckpoint(p,checkpointId);
 const projectId=await saveAs(p,'C09 ratings');
 const durableBefore=await readProjectExact(p,projectId);
 assert.deepEqual(JSON.parse(durableBefore).payload,JSON.parse(previous));
 await p.locator('#homeContinue').click();
 assert.equal(await ratingControl(p,5),id);
 const picker=p.locator('#studioRating'),notice=p.locator('#libraryImportMessage');
 await p.evaluate(id=>{
  const originals={render,recordEditAction,assertProtectedSet,writeTrackStorage};
  window.c09Fault=null;window.c09RatingWrites=0;
  const rejected=()=>cfg.energyRatings[id]===9;
  const fail=stage=>{if(rejected()&&window.c09Fault===stage)throw Error('Injected '+stage+' rejection');};
  render=()=>{originals.render();fail('paint');};
  recordEditAction=(...args)=>{originals.recordEditAction(...args);fail('history');};
  assertProtectedSet=(...args)=>{
   const result=originals.assertProtectedSet(...args);
   if(document.getElementById('notify').textContent.startsWith('Track energy updated.'))fail('final validation');
   return result;
  };
  writeTrackStorage=(key,value)=>{
   originals.writeTrackStorage(key,value);
   if(key==='dj_energy_ratings_v1')window.c09RatingWrites++;
  };
 },id);
 for(const stage of ['paint','history','final validation']){
  await p.evaluate(stage=>{window.c09Fault=stage;document.getElementById('notify').textContent='';},stage);
  await picker.selectOption('9');
  assert.match(await notice.textContent(),new RegExp('Injected '+stage+' rejection'));
  assert.equal(await picker.inputValue(),'6');
  assert.equal(await scopedRating(p),JSON.stringify({[id]:6}));
  assert.equal(await p.evaluate(()=>window.c09RatingWrites),0);
  assert.equal(await exact(p),previous);
  assert.equal(await force(p),true);
  assert.equal(await readProjectExact(p,projectId),durableBefore);
  assert.equal(await readCheckpoint(p,checkpointId),checkpointBefore);
 }
 await p.evaluate(()=>{window.c09Fault=null;});
 // Dispatch an invalid option through the same real change handler.
 await picker.evaluate(el=>{
  el.append(new Option('Invalid energy','11'));
  el.value='11';
  el.dispatchEvent(new Event('change',{bubbles:true}));
  el.lastElementChild.remove();
 });
 assert.match(await notice.textContent(),/Choose an energy rating from 1 to 10/);
 assert.equal(await picker.inputValue(),'6');
 assert.equal(await exact(p),previous);
 assert.equal(await scopedRating(p),JSON.stringify({[id]:6}));

 await p.evaluate(()=>{
  window.c09NativeSetItem=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key.startsWith('dj_energy_ratings_v1:'))throw new DOMException('Synthetic denial','QuotaExceededError');
   return window.c09NativeSetItem.call(this,key,value);
  };
 });
 await picker.selectOption('7');
 assert.equal(await picker.inputValue(),'7');
 assert.match(await p.locator('#notify').textContent(),/browser rating copy could not be saved/);
 assert.equal(await scopedRating(p),JSON.stringify({[id]:6}));
 assert.equal(await force(p),true);
 const deniedWorking=await exact(p);
 assert.deepEqual(JSON.parse((await readProjectExact(p,projectId))).payload,JSON.parse(deniedWorking));

 await p.evaluate(()=>{Storage.prototype.setItem=window.c09NativeSetItem;});
 await picker.selectOption('8');
 assert.equal(await scopedRating(p),JSON.stringify({[id]:8}));
 assert.equal(await p.evaluate(()=>window.c09RatingWrites),1);
 await close(p,'editorTrackDialog');
 assert.equal(await force(p),true);
 const final=await exact(p),durableAfter=await readProjectExact(p,projectId);
 assert.deepEqual(JSON.parse(durableAfter).payload,JSON.parse(final));
 const reopened=await cleanWindow(context);
 await openNamed(reopened,'C09 ratings');
 assert.equal(await exact(reopened),final);
 assert.equal(await scopedRating(reopened),JSON.stringify({[id]:8}));
 assert.equal(await readCheckpoint(p,checkpointId),checkpointBefore);
 t.diagnostic(JSON.stringify({finding:'TXN-SIDEEFFECT',engine,digest,count,id,rawBefore:JSON.stringify({[id]:6}),rawAfter:await scopedRating(reopened),
  failedStages:['paint','history','final validation','constraint'],durableBefore:hash(durableBefore),durableAfter:hash(durableAfter),
  priorCheckpoint:hash(checkpointBefore),workingAfter:hash(final),deniedMirrorPreserved:true,zeroOutbound:true}));
});

test('C09 preference controls and primary Undo restore startup defaults, while explicit recovery keeps its own copy',{timeout:120000},async t=>{
 const {p,context}=await open(t,3206);
 await compatibility(p);
 await importInfluence77(p);
 const defaults={artists:[],influence:77,feature:true,manualStyles:{}};
 const name='Fictional C09 Guest',key='fictional c09 guest';
 await checkPrefs(p,defaults);
 const changes=[
  [()=>p.locator('#influence').fill('0'),{...defaults,influence:0}],
  [()=>p.locator('#influence').fill('100'),{...defaults,influence:100}],
  [()=>addArtist(p,name),{...defaults,influence:100,artists:[name]}],
  [()=>p.locator('#featureArtists').uncheck(),{...defaults,influence:100,artists:[name],feature:false}],
  [()=>p.locator('[data-manual-artist="'+key+'"]').selectOption('tech'),{...defaults,influence:100,artists:[name],feature:false,manualStyles:{[key]:'tech'}}],
  [()=>p.getByRole('button',{name:'Remove '+name,exact:true}).click(),{...defaults,influence:100,feature:false,manualStyles:{[key]:'tech'}}],
 ];
 const prior=[];
 for(const [change,expected] of changes){
  prior.push({payload:await exact(p),prefs:await livePrefs(p)});
  await change();
  await checkPrefs(p,expected);
 }
 for(const {payload,prefs} of prior.reverse()){
  await undo(p);
  assert.equal(await exact(p),payload);
  await checkPrefs(p,prefs);
 }
 assert.equal(await force(p),true);
 const earlier=await exact(p),checkpointId=await p.evaluate(()=>autoLastSaved.id);
 const checkpoint=await readCheckpoint(p,checkpointId);
 await p.locator('#influence').fill('100');
 assert.equal(await force(p),true);
 const currentPrefs=await storedPrefs(p);

 const fresh=await cleanWindow(context);
 assert.equal(await fresh.evaluate(()=>library.length),0);
 assert.equal((await livePrefs(fresh)).influence,100);
 await fresh.locator('#homeOpenRecovery').click();await ready(fresh);
 await fresh.locator('#recoveryChoices').selectOption(String(checkpointId));
 await fresh.locator('#resumeLastSession').click();
 await fresh.locator('#application-editor').waitFor();
 assert.equal(await exact(fresh),earlier);
 assert.deepEqual(await livePrefs(fresh),defaults);
 assert.equal(await storedPrefs(fresh),currentPrefs);
 assert.equal(await readCheckpoint(p,checkpointId),checkpoint);
 t.diagnostic(JSON.stringify({finding:'WB-PREF-UNDO',engine,digest,count:3206,influence:[77,0,100],controls:changes.length,
  recoveredSha256:hash(earlier),checkpointSha256:hash(checkpoint),rawStartupAfterRecovery:currentPrefs,zeroOutbound:true}));
});

async function move(p,index,position){
 const id=await p.evaluate(index=>playlist[index].id,index);
 await p.locator('[data-studio-select="'+id+'"]').click();
 await p.locator('#editorMove').click();
 await p.locator('#studioPosition').selectOption(String(position));
 await close(p,'editorTrackDialog');
}
async function specialist(p,selector){
 await nav(p,'editor');
 await p.locator('#editorMore').click();
 await undo(p,selector);
 if(await p.locator('#editorSetDialog').isVisible())await close(p,'editorSetDialog');
}
test('C09 manual, Swap, Refresh and anchored Restore synchronize only committed preference changes',{timeout:120000},async t=>{
 const {p}=await open(t,3206);
 await compatibility(p);
 await importInfluence77(p);
 await p.locator('#influence').fill('100');
 await specialist(p,'#legacyUndoEdit');
 assert.equal(JSON.parse(await storedPrefs(p)).influence,77);
 const beforeRefresh=await exact(p);
 await refresh(p);await compatibility(p);
 await p.locator('#influence').fill('100');
 await specialist(p,'[data-editor-command="restoreFullSet"]');
 assert.equal(await exact(p),beforeRefresh);
 assert.equal(JSON.parse(await storedPrefs(p)).influence,77);

 await swap(p,4);await compatibility(p);
 await p.locator('#influence').fill('100');
 await specialist(p,'[data-editor-command="undoSwap"]');
 assert.equal(await exact(p),beforeRefresh);
 assert.equal(JSON.parse(await storedPrefs(p)).influence,77);

 await move(p,4,7);
 assert.ok(await p.evaluate(()=>moveAssist));
 const beforeRebuild=await exact(p);
 await p.evaluate(()=>reflowAroundMoved());
 assert.ok(await p.evaluate(()=>lastReflow));
 await compatibility(p);await p.locator('#influence').fill('100');
 await specialist(p,'[data-editor-command="restoreReflow"]');
 assert.equal(await exact(p),beforeRebuild);
 assert.equal(JSON.parse(await storedPrefs(p)).influence,77);

 await compatibility(p);
 await p.locator('#influence').fill('100');
 const previous=await exact(p),raw=await storedPrefs(p),revision=await prefRevision(p);
 assert.equal(await force(p),true);
 const checkpointId=await p.evaluate(()=>autoLastSaved.id),checkpoint=await readCheckpoint(p,checkpointId);
 await p.evaluate(()=>{
  window.c09Frame=applySelectionFrame;
  applySelectionFrame=frame=>{window.c09Frame(frame);throw Error('Synthetic Undo paint failure');};
 });
 await p.locator('#undoOrder').click();
 assert.match(await p.locator('#libraryImportMessage').textContent(),/Undo failed: Synthetic Undo paint failure/);
 assert.equal(await prefRevision(p),revision);
 assert.equal(await exact(p),previous);
 assert.equal(await storedPrefs(p),raw);
 assert.equal(await force(p),true);
 assert.equal(await readCheckpoint(p,checkpointId),checkpoint);

 await p.evaluate(()=>{
  applySelectionFrame=window.c09Frame;
  window.c09FileText=File.prototype.text;
  File.prototype.text=async function(){
   const text=await window.c09FileText.call(this);
   if(this.name==='synthetic-delayed-prefs.json')await new Promise(resolve=>{window.c09ReleasePrefs=resolve;});
   return text;
  };
 });
 await p.locator('#importArtistPrefs').setInputFiles({name:'synthetic-delayed-prefs.json',mimeType:'application/json',
  buffer:Buffer.from(JSON.stringify({preferredArtists:['Fictional stale import'],influence:0,featurePreferredArtists:false}))});
 await p.waitForFunction(()=>!!window.c09ReleasePrefs);
 await undo(p);
 const restored=await exact(p);
 await p.evaluate(()=>{File.prototype.text=window.c09FileText;window.c09ReleasePrefs();});
 await p.locator('#notify').getByText(/Preference import cancelled.*Retry/i).waitFor();
 assert.equal(await exact(p),restored);
 assert.equal(JSON.parse(await storedPrefs(p)).influence,77);

 await p.locator('#influence').fill('100');
 const beforeDenial=await storedPrefs(p);
 await p.evaluate(()=>{
  window.c09PrefSet=Storage.prototype.setItem;
  Storage.prototype.setItem=function(key,value){
   if(key===PREF_KEY)throw new DOMException('Synthetic denial','QuotaExceededError');
   return window.c09PrefSet.call(this,key,value);
  };
 });
 await undo(p);
 assert.equal((await livePrefs(p)).influence,77);
 assert.equal(await storedPrefs(p),beforeDenial);
 assert.match(await p.locator('#sessionPersistenceStatus').textContent(),/Artist preferences could not be saved/);
 await p.evaluate(()=>{Storage.prototype.setItem=window.c09PrefSet;});
 t.diagnostic(JSON.stringify({finding:'WB-PREF-UNDO',engine,digest,count:3206,specialists:['manual','swap','refresh','rebuild'],
  failedUndoUnchanged:true,staleImportRejected:true,deniedStartupCopyPreserved:true,durableCheckpoint:hash(checkpoint),zeroOutbound:true}));
});

test('C09 named project and Save As preferences stay independent from startup on open, non-preference Undo and portable reopen',{timeout:150000},async t=>{
 const {p,context}=await open(t,10000);
 await compatibility(p);await importInfluence77(p);
 await nav(p,'editor');await move(p,4,7);
 const a=await exact(p),aId=await saveAs(p,'C09 project A');
 const durableA=await readProjectExact(p,aId);
 assert.deepEqual(JSON.parse(durableA).payload,JSON.parse(a));

 await p.locator('#appStartNewSet').click();await p.locator('#application-build').waitFor();
 await nav(p,'home');
 const different=makeCatalog(3206).map(track=>({...track,title:'Fictional unrelated '+track.id}));
 await importXml(p,different);
 await compatibility(p);await p.locator('#influence').fill('0');
 const b=await exact(p),bId=await saveAs(p,'C09 project B');
 const durableB=await readProjectExact(p,bId);
 assert.deepEqual(JSON.parse(durableB).payload,JSON.parse(b));
 assert.notEqual(JSON.parse(a).info.collectionId,JSON.parse(b).info.collectionId);

 const fresh=await cleanWindow(context);
 assert.equal((await livePrefs(fresh)).influence,0);
 assert.equal(await fresh.evaluate(()=>library.length),0);
 await compatibility(fresh);await fresh.locator('#influence').fill('100');
 const startup=await storedPrefs(fresh);
 await nav(fresh,'home');await openNamed(fresh,'C09 project A');
 assert.equal(await exact(fresh),a);
 assert.equal(await storedPrefs(fresh),startup);
 const aCopy=await saveAs(fresh,'C09 project A copy');
 assert.notEqual(aCopy,aId);assert.equal(await exact(fresh),a);
 assert.equal(await storedPrefs(fresh),startup);

 await fresh.locator('#homeContinue').click();
 const beforeMoveUndo=await prefRevision(fresh);
 await fresh.locator('#undoOrder').click();
 assert.equal(await prefRevision(fresh),beforeMoveUndo);assert.equal(await storedPrefs(fresh),startup);
 assert.notEqual(await exact(fresh),a);
 await compatibility(fresh);await fresh.locator('#influence').fill('0');
 await undo(fresh);assert.equal(JSON.parse(await storedPrefs(fresh)).influence,77);
 assert.equal(await force(fresh),true);
 const copy=await exact(fresh),durableCopy=await readProjectExact(fresh,aCopy);
 assert.deepEqual(JSON.parse(durableCopy).payload,JSON.parse(copy));
 assert.equal(await readProjectExact(fresh,aId),durableA);
 assert.equal(await readProjectExact(fresh,bId),durableB);

 const downloaded=await fullHtml(fresh,t,context);
 assert.equal(await exact(downloaded),copy);
 assert.equal((await livePrefs(downloaded)).influence,77);
 await nav(fresh,'home');await openNamed(fresh,'C09 project B');
 assert.equal(await exact(fresh),b);
 assert.equal((await livePrefs(fresh)).influence,0);
 assert.equal(JSON.parse(await storedPrefs(fresh)).influence,77);
 assert.equal(await readProjectExact(fresh,bId),durableB);
 assert.equal(await readProjectExact(fresh,aId),durableA);
 t.diagnostic(JSON.stringify({finding:'WB-PREF-UNDO',engine,digest,count:10000,scopes:[JSON.parse(a).info.collectionId,JSON.parse(b).info.collectionId],
  projectA:hash(durableA),projectB:hash(durableB),copy:hash(durableCopy),exactPortable:true,nonPreferenceUndoPreservedGlobal:true,zeroOutbound:true}));
});
