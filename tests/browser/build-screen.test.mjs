import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {alphaCatalog,makeCatalog,toXml,placementCatalog} from '../helpers/synthetic.mjs';

let browser,url;
before(async()=>{
 url=(await build()).href;
 browser=await chromium.launch({headless:true,executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH});
});
after(async()=>await browser?.close());

async function open(t,width=1440,height=900){
 const context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width,height}});
 const errors=[],requests=[];
 await context.route(/^https?:\/\//,route=>{requests.push(route.request().url());return route.abort();});
 context.on('page',page=>{
  page.on('pageerror',error=>errors.push(error.message));
  page.on('dialog',dialog=>dialog.type()==='beforeunload'?dialog.accept():dialog.dismiss());
 });
 t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});
 const page=await context.newPage();
 await page.goto(url);
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 return page;
}
async function importTracks(page,tracks){
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-build.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
 await page.waitForFunction(count=>library.length===count&&!importBusy,tracks.length);
}
const nav=(page,screen)=>page.locator('.application-nav [data-application-screen="'+screen+'"]').click();
const openDialog=(page,id)=>page.locator('[data-build-open="'+id+'"]').click();
const done=(page,id)=>page.locator('#'+id+' [data-build-close]').click();
async function addTrack(page,id){
 await page.locator('#buildTrackSearch').fill('Track '+id.padStart(5,'0'));
 await page.locator('[data-build-add-track="'+id+'"]').click();
}
const committed=page=>page.evaluate(()=>{
 const frame=selectionFrame();
 delete frame.cfg.buildDraft;
 return JSON.stringify({frame,history:historyFrame()});
});
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));

test('new Must-Play exact locks use the pending region and profile when the song is absent from the current set',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 const tracks=await page.evaluate(()=>library.filter(track=>!playlist.some(selected=>selected.id===track.id)).slice(0,3));
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildProfile').selectOption('festival');
 for(const [index,placement] of ['middle','peak','late'].entries()){
  await openDialog(page,'buildTracks');
  await page.locator('#buildTrackSearch').fill(tracks[index].title);
  await page.locator('[data-build-add-track="'+tracks[index].id+'"]').click();
  await done(page,'buildTracks');
  const target='[data-build-track="'+tracks[index].id+'"]';
  await page.locator(target+'[data-placement-field="placement"]').selectOption(placement);
  await page.locator(target+'[data-placement-field="locked"]').check();
  const expected=placement==='middle'?13:placement==='peak'?20:20;
  assert.equal(Number(await page.locator(target+'[data-placement-field="slot"]').inputValue()),expected);
 }
});

for(const count of [3206,10000])test('Build '+count+' tracks: flexible closer, middle song, fixed closer and refresh use the real planner',async t=>{
 const page=await open(t);await importTracks(page,placementCatalog(count));
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildProfile').selectOption('festival');
 await openDialog(page,'buildAdvanced');
 await page.locator('[data-build-field="start"]').fill('125');await page.locator('[data-build-field="peak"]').fill('132');
 await done(page,'buildAdvanced');
 await openDialog(page,'buildTracks');
 await page.locator('#buildTrackSearch').fill('Synthetic Dotted Signal');
 await page.locator('[data-build-add-track="1"]').click();
 await page.locator('#buildTrackSearch').fill('Synthetic Skyline');
 await page.locator('[data-build-add-track="2"]').click();
 await done(page,'buildTracks');
 await page.locator('[data-build-track="1"][data-placement-field="placement"]').selectOption('middle');
 await page.locator('[data-build-track="2"][data-placement-field="placement"]').selectOption('closing');
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.ok(await page.evaluate(()=>playlist.findIndex(t=>t.id==='2')>=22));
 assert.ok(await page.evaluate(()=>Math.abs(playlist.findIndex(t=>t.id==='1')/24-.5)<=.15));
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 assert.ok(await page.evaluate(()=>playlist.findIndex(t=>t.id==='2')>=22&&playlist.some(t=>t.id==='1')));
 await page.locator('#studioConfigure').click();
 await page.locator('[data-build-track="2"][data-placement-field="locked"]').check();
 await page.locator('#buildGenerate').click();await page.locator('#application-editor').waitFor();
 assert.equal(await page.evaluate(()=>playlist.at(-1).id),'2');
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 assert.equal(await page.evaluate(()=>playlist.at(-1).id),'2');
});
test('start and discard the first draft invalidates an older Build import',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await nav(page,'build');await openDialog(page,'buildArtists');
 await delayPreferenceFiles(page);
 const original=await exact(page),file='synthetic-before-discard.json';
 assert.equal(await page.evaluate(()=>Object.hasOwn(cfg,'buildDraft')),false);
 await selectPreferenceFile(page,'#buildPreferenceFile',file,'Fictional file artist');
 await done(page,'buildArtists');await nav(page,'home');
 await page.locator('#appStartNewSet').click();
 assert.equal(await page.evaluate(()=>cfg.buildDraft.mode),'new');
 await page.locator('#buildDiscard').click();
 assert.equal(await exact(page),original);
 await openDialog(page,'buildArtists');
 await page.evaluate(name=>window.preferenceReads[name](),file);
 const status=page.locator('#buildArtistStatus');
 await page.waitForFunction(()=>/cancelled|Preferences loaded/.test(document.getElementById('buildArtistStatus').textContent));
 await assertDraftCheckpoint(page,await exact(page));
 assert.match(await status.textContent(),/cancelled.*Retry/i);
 assert.equal(await exact(page),original);
});

test('Build edit and revert invalidates a pending Compatibility import',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.locator('#appStartNewSet').click();
 await nav(page,'home');await page.locator('#appCompatibility').click();
 await page.locator('#studioArtistOptions summary').click();await delayPreferenceFiles(page);
 const original=await exact(page),file='synthetic-before-build-edit.json';
 await selectPreferenceFile(page,'#importArtistPrefs',file,'Fictional file artist');
 await page.locator('#applicationCompatNotice [data-application-screen="editor"]').click();
 await nav(page,'build');await openDialog(page,'buildArtists');
 await page.locator('#buildArtistSearch').fill('Fictional newer choice');
 await page.locator('#buildArtistSearch').press('Enter');
 assert.notEqual(await exact(page),original);
 await page.locator('#buildClearArtists').click();
 assert.equal(await exact(page),original);
 await done(page,'buildArtists');await nav(page,'home');await page.locator('#appCompatibility').click();
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.waitForFunction(()=>/cancelled|Preferences loaded/.test(document.getElementById('notify').textContent));
 assert.match(await page.locator('#notify').textContent(),/cancelled.*Retry/i);
 assert.equal(await exact(page),original);
});

test('opening and leaving a project invalidates an older Build import',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.evaluate(()=>window.confirm=()=>true);
 await page.locator('#appStartNewSet').click();await openDialog(page,'buildArtists');
 await delayPreferenceFiles(page);
 const original=await exact(page),file='synthetic-before-project.json';
 await selectPreferenceFile(page,'#buildPreferenceFile',file,'Fictional file artist');
 await done(page,'buildArtists');await nav(page,'home');
 await page.locator('#projectSaveAs').click();
 await page.locator('#projectName').fill('Synthetic temporary project');
 await page.locator('#projectNameForm [type=submit]').click();
 await page.waitForFunction(()=>activeProject?.name==='Synthetic temporary project'&&!projectBusy);
 await page.getByRole('button',{name:'Manage Synthetic temporary project',exact:true}).click();
 await page.locator('#projectDelete').click();
 await page.waitForFunction(()=>!activeProject&&!projectBusy);
 assert.equal(await exact(page),original);
 await nav(page,'build');await openDialog(page,'buildArtists');
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.waitForFunction(()=>/cancelled|Preferences loaded/.test(document.getElementById('buildArtistStatus').textContent));
 assert.match(await page.locator('#buildArtistStatus').textContent(),/cancelled.*Retry/i);
 assert.equal(await exact(page),original);
});

test('same-collection catalog update invalidates an older Build import',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.locator('#appStartNewSet').click();await openDialog(page,'buildArtists');
 await delayPreferenceFiles(page);
 const scope=await page.evaluate(()=>collectionScope()),file='synthetic-before-catalog-update.json';
 await selectPreferenceFile(page,'#buildPreferenceFile',file,'Fictional file artist');
 await done(page,'buildArtists');await nav(page,'home');
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#xmlImportMode').selectOption('update');
 await importTracks(page,makeCatalog(81));
 await page.locator('#homeImportDialog [data-editor-close]').click();
 assert.equal(await page.evaluate(()=>collectionScope()),scope);
 const wanted=await exact(page);
 await nav(page,'build');await openDialog(page,'buildArtists');
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.waitForFunction(()=>/cancelled|Preferences loaded/.test(document.getElementById('buildArtistStatus').textContent));
 assert.match(await page.locator('#buildArtistStatus').textContent(),/cancelled.*Retry/i);
 assert.equal(await exact(page),wanted);
});

test('a named AutoSave revision still allows a pending Build import with zero influence',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.locator('#projectSaveAs').click();
 await page.locator('#projectName').fill('Synthetic continuing project');
 await page.locator('#projectNameForm [type=submit]').click();
 await page.waitForFunction(()=>activeProject?.name==='Synthetic continuing project'&&!projectBusy);
 await nav(page,'build');await openDialog(page,'buildArtists');await delayPreferenceFiles(page);
 const file='synthetic-during-checkpoint.json';
 await selectPreferenceFile(page,'#buildPreferenceFile',file,'Fictional file artist');
 assert.equal(await page.evaluate(async()=>{
  const before=activeProject;
  autoDirty=true;
  if(!await flushAutoSave(false,'checkpoint'))return false;
  return activeProject!==before&&activeProject.id===before.id;
 }),true);
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.getByText('Preferences loaded into the draft.',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[cfg.buildDraft.settings.preferredArtists,cfg.buildDraft.settings.influence]),[['Fictional file artist'],0]);
 assert.equal(await page.evaluate(()=>flushAutoSave()),true);
 const stored=await page.evaluate(async()=>{
  const {payload}=await readProject(activeProject.id);
  return [payload.session.frame.cfg.buildDraft.settings.preferredArtists,payload.session.frame.cfg.buildDraft.settings.influence];
 });
 assert.deepEqual(stored,[['Fictional file artist'],0]);
});
async function delayPreferenceFiles(page){
 await page.evaluate(()=>{
  const read=File.prototype.text;
  window.preferenceReads={};
  File.prototype.text=function(){
   if(!this.name.endsWith('.json'))return read.call(this);
   return new Promise(resolve=>{
    window.preferenceReads[this.name]=()=>{
     const text=read.call(this);
     resolve(text);
     return text;
    };
   });
  };
 });
}
async function selectPreferenceFile(page,input,name,artist){
 await page.locator(input).setInputFiles({name,mimeType:'application/json',buffer:Buffer.from(JSON.stringify({preferredArtists:[artist],influence:0,featurePreferredArtists:false}))});
 await page.waitForFunction(name=>typeof window.preferenceReads[name]==='function',name);
}
async function assertDraftCheckpoint(page,wanted){
 await page.evaluate(()=>flushAutoSave());
 await page.waitForFunction(()=>autoLastSaved&&!autoDirty&&!autoSaving);
 const saved=await page.evaluate(async()=>{
  const {payload}=await validateRecoveryRecord(await readRecoveryRecord(autoLastSaved.id));
  delete payload.integrity;
  return JSON.stringify(payload);
 });
 assert.equal(saved,wanted);
}

test('Build preference import cancels after an in-place artist edit and AutoSave retains the newer draft',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.locator('#appStartNewSet').click();
 await openDialog(page,'buildArtists');
 await delayPreferenceFiles(page);
 const file='synthetic-build-preferences.json';
 await selectPreferenceFile(page,'#buildPreferenceFile',file,'Fictional file artist');
 await page.locator('#buildArtistSearch').fill('Fictional newer choice');
 await page.locator('#buildArtistSearch').press('Enter');
 const wanted=await exact(page);
 await page.evaluate(name=>window.preferenceReads[name](),file);
 const status=page.locator('#buildArtistStatus');
 await page.waitForFunction(()=>/cancelled|Preferences loaded/.test(document.getElementById('buildArtistStatus').textContent));
 assert.equal(await exact(page),wanted);
 assert.match(await status.textContent(),/cancelled.*Retry/i);
 await assertDraftCheckpoint(page,wanted);
});

test('Compatibility preference import cancels after a newer edit and can be retried',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.locator('#appCompatibility').click();
 await page.locator('#studioArtistOptions summary').click();
 await delayPreferenceFiles(page);
 const file='synthetic-compatibility-preferences.json';
 await selectPreferenceFile(page,'#importArtistPrefs',file,'Fictional file artist');
 await page.locator('#artistSearch').fill('Fictional newer choice');
 await page.locator('#artistAdd').click();
 const wanted=await exact(page);
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.waitForFunction(()=>/cancelled|Preferences loaded/.test(document.getElementById('notify').textContent));
 assert.equal(await exact(page),wanted);
 assert.match(await page.locator('#notify').textContent(),/cancelled.*Retry/i);
 await assertDraftCheckpoint(page,wanted);
 await selectPreferenceFile(page,'#importArtistPrefs',file,'Fictional file artist');
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.getByText('Preferences loaded.',{exact:true}).waitFor();
 assert.deepEqual(await page.evaluate(()=>[cfg.preferredArtists,cfg.influence,cfg.featureArtists]),[['Fictional file artist'],0,false]);
});

test('Build ignores a superseded preference selection and applies the latest file',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 await page.locator('#appStartNewSet').click();
 await openDialog(page,'buildArtists');
 await delayPreferenceFiles(page);
 await selectPreferenceFile(page,'#buildPreferenceFile','synthetic-first.json','Fictional first file');
 await selectPreferenceFile(page,'#buildPreferenceFile','synthetic-latest.json','Fictional latest file');
 await page.evaluate(name=>window.preferenceReads[name](),'synthetic-first.json');
 assert.deepEqual(await page.evaluate(()=>cfg.buildDraft.settings.preferredArtists),[]);
 await page.evaluate(name=>window.preferenceReads[name](),'synthetic-latest.json');
 await page.getByText('Preferences loaded into the draft.').waitFor();
 assert.deepEqual(await page.evaluate(()=>cfg.buildDraft.settings.preferredArtists),['Fictional latest file']);
});

for(const surface of ['Build','Compatibility'])test(surface+' cancels a delayed preference import after an edit and explicit revert',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 const buildSurface=surface==='Build';
 if(buildSurface){
  await page.locator('#appStartNewSet').click();
  await openDialog(page,'buildArtists');
 }else{
  await page.locator('#appCompatibility').click();
  await page.locator('#studioArtistOptions summary').click();
 }
 await delayPreferenceFiles(page);
 const original=await exact(page),file='synthetic-preferences-before-revert.json';
 await selectPreferenceFile(page,buildSurface?'#buildPreferenceFile':'#importArtistPrefs',file,'Fictional file artist');
 if(buildSurface){
  await page.locator('#buildArtistSearch').fill('Fictional newer choice');
  await page.locator('#buildArtistSearch').press('Enter');
 }else{
  await page.locator('#artistSearch').fill('Fictional newer choice');
  await page.locator('#artistAdd').click();
 }
 assert.notEqual(await exact(page),original);
 await page.locator(buildSurface?'#buildClearArtists':'#clearArtists').click();
 const newer=await exact(page);
 assert.deepEqual(JSON.parse(newer).session.frame,JSON.parse(original).session.frame);
 await page.evaluate(name=>window.preferenceReads[name](),file);
 const status=buildSurface?'#buildArtistStatus':'#notify';
 await page.waitForFunction(selector=>/cancelled|Preferences loaded/.test(document.querySelector(selector).textContent),status);
 assert.match(await page.locator(status).textContent(),/cancelled.*Retry/i);
 assert.equal(await exact(page),newer);
 await assertDraftCheckpoint(page,newer);
});

for(const replacement of ['project','collection'])test('Build cancels a delayed preference import after a '+replacement+' switch',async t=>{
 const page=await open(t);await importTracks(page,makeCatalog(80));
 if(replacement==='project'){
  await page.evaluate(async()=>{
   await withProjectAction(()=>saveProjectAs('Synthetic other project'));
   await withProjectAction(()=>saveProjectAs('Synthetic original project'));
  });
  await nav(page,'editor');await page.locator('#studioConfigure').click();
 }else await page.locator('#appStartNewSet').click();
 await openDialog(page,'buildArtists');await delayPreferenceFiles(page);
 const file='synthetic-preferences-before-switch.json';
 await selectPreferenceFile(page,'#buildPreferenceFile',file,'Fictional file artist');
 await done(page,'buildArtists');await nav(page,'home');
 if(replacement==='project'){
  await page.getByRole('button',{name:'Open Synthetic other project',exact:true}).click();
  await page.waitForFunction(()=>activeProject?.name==='Synthetic other project'&&!projectBusy);
 }else{
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await page.locator('#xmlImportMode').selectOption('new');
  await importTracks(page,makeCatalog(81));
  await page.locator('#homeImportDialog [data-editor-close]').click();
 }
 const wanted=await exact(page);
 await page.evaluate(name=>window.preferenceReads[name](),file);
 await page.waitForFunction(()=>document.getElementById('buildArtistStatus').textContent.includes('cancelled'));
 assert.match(await page.locator('#buildArtistStatus').textContent(),/cancelled.*Retry/i);
 assert.equal(await exact(page),wanted);
});

test('Build artist picker puts an exact name before popular longer names and selects Unicode credits',async t=>{
 const page=await open(t,1050,800);
 const tracks=makeCatalog(36);
 tracks[0].artist='Fictional Écho; Fictional Partner';
 tracks[1].artist=tracks[2].artist='Fictional Écho Music';
 tracks[3].artist='夜 / 音';
 await importTracks(page,tracks);
 await page.locator('#appStartNewSet').click();
 await openDialog(page,'buildArtists');
 await page.locator('#buildArtistSearch').fill('Fictional Echo');
 assert.deepEqual(await page.locator('#buildArtistResults button').evaluateAll(buttons=>buttons.map(button=>button.dataset.buildArtist)),['fictional écho','fictional écho music']);
 await page.locator('[data-build-artist="fictional écho"]').click();
 await page.locator('#buildArtistSearch').fill('夜');
 await page.locator('[data-build-artist="夜/音"]').click();
 assert.match(await page.locator('#buildArtistChoices').textContent(),/夜/);
 await done(page,'buildArtists');
 assert.equal(await page.locator('#buildArtistSummary').textContent(),'Fictional Écho, 夜 / 音');
});

test('Build exposes the actual tempo target range and no ineffective genre toggle',async t=>{
 const page=await open(t,1050,800);
 await importTracks(page,makeCatalog(180));
 await nav(page,'editor');
 await page.locator('#studioConfigure').click();
 await openDialog(page,'buildAdvanced');
 const starting=page.locator('[data-build-field="start"]'),peak=page.locator('[data-build-field="peak"]');
 assert.equal(await page.locator('#buildAdvanced [data-build-field="allGenres"]').count(),0);
 const prior=await committed(page);
 await starting.fill('170');
 await starting.press('Tab');
 await done(page,'buildAdvanced');
 assert.ok(await page.locator('#buildAdvanced').isVisible());
 assert.equal(await committed(page),prior);
 await starting.fill('121');
 await peak.fill('130');
 await peak.press('Tab');
 await done(page,'buildAdvanced');
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.equal(await page.evaluate(()=>cfg.start),121);
});

test('Build drafts preserve live selection and commit real preferred artists and multiple Must-Play placements',async t=>{
 const page=await open(t,1440,900);
 await importTracks(page,alphaCatalog());
 await nav(page,'editor');
 await page.locator('[data-studio-select]').first().click();
 await page.locator('#studioList').evaluate(list=>{list.scrollTop=125;});
 const view=await page.evaluate(()=>captureStudioView());
 const before=await committed(page);
 await nav(page,'home');
 await page.locator('#appStartNewSet').click();
 await page.locator('#buildSetName').fill('Synthetic opening set');
 await page.locator('[data-build-duration="60"]').click();
 await page.locator('#buildStyle').selectOption('auto');
 await openDialog(page,'buildArtists');
 await page.locator('#buildArtistSearch').fill('Fictional Producer 01');
 await page.locator('[data-build-artist="fictional producer 01"]').click();
 await page.locator('#buildInfluence').fill('0');
 await page.locator('[data-build-field="featureArtists"]').uncheck();
 await done(page,'buildArtists');

 await openDialog(page,'buildTracks');
 await page.locator('#buildTrackSearch').fill('Synthetic Northern Signal');
 await page.locator('[data-build-add-track="1"]').click();
 assert.equal(await page.locator('[data-build-add-track="2"]').isDisabled(),true);
 await addTrack(page,'80');
 await addTrack(page,'90');
 await addTrack(page,'100');
 await done(page,'buildTracks');
 await page.locator('[data-build-track="1"][data-placement-field="placement"]').selectOption('opening');
 await page.locator('[data-build-track="1"][data-placement-field="locked"]').check();
 await page.locator('[data-build-track="80"][data-placement-field="placement"]').selectOption('closing');
 await page.locator('[data-build-track="80"][data-placement-field="locked"]').check();
 await page.locator('[data-build-track="90"][data-placement-field="locked"]').check();
 await page.locator('[data-build-track="90"][data-placement-field="slot"]').fill('5');
 await page.locator('[data-build-track="100"][data-placement-field="placement"]').selectOption('peak');
 assert.equal(await committed(page),before);
 await nav(page,'editor');
 const returned=await page.evaluate(()=>captureStudioView());
 assert.equal(returned.id,view.id);
 assert.equal(returned.scroll,view.scroll);
 await nav(page,'build');
 assert.equal(await page.locator('#buildSetName').inputValue(),'Synthetic opening set');
 const pending=await exact(page);
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.equal(await page.evaluate(()=>cfg.setName),'Synthetic opening set');
 assert.deepEqual(await page.evaluate(()=>[playlist[0].id,playlist.at(-1).id,playlist[4].id]),['1','80','90']);
 assert.equal(await page.evaluate(()=>playlist.some(track=>track.id==='100')&&cfg.influence===0&&!cfg.featureArtists),true);
 assert.equal(await page.evaluate(()=>new Set(playlist.map(recordingKey)).size),await page.evaluate(()=>playlist.length));
 await page.locator('#undoOrder').click();
 // The Undo frame restores the full prior selection and its pending draft.
 assert.equal(await exact(page),pending);
});

test('Edit Set Direction retains prior locks and editable drafts on conflicts and stale settings',async t=>{
 const page=await open(t,1050,800);
 await importTracks(page,makeCatalog(10000));
 await nav(page,'editor');
 await page.locator('[data-studio-select]').first().click();
 await page.locator('#editorProtection').click();
 await page.locator('#studioLock').selectOption('position');
 await page.locator('#editorTrackDialog [data-editor-close]').click();
 const prior=await committed(page);
 await page.locator('#studioConfigure').click();
 assert.equal(await page.locator('#buildGenerate').innerText(),'Apply & rebuild');
 await openDialog(page,'buildTracks');
 await addTrack(page,'9999');
 await addTrack(page,'10000');
 await done(page,'buildTracks');
 for(const id of ['9999','10000']){
  await page.locator('[data-build-track="'+id+'"][data-placement-field="placement"]').selectOption('opening');
  await page.locator('[data-build-track="'+id+'"][data-placement-field="locked"]').check();
 }
 const before=await exact(page);
 await page.locator('#buildGenerate').click();
 assert.match(await page.locator('#buildError').innerText(),/conflict|locked/i);
 assert.equal(await exact(page),before);
 assert.equal(await committed(page),prior);
 for(const id of ['9999','10000'])await page.locator('[data-build-track="'+id+'"][data-placement-field="locked"]').uncheck();
 await page.locator('#buildGenerate').click();
 await page.locator('#application-editor').waitFor();
 assert.equal(await page.evaluate(()=>cfg.locks[0].id===playlist[0].id),true);
 assert.equal(await page.evaluate(()=>['9999','10000'].every(id=>playlist.some(track=>track.id===id))),true);
 await page.locator('#studioConfigure').click();
 await page.locator('#buildSetName').fill('Synthetic stale draft');
 await nav(page,'home');
 await page.locator('#appCompatibility').click();
 await page.locator('.studio-nav a[href="#studioDirection"]').click();
 await page.locator('#studioProfile').selectOption('waves');
 await page.locator('#applicationCompatNotice button').click();
 await nav(page,'build');
 const stale=await exact(page);
 await page.locator('#buildGenerate').click();
 assert.match(await page.locator('#buildError').innerText(),/direction changed/i);
 assert.equal(await exact(page),stale);
 await nav(page,'home');
 const applied=await committed(page);
 await page.locator('#appStartNewSet').click();
 assert.equal(await page.locator('#buildGenerate').innerText(),'Generate Set');
 assert.equal(await page.locator('#buildRequiredList .build-required').count(),0);
 assert.equal(await committed(page),applied);
});

test('Build applies all eleven profiles at 60, 90 and 120 minutes on both synthetic catalogs',async t=>{
 for(const tracks of [alphaCatalog(),makeCatalog(10000)]){
  const page=await open(t,1050,800);
  await importTracks(page,tracks);
  const profiles=await page.locator('#buildProfile option').evaluateAll(options=>options.map(option=>option.value));
  assert.equal(profiles.length,11);
  for(const profile of profiles){
   for(const duration of [60,90,120]){
    await nav(page,'build');
    await page.locator('#buildProfile').selectOption(profile);
    await page.locator('[data-build-duration="'+duration+'"]').click();
    await page.locator('#buildGenerate').click();
    await page.locator('#application-editor').waitFor();
    assert.deepEqual(await page.evaluate(()=>[cfg.profile,cfg.duration,playlist.length,new Set(playlist.map(recordingKey)).size]),
     [profile,duration,Math.round(duration/3.6),Math.round(duration/3.6)]);
   }
  }
  await page.close();
 }
});

test('Mobile Build dialogs, draft AutoSave, portable reopen and older v1 restoration',async t=>{
 const page=await open(t,390,844);
 await importTracks(page,makeCatalog(10000));
 await nav(page,'build');
 await page.locator('#buildSetName').fill('Synthetic portable draft');
 await openDialog(page,'buildAdvanced');
 assert.equal(await page.locator('#buildAdvanced').evaluate(dialog=>dialog.getBoundingClientRect().width<=innerWidth),true);
 await page.locator('[data-build-field="energy"]').fill('8');
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('#buildAdvanced').isVisible(),false);
 await openDialog(page,'buildArtists');
 await page.locator('#buildPreferenceFile').setInputFiles({name:'synthetic-preferences.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({preferredArtists:['Fictional Producer 03'],influence:0,featurePreferredArtists:false,manualStyles:{}}))});
 await page.getByText('Preferences loaded into the draft.').waitFor();
 const exported=page.waitForEvent('download');
 await page.locator('#buildExportPrefs').click();
 const preferenceDownload=await exported;
 assert.equal(preferenceDownload.suggestedFilename(),'DJ_Artist_Preferences.json');
 assert.deepEqual(JSON.parse(await readFile(await preferenceDownload.path(),'utf8')),
  {preferredArtists:['Fictional Producer 03'],influence:0,featurePreferredArtists:false,manualStyles:{}});
 await done(page,'buildArtists');
 await openDialog(page,'buildTracks');
 await addTrack(page,'10000');
 await done(page,'buildTracks');
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.equal(await page.evaluate(()=>cfg.buildDraft.settings.influence),0);
 await page.evaluate(()=>flushAutoSave());
 const before=await exact(page);
 const directory=await mkdtemp(join(tmpdir(),'dj-build-synthetic-'));
 t.after(()=>rm(directory,{recursive:true,force:true}));
 await nav(page,'home');
 await page.locator('[data-home-task="homeBackupsDialog"]').click();
 const event=page.waitForEvent('download');
 await page.locator('#homeBackupsDialog [data-save-session]').click();
 const file=join(directory,'synthetic-build-session.html');
 await(await event).saveAs(file);
 const saved=await page.context().newPage();
 await saved.goto(pathToFileURL(file).href);
 await saved.waitForFunction(()=>document.body.dataset.sessionReady==='true');
 assert.equal(await exact(saved),before);
 await nav(saved,'build');
 assert.equal(await saved.locator('#buildSetName').inputValue(),'Synthetic portable draft');
 assert.equal(await saved.locator('#buildRequiredList .build-required').count(),1);
 await page.reload();
 await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');
 await page.locator('#homeOpenRecovery').click();
 await page.locator('#resumeLastSession').click();
 await page.waitForFunction(()=>library.length===10000&&!autoRecovering);
 assert.equal(await exact(page),before);
 const old=await page.evaluate(async()=>{
  const payload=payloadFromSession();
  delete payload.session.frame.cfg.buildDraft;
  delete payload.session.frame.cfg.setName;
  return sealSessionPayload(payload);
 });
 await page.locator('#oldHtmlFile').setInputFiles({name:'synthetic-older-session.html',mimeType:'text/html',
  buffer:Buffer.from('<script id="sessionData" type="application/json">'+JSON.stringify(old).replaceAll('<','\\u003c')+'</script>')});
 await page.waitForFunction(()=>!importBusy&&!cfg.buildDraft);
 assert.deepEqual(await page.evaluate(()=>playlist.map(track=>track.id)),old.session.frame.playlist);
});
