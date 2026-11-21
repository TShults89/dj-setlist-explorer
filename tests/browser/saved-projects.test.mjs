import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,toXml} from '../helpers/synthetic.mjs';

let browser,url;
before(async()=>{
 url=(await build()).href;
 browser=await chromium.launch({executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
});
after(async()=>await browser?.close());

const nav=(page,screen)=>page.locator('.application-nav [data-application-screen="'+screen+'"]').click();
const close=(page,id)=>page.locator('#'+id+' [data-editor-close]').click();
const ids=page=>page.evaluate(()=>playlist.map(track=>track.id));
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
const openSet=(page,name)=>page.getByRole('button',{name:'Open '+name,exact:true}).click();
const manage=(page,name)=>page.getByRole('button',{name:'Manage '+name,exact:true}).click();
const active=(page,name)=>page.waitForFunction(name=>activeProject?.name===name&&!projectBusy,name);
const ready=page=>page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
const settled=page=>page.waitForFunction(()=>!projectBusy&&!autoDirty&&!autoSaving&&autoStatusCurrent.state==='saved');
async function open(t,{denied=false,mobile=false}={}){
 const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:mobile?{width:390,height:844}:{width:1050,height:800}});
 const requests=[],errors=[],decisions=[];
 if(denied)await context.addInitScript(()=>Object.defineProperty(window,'indexedDB',{get(){throw Error('Synthetic browser storage denial');}}));
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.type()==='beforeunload'||decisions.shift()===true?dialog.accept():dialog.dismiss());
 });
 t.after(async()=>{await context.close();assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);});
 const page=await context.newPage();
 await page.goto(url);await ready(page);
 return {page,context,decisions};
}
async function importXml(page,count,tracks=makeCatalog(count)){
 await page.locator('[data-home-task="homeImportDialog"]').click();
 const prior=await page.evaluate(()=>libraryInfo.revision);
 await page.locator('#homeImportDialog #newXmlFile').setInputFiles({name:'synthetic-projects.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
 await page.waitForFunction(({count,prior})=>library.length===count&&!importBusy&&libraryInfo.revision!==prior,{count,prior});
 await close(page,'homeImportDialog');
}

for(const count of [3206,10000])test(`${count} tracks: opening an older project retains verified newer same-collection XML`,async t=>{
 const {page}=await open(t);
 await importXml(page,count);
 await saveAs(page,'Synthetic earlier');
 const earlier=JSON.parse(await exact(page));
 const oldId=await page.evaluate(()=>activeProject.id);
 await saveAs(page,'Synthetic updated');
 await importXml(page,count+1);
 await settled(page);
 const revised=JSON.parse(await exact(page));
 assert.notEqual(revised.info.revision,earlier.info.revision);
 await openSet(page,'Synthetic earlier');
 await active(page,'Synthetic earlier');
 await settled(page);
 const reopened=JSON.parse(await exact(page));
 assert.equal(reopened.info.revision,revised.info.revision);
 assert.equal(reopened.library.length,count+1);
 assert.deepEqual(reopened.session,earlier.session);
 const previous=await page.evaluate(async id=>(await readProject(id,activeProject.versions[0].id)).payload.info.revision,oldId);
 assert.equal(previous,earlier.info.revision);
});

test('opening a project that references a removed track refuses newer XML reconciliation atomically',async t=>{
 const {page}=await open(t);
 await importXml(page,36);
 const selected=(await ids(page))[0];
 await saveAs(page,'Synthetic earlier');
 await saveAs(page,'Synthetic updated');
 await page.locator('#homeContinue').click();
 await selectTrack(page,0);
 await page.locator('#editorRemove').click();
 await settled(page);
 await nav(page,'home');
 const update=makeCatalog(37).filter(track=>track.id!==selected);
 await importXml(page,36,update);
 await settled(page);
 const revised=await exact(page);
 assert.ok(await page.evaluate(id=>!library.some(track=>track.id===id),selected));
 await openSet(page,'Synthetic earlier');
 await page.getByText(/Could not open this set with the newer active XML/).waitFor();
 await active(page,'Synthetic updated');
 assert.equal(await exact(page),revised);
});

test('a fresh window offers a newer durable same-collection XML and keeps the choice explicit',async t=>{
 const {page,decisions}=await open(t);
 await importXml(page,80);
 await saveAs(page,'Synthetic earlier');
 const older=JSON.parse(await exact(page));
 await saveAs(page,'Synthetic newer');
 await importXml(page,81);
 await settled(page);
 const fresh=JSON.parse(await exact(page));
 await page.reload();await ready(page);
 assert.equal(await page.evaluate(()=>library.length),0);
 const prompts=[];
 function record(dialog){if(dialog.type()==='confirm'&&!prompts.includes(dialog.message()))prompts.push(dialog.message());}
 page.on('dialog',record);
 await openSet(page,'Synthetic earlier');
 await active(page,'Synthetic earlier');
 assert.deepEqual(JSON.parse(await exact(page)).session,older.session);
 assert.equal(await page.evaluate(()=>library.length),80);
 assert.match(prompts.at(-1),/newer verified XML.*Synthetic newer/);
 await page.reload();await ready(page);
 decisions.push(true);
 await openSet(page,'Synthetic earlier');
 await active(page,'Synthetic earlier');
 await settled(page);
 const reopened=JSON.parse(await exact(page));
 assert.equal(reopened.info.revision,fresh.info.revision);
 assert.equal(reopened.library.length,81);
 assert.deepEqual(reopened.session,older.session);
});

test('collection rules survive projects, restart and an editable portable project',async t=>{
 const {page}=await open(t);
 await importXml(page,80);
 await saveAs(page,'Synthetic starting project');
 const original=await ids(page);
 await saveAs(page,'Synthetic alternate project');
 await nav(page,'editor');
 const track=page.locator('[data-studio-select]').first();
 const id=await track.getAttribute('data-studio-select');
 await track.click();
 await page.locator('#editorTrackMore').click();
 await page.locator('#editorExclusionActions summary').click();
 await page.locator('#editorExclusionActions [data-exclusion-mode="track"]').click();
 assert.match(await page.locator('#editorTrackNotice').textContent(),/exact track will be skipped/);
 await page.keyboard.press('Escape');
 await nav(page,'home');
 await openSet(page,'Synthetic starting project');
 await active(page,'Synthetic starting project');
 assert.deepEqual(await ids(page),original);
 const excluded=p=>p.evaluate(id=>exclusionMatcher()?.(library.find(track=>track.id===id)),id);
 assert.equal(await excluded(page),true);

 await page.reload();await ready(page);
 await openSet(page,'Synthetic starting project');
 await active(page,'Synthetic starting project');
 assert.equal(await excluded(page),true);
 await nav(page,'home');
 const exported=await download(t,page,'#projectExport','synthetic-exclusions.djset');
 const {page:portable}=await open(t);
 await portable.locator('#projectFile').setInputFiles(exported);
 await active(portable,'Synthetic starting project');
 assert.equal(await excluded(portable),true);
 assert.deepEqual(await ids(portable),original);
});
async function submitName(page,name){
 await page.locator('#projectName').fill(name);
 await page.locator('#projectNameForm [type=submit]').click();
 await page.locator('#projectNameDialog').waitFor({state:'hidden'});
}
async function saveAs(page,name){
 await page.locator('#projectSaveAs').click();
 await submitName(page,name);
 await active(page,name);
}
async function selectTrack(page,slot){
 const id=(await ids(page))[slot];
 await page.locator('[data-studio-select="'+id+'"]').click();
 return id;
}
async function move(page,from,to){
 await selectTrack(page,from);
 await page.locator('#editorMove').click();
 await page.locator('#studioPosition').selectOption(String(to));
 await close(page,'editorTrackDialog');
}
async function download(t,page,selector,name){
 const directory=await mkdtemp(join(tmpdir(),'dj-project-test-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 const event=page.waitForEvent('download');
 await page.locator(selector).click();
 const result=await event,file=join(directory,name);
 await result.saveAs(file);
 return file;
}

test('3206 tracks: create, edit, checkpoint, duplicate, rename, restore, Save As, delete, and reopen independent sets',async t=>{
 let {page,context,decisions}=await open(t);
 await importXml(page,3206);
 await page.locator('#projectSave').click();
 await submitName(page,'Synthetic opening');
 await active(page,'Synthetic opening');
 const first=await exact(page),original=await ids(page);
 await page.locator('#homeContinue').click();
 await move(page,3,6);
 await settled(page);
 const edited=await exact(page);
 assert.notEqual(edited,first);

 await nav(page,'home');
 await manage(page,'Synthetic opening');
 await page.locator('#projectCheckpoint').click();
 await page.getByText('Checkpoint saved.',{exact:true}).last().waitFor();
 await page.locator('#projectDuplicate').click();
 await submitName(page,'Synthetic second set');
 assert.equal(await page.evaluate(()=>activeProject.name),'Synthetic opening');
 await openSet(page,'Synthetic second set');
 await active(page,'Synthetic second set');
 assert.equal(await exact(page),edited);
 await page.locator('#studioConfigure').click();
 await page.locator('#buildProfile').selectOption('build');
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 await settled(page);
 assert.equal(await page.evaluate(()=>cfg.profile),'build');
 const other=await exact(page);
 await nav(page,'home');
 await manage(page,'Synthetic second set');
 await page.locator('#projectRename').click();
 await submitName(page,'Synthetic renamed');
 await active(page,'Synthetic renamed');
 assert.equal(await exact(page),other);
 await openSet(page,'Synthetic opening');
 await active(page,'Synthetic opening');
 assert.equal(await exact(page),edited);

 await nav(page,'home');
 await manage(page,'Synthetic opening');
 assert.match(await page.locator('#projectVersions').innerText(),/min · .*tracks/);
 decisions.push(true);
 await page.locator('#projectVersions [data-project-restore]').last().click();
 await page.locator('#application-editor').waitFor();
 assert.deepEqual(await ids(page),original);
 assert.equal(await exact(page),first);
 await nav(page,'home');
 await manage(page,'Synthetic opening');
 assert.match(await page.locator('#projectVersions').innerText(),/Before restore/);
 await close(page,'projectManageDialog');

 await saveAs(page,'Synthetic third set');
 await page.locator('#projectSearch').fill('renamed');
 assert.equal(await page.locator('#projectList li').count(),1);
 await page.locator('#projectSearch').fill('');
 await manage(page,'Synthetic third set');
 await page.locator('#projectDelete').click();
 await page.waitForFunction(()=>!projectBusy);
 assert.ok(await page.locator('#projectManageDialog').isVisible());
 decisions.push(true);
 await page.locator('#projectDelete').click();
 await page.locator('#projectManageDialog').waitFor({state:'hidden'});
 assert.equal(await page.evaluate(()=>activeProject),null);
 assert.deepEqual(await ids(page),original);
 await page.close();

 page=await context.newPage();
 await page.goto(url);await ready(page);
 assert.equal(await page.evaluate(()=>activeProject),null);
 await openSet(page,'Synthetic renamed');
 await active(page,'Synthetic renamed');
 assert.equal(await exact(page),other);
 assert.ok(await page.evaluate(async()=>{
  const count=await projectTransaction('readonly',(stores,done)=>{const query=stores.catalogs.count();query.onsuccess=()=>done(query.result);});
  // The XML and the pre-import empty library are shared across all project versions.
  return count===2;
 }));
});

test('editor Save As forks pending edits without writing a source revision and preserves exact history',async t=>{
 const {page}=await open(t);await importXml(page,3206);
 await saveAs(page,'Synthetic source');
 const original=await page.evaluate(async()=>JSON.stringify(await readProject(activeProject.id)));
 const sourceId=await page.evaluate(()=>activeProject.id);
 await nav(page,'editor');
 await page.evaluate(()=>{
  document.getElementById('reroll').click();
  document.getElementById('editorSaveAs').click();
 });
 const branch=await exact(page);
 await page.waitForTimeout(900);
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),original);
 assert.equal(await page.evaluate(()=>flushAutoSave(true)),false);
 await submitName(page,'Synthetic variation');
 await active(page,'Synthetic variation');
 assert.notEqual(await page.evaluate(()=>activeProject.id),sourceId);
 assert.equal(await exact(page),branch);
 assert.equal(await page.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload)),branch);
 assert.match(await page.locator('#studioSetTitle').textContent(),/Synthetic variation/);
 assert.match(await page.locator('#libraryImportMessage').textContent(),/Now editing.*independent set/);
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 await settled(page);
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),original);
 await page.locator('#editorSaveAs').click();await submitName(page,'Synthetic variation two');
 await active(page,'Synthetic variation two');
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),original);
 await nav(page,'home');await openSet(page,'Synthetic source');await active(page,'Synthetic source');
 assert.equal(await exact(page),JSON.stringify(JSON.parse(original).payload));
});

test('Save As: cancelling after the debounce expires resumes the original AutoSave',async t=>{
 const {page}=await open(t);await importXml(page,80);await saveAs(page,'Synthetic cancellation source');
 await nav(page,'editor');
 const sourceId=await page.evaluate(()=>activeProject.id);
 await page.evaluate(()=>{
  document.getElementById('reroll').click();
  document.getElementById('editorSaveAs').click();
 });
 const working=await exact(page);
 await page.waitForTimeout(900);
 assert.equal(await page.evaluate(()=>autoDirty&&!autoSaveTimer&&!autoSaving),true);
 await close(page,'projectNameDialog');
 await page.waitForTimeout(1100);
 assert.equal(await page.evaluate(()=>!autoDirty&&!autoSaving&&autoStatusCurrent.state==='saved'),true);
 assert.equal(await page.evaluate(()=>activeProject.id),sourceId);
 assert.equal(await page.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload)),working);
});

test('Save As: portable reopen retains one functional editor Save As control',async t=>{
 const {page,context}=await open(t);await importXml(page,80);await saveAs(page,'Synthetic portable source');await nav(page,'editor');
 const expected=await exact(page);
 await nav(page,'home');await page.locator('[data-home-task="homeBackupsDialog"]').click();
 const html=await download(t,page,'#homeBackupsDialog [data-save-session]','synthetic-save-as-roundtrip.html');
 const reopened=await context.newPage();await reopened.goto(pathToFileURL(html).href);await ready(reopened);
 assert.equal(await exact(reopened),expected);
 assert.equal(await reopened.locator('#editorSaveAs').count(),1);
 await nav(reopened,'editor');await reopened.locator('#editorSaveAs').click();
 await submitName(reopened,'Synthetic reopened variation');await active(reopened,'Synthetic reopened variation');
 assert.equal(await exact(reopened),expected);
});

test('failed editor Save As retains working edits and source head, retry creates an independent unnamed or named copy',async t=>{
 const {page}=await open(t);await importXml(page,80);await nav(page,'editor');
 await page.locator('#editorSaveAs').click();await submitName(page,'Synthetic first');
 await active(page,'Synthetic first');
 const sourceId=await page.evaluate(()=>activeProject.id);
 const durable=await page.evaluate(async()=>JSON.stringify(await readProject(activeProject.id)));
 await page.evaluate(()=>{
  document.getElementById('reroll').click();
  document.getElementById('editorSaveAs').click();
  window.normalProjectWrite=writeProjectRevision;
  writeProjectRevision=async()=>{throw new DOMException('Synthetic quota failure','QuotaExceededError');};
 });
 const working=await exact(page);
 await page.locator('#projectName').fill('Synthetic retry');
 await page.locator('#projectNameForm [type=submit]').click();
 await page.getByText('Synthetic quota failure',{exact:true}).last().waitFor();
 assert.equal(await exact(page),working);
 assert.equal(await page.evaluate(()=>activeProject.id),sourceId);
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),durable);
 assert.match(await page.locator('#autoSaveStatus').textContent(),/Save Failed/);
 assert.ok(await page.locator('#projectNameDialog').isVisible());
 await page.evaluate(()=>writeProjectRevision=window.normalProjectWrite);
 await submitName(page,'Synthetic retry');await active(page,'Synthetic retry');
 assert.equal(await exact(page),working);
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),durable);
});

test('Save As from a stale tab branches its own working copy while the newer original remains durable',async t=>{
 const {page,context}=await open(t);await importXml(page,80);await saveAs(page,'Synthetic shared');
 const sourceId=await page.evaluate(()=>activeProject.id);
 const second=await context.newPage();await second.goto(url);await ready(second);
 await openSet(second,'Synthetic shared');await active(second,'Synthetic shared');
 await nav(page,'editor');await page.locator('#editorSaveAs').click();
 const stale=await exact(page);
 await second.evaluate(()=>{document.getElementById('reroll').click();});
 await settled(second);
 const newer=await second.evaluate(async()=>JSON.stringify(await readProject(activeProject.id)));
 await submitName(page,'Synthetic stale copy');await active(page,'Synthetic stale copy');
 assert.equal(await exact(page),stale);
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),newer);
 await page.evaluate(()=>document.getElementById('reroll').click());await settled(page);
 assert.equal(await page.evaluate(async id=>JSON.stringify(await readProject(id)),sourceId),newer);
});

test('10000 tracks: .djset round trip, exact draft and history, corruption rollback, earlier HTML and new set isolation',async t=>{
 const {page,context,decisions}=await open(t,{mobile:true});
 await importXml(page,10000);
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildSetName').fill('Synthetic full collection');
 await page.locator('[data-build-open="buildTracks"]').click();
 await page.locator('#buildTrackSearch').fill('Track 10000');
 await page.locator('[data-build-add-track="10000"]').click();
 await page.locator('#buildTracks [data-build-close]').click();
 await page.locator('[data-build-track="10000"][data-placement-field="placement"]').selectOption('opening');
 await page.locator('[data-build-track="10000"][data-placement-field="locked"]').check();
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.equal((await ids(page))[0],'10000');
 await move(page,4,7);
 await page.locator('#studioConfigure').click();
 await page.locator('#buildSetName').fill('Synthetic pending edit');
 await nav(page,'home');
 await saveAs(page,'Synthetic portable');
 const initial=await exact(page);
 const portable=await download(t,page,'#projectExport','synthetic.djset');
 const data=await readFile(portable,'utf8');
 assert.ok(Buffer.byteLength(data)<8000000);
 assert.equal(JSON.parse(data).format,'dj-set-project');
 assert.doesNotMatch(data,/<script|file:\/\/localhost\//);
 await page.locator('#projectFile').setInputFiles({name:'corrupt.djset',mimeType:'application/json',buffer:Buffer.from(data.replace('Synthetic portable','Tampered name'))});
 await page.getByText(/integrity check failed/).waitFor();
 assert.equal(await exact(page),initial);
 const wrong=await page.evaluate(async text=>{
  const file=JSON.parse(text);
  file.payload.info.collectionId='another-collection';
  return JSON.stringify(await sealSessionPayload(file));
 },data);
 await page.locator('#projectFile').setInputFiles({name:'wrong-identity.djset',mimeType:'application/json',buffer:Buffer.from(wrong)});
 await page.getByText(/collection identity mismatch/).waitFor();
 assert.equal(await exact(page),initial);

 await page.locator('#projectFile').setInputFiles(portable);
 await active(page,'Synthetic portable');
 await page.locator('#application-editor').waitFor();
 assert.equal(await exact(page),initial);
 await nav(page,'home');
 assert.equal(await page.locator('#projectList li').count(),2);
 await page.locator('[data-home-task="homeBackupsDialog"]').click();
 const html=await download(t,page,'#homeBackupsDialog [data-save-session]','synthetic-legacy.html');
 assert.doesNotMatch((await readFile(html,'utf8')).split('<script id="appLogic">')[0],/<ul id="projectList">/);
 const legacy=await context.newPage();
 await legacy.goto(pathToFileURL(html).href);await ready(legacy);
 assert.equal(await exact(legacy),initial);
 assert.equal(await legacy.evaluate(()=>activeProject),null);
 await legacy.close();
 await close(page,'homeBackupsDialog');

 await page.locator('#appStartNewSet').click();
 await page.locator('#application-build').waitFor();
 assert.equal(await page.evaluate(()=>activeProject),null);
 await page.locator('#buildSetName').fill('Synthetic separate draft');
 await nav(page,'home');
 decisions.push(true);
 await page.locator('[data-project-open]').first().click();
 await active(page,'Synthetic portable');
 assert.equal(await exact(page),initial);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
});

test('interrupted or quota-failed project writes preserve the last durable head and a stale tab cannot overwrite it',async t=>{
 const {page,context,decisions}=await open(t);
 await importXml(page,3206);
 await saveAs(page,'Synthetic durable');
 const first=await exact(page);
 const tab=await context.newPage();
 await tab.goto(url);await ready(tab);
 await openSet(tab,'Synthetic durable');
 await active(tab,'Synthetic durable');
 await page.locator('#homeContinue').click();
 await page.evaluate(()=>{
  window.originalProjectPut=IDBObjectStore.prototype.put;
  IDBObjectStore.prototype.put=function(...args){
   if(this.name==='projects')throw new DOMException('Synthetic quota limit','QuotaExceededError');
   return window.originalProjectPut.apply(this,args);
  };
 });
 await move(page,3,5);
 await page.waitForFunction(()=>autoStatusCurrent.state==='failed'&&!autoSaving);
 assert.equal(await page.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload.session)),JSON.stringify(JSON.parse(first).session));
 await page.evaluate(()=>{
  IDBObjectStore.prototype.put=function(...args){
   const request=window.originalProjectPut.apply(this,args);
   if(this.name==='projects')this.transaction.abort();
   return request;
  };
 });
 await page.locator('#projectSave').click();
 await page.waitForFunction(()=>!projectBusy&&!autoSaving&&autoStatusCurrent.state==='failed');
 assert.equal(await page.evaluate(async()=>JSON.stringify((await readProject(activeProject.id)).payload.session)),JSON.stringify(JSON.parse(first).session));
 await page.evaluate(()=>{IDBObjectStore.prototype.put=window.originalProjectPut;});
 await page.locator('#projectSave').click();
 await settled(page);
 const durable=await exact(page);
 await move(tab,4,7);
 await tab.waitForFunction(()=>autoStatusCurrent.state==='failed'&&!autoSaving);
 assert.match(await tab.locator('#autoSaveStatus').innerText(),/another window/);
 assert.notEqual(await exact(tab),durable);
 await nav(tab,'home');
 await saveAs(tab,'Synthetic recovered copy');
 await nav(page,'home');
 assert.equal(await exact(page),durable);
 assert.ok(await page.evaluate(async()=> (await listProjects()).projects.length===2));
});

test('when browser storage is unavailable, export and reopen an editable working copy',async t=>{
 const {page,decisions}=await open(t,{denied:true});
 await importXml(page,36);
 await page.locator('#projectSaveAs').click();
 await page.locator('#projectName').fill('Synthetic unsaved');
 await page.locator('#projectNameForm [type=submit]').click();
 await page.locator('#projectNameDialog .project-dialog-status').getByText(/storage denial/).waitFor();
 await close(page,'projectNameDialog');
 assert.equal(await page.evaluate(()=>activeProject),null);
 const first=await ids(page);
 const portable=await download(t,page,'#projectExport','synthetic-fallback.djset');
 decisions.push(true,true);
 await page.locator('#projectFile').setInputFiles(portable);
 await page.locator('#application-editor').waitFor();
 assert.deepEqual(await ids(page),first);
 assert.equal(await page.evaluate(()=>activeProject),null);
 assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed/);
});

test('rotation, artist choices and fixed tracks survive a project switch and reload independently',async t=>{
 const {page}=await open(t);
 await importXml(page,3206);
 await page.locator('#appStartNewSet').click();
 const generate=async()=>{
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
 };
 await page.locator('[data-build-open="buildArtists"]').click();
 await page.locator('#buildArtistSearch').fill('Fictional Producer 01');
 await page.locator('[data-build-artist="fictional producer 01"]').click();
 await page.locator('#buildArtists [data-build-close]').click();
 await page.locator('[data-build-open="buildTracks"]').click();
 await page.locator('#buildTrackSearch').fill('1');
 await page.locator('[data-build-add-track="1"]').click();
 await page.locator('#buildTracks [data-build-close]').click();
 await page.locator('[data-build-track="1"][data-placement-field="placement"]').selectOption('opening');
 await page.locator('[data-build-track="1"][data-placement-field="locked"]').check();
 await generate();
 await nav(page,'home');
 await saveAs(page,'Synthetic rotation A');
 await page.locator('#homeContinue').click();
 await page.locator('#refreshOrder').click();
 await page.waitForFunction(()=>!refreshBusy);
 await settled(page);
 const a=await exact(page);
 assert.equal((await ids(page))[0],'1');
 assert.equal(await page.evaluate(()=>cfg.refreshHistory.length),2);

 await nav(page,'home');
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildProfile').selectOption('build');
 await page.locator('[data-build-open="buildAdvanced"]').click();
 await page.locator('#buildResetRotation').check();
 await page.locator('#buildAdvanced [data-build-close]').click();
 await generate();
 await nav(page,'home');
 await saveAs(page,'Synthetic rotation B');
 const b=await exact(page);
 assert.ok(await page.evaluate(()=>cfg.refreshHistory.length===0&&cfg.preferredArtists.length===0&&cfg.mustPlay.length===0));

 await page.reload();
 await ready(page);
 await openSet(page,'Synthetic rotation A');
 await active(page,'Synthetic rotation A');
 assert.equal(await exact(page),a);
 await nav(page,'home');
 await openSet(page,'Synthetic rotation B');
 await active(page,'Synthetic rotation B');
 assert.equal(await exact(page),b);
});

test('track searches follow an updated XML and never leak overlapping IDs across saved collections',async t=>{
 const {page}=await open(t);
 const older=makeCatalog(36);
 older[35].title='Q.R.V.Z';
 await page.locator('[data-home-task="homeImportDialog"]').click();
 const input=page.locator('#newXmlFile');
 const upload=async (name,tracks)=>{
  await input.setInputFiles({name,mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
  await page.waitForFunction(name=>libraryInfo.name===name&&!importBusy,name);
 };
 await upload('synthetic-original.xml',older);
 await close(page,'homeImportDialog');
 await saveAs(page,'Synthetic original');
 const firstScope=await page.evaluate(()=>collectionScope());
 async function browse(query,expected){
  await page.locator('#appBrowseMusic').click();
  await page.locator('#findTrack').fill(query);
  assert.deepEqual(await page.locator('#catalogue tr td:first-child strong').allTextContents(),expected);
  await close(page,'editorLibraryDialog');
 }
 await browse('qrvz',['Q.R.V.Z']);
 const newer=[...older,{...older[35],id:'UPDATED-37',title:'Synthetic 夜 — After-Hours'}];
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await upload('synthetic-updated.xml',newer);
 await close(page,'homeImportDialog');
 await settled(page);
 assert.equal(await page.evaluate(()=>collectionScope()),firstScope);
 await browse('夜 after hours',['Synthetic 夜 — After-Hours']);
 await browse('updated-37',['Synthetic 夜 — After-Hours']);

 await page.locator('#appStartNewSet').click();
 await nav(page,'home');
 const unrelated=makeCatalog(36).map(t=>({...t,title:'Synthetic Alternate '+t.id}));
 unrelated[35].title='Synthetic Distant Signal';
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#xmlImportMode').selectOption('new');
 await upload('synthetic-unrelated.xml',unrelated);
 await close(page,'homeImportDialog');
 await saveAs(page,'Synthetic unrelated');
 assert.notEqual(await page.evaluate(()=>collectionScope()),firstScope);
 await browse('qrvz',[]);
 await browse('36',['Synthetic Distant Signal']);
 await openSet(page,'Synthetic original');
 await active(page,'Synthetic original');
 await nav(page,'home');
 await browse('qrvz',['Q.R.V.Z']);
 await browse('updated-37',['Synthetic 夜 — After-Hours']);
});
