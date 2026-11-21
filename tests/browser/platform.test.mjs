import test,{after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium,firefox,webkit} from 'playwright';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {makeCatalog,alphaCatalog,searchCatalog,preferredArtistCatalog,narrowRotationCatalog,toXml} from '../helpers/synthetic.mjs';
let webkitOffline=null;
const engines=(process.env.DJ_TEST_ENGINES||'chromium').split(','),types={chromium,firefox,webkit},browsers=new Map();
after(async()=>{for(const b of browsers.values())await b.close();});
async function open(t,engine,width=1440,compat=true){
 if(!browsers.has(engine))browsers.set(engine,await types[engine].launch({headless:true,...(engine==='chromium'&&process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH?{executablePath:process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH}:{})}));
 if(engine==='webkit'&&webkitOffline===null){
  const dir=await mkdtemp(join(tmpdir(),'dj-webkit-file-probe-'));const file=join(dir,'smoke.html');await writeFile(file,'<!doctype html><title>Local file probe</title>');
  try{for(const offline of [true,false]){const probe=await browsers.get(engine).newContext({offline});await probe.route(/^https?:\/\//,r=>r.abort());try{const page=await probe.newPage();await page.goto(pathToFileURL(file).href);assert.equal(await page.title(),'Local file probe');webkitOffline=offline;t.diagnostic('WebKit minimal file:// probe passed; native offline emulation='+offline+'. All app HTTP(S) remains blocked and asserted absent.');break;}catch(error){t.diagnostic('WebKit minimal file:// probe with offline='+offline+' failed before app code: '+error.message.split('\n')[0]);if(!offline)throw error;}finally{await probe.close();}}}finally{await rm(dir,{recursive:true,force:true});}
 }
 const context=await browsers.get(engine).newContext({offline:engine==='webkit'?webkitOffline:true,acceptDownloads:true,viewport:{width,height:900}}),errors=[],requests=[];
 context.setDefaultTimeout(25000);await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});context.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>d.type()==='beforeunload'?d.accept():d.dismiss());});
 t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});
 const page=await context.newPage();await page.goto((await build()).href);if(compat)await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');return page;
}
async function importTracks(page,tracks){await page.locator('#newXmlFile').setInputFiles({name:'synthetic-platform.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(n=>library.length===n&&!importBusy,tracks.length);}
async function save(t,page){const temp=await mkdtemp(join(tmpdir(),'dj-platform-synthetic-'));t.after(()=>rm(temp,{recursive:true,force:true}));if(await page.locator('#projectSave').isVisible()){await page.locator('.application-nav [data-application-screen="home"]').click();await page.locator('[data-home-task="homeBackupsDialog"]').click();}const event=page.waitForEvent('download');const button=await page.locator('#saveUpdatedHtml').isVisible()?page.locator('#saveUpdatedHtml'):page.locator('#homeBackupsDialog [data-save-session]');await button.click();const file=join(temp,'synthetic-platform-session.html');await(await event).saveAs(file);return pathToFileURL(file).href;}
for(const engine of engines){
 if(!types[engine])throw Error('Unknown requested browser '+engine);
 for(const count of [3206,10000])test('platform '+engine+': an automatic-set Swap changes exactly one slot with '+count+' tracks',async t=>{
  const page=await open(t,engine,1050,false);await importTracks(page,makeCatalog(count));
  await page.locator('#homeContinue').click();
  const original=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
  const order=await page.evaluate(()=>playlist.map(track=>track.id));
  await page.locator('[data-studio-select="'+order[0]+'"]').click();
  await page.locator('#editorSwap').click();
  const choice=page.locator('#swapResults [data-use-track]:not([disabled])').first();
  const candidate=await choice.getAttribute('data-use-track');
  await choice.click();
  const expected=[...order];expected[0]=candidate;
  assert.deepEqual(await page.evaluate(()=>playlist.map(track=>track.id)),expected);
  assert.equal(await page.evaluate(()=>pinSnapshot()[0].slot),0);
  await page.locator('#editorMore').click();
  await page.locator('[data-editor-command="undoSwap"]').click();
  assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),original);
 });
 test('platform '+engine+': exclusion controls are keyboard accessible and a refresh consumes the temporary rule',async t=>{
  const page=await open(t,engine,390,false);
  await importTracks(page,alphaCatalog());
  await page.locator('#homeContinue').click();
  const selected=page.locator('[data-studio-select]').nth(5);
  const id=await selected.getAttribute('data-studio-select');
  const family=await page.evaluate(id=>recordingKey(library.find(track=>track.id===id)),id);
  await selected.click();
  await page.locator('#editorTrackMore').click();
  await page.locator('#editorExclusionActions summary').focus();
  await page.keyboard.press('Enter');
  await page.locator('#editorExclusionActions [data-exclusion-mode="once"]').focus();
  await page.keyboard.press('Enter');
  assert.match(await page.locator('#editorTrackNotice').textContent(),/next successful automatic rebuild/);
  await page.keyboard.press('Escape');
  await page.locator('#editorSwap').click();
  await page.locator('#closeSwap').focus();
  await page.keyboard.press('Shift+Tab');
  assert.ok(await page.locator('#swapBackdrop [data-save-session]').evaluate(node=>document.activeElement===node));
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('#closeSwap').evaluate(node=>document.activeElement===node));
  await page.keyboard.press('Escape');
  await page.locator('#refreshOrder').click();
  await page.waitForFunction(()=>!refreshBusy);
  assert.ok(await page.evaluate(family=>playlist.every(track=>recordingKey(track)!==family)&&!recommendationSkips.next.size,family));
 });
 test('platform '+engine+': consecutive refreshes remain portable and retain the latest exact restore',async t=>{
  const page=await open(t,engine,1050,false);
  await importTracks(page,makeCatalog(180));
  await page.locator('#homeContinue').click();
  const frames=[];
  for(let i=0;i<16;i++){
   frames.push(await page.evaluate(()=>JSON.stringify(selectionFrame())));
   await page.locator('#refreshOrder').click();
   await page.waitForFunction(()=>!refreshBusy);
   assert.match(await page.locator('#refreshResultOrder').textContent(),/^Refreshed:/);
  }
  assert.match(await page.locator('#refreshResultOrder').textContent(),/oldest refresh restore expired/);
  assert.equal(await page.evaluate(()=>{let count=0,next=lastFullRefresh;while(next){count++;next=next.history.lastFullRefresh;}return count;}),8);
  const before=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
  const target=await save(t,page),saved=await page.context().newPage();
  await saved.goto(target);
  await saved.waitForFunction(()=>document.body.dataset.sessionReady==='true');
  assert.equal(await saved.evaluate(()=>JSON.stringify(payloadFromSession())),before);
  await saved.locator('#homeContinue').click();
  await saved.locator('#editorMore').click();
  await saved.locator('[data-editor-command="restoreFullSet"]').click();
  assert.equal(await saved.evaluate(()=>JSON.stringify(selectionFrame())),frames.at(-1));
 });
 for(const count of [3206,10000])test(`platform ${engine}: Generate, Re-roll and Refresh share recording rotation with ${count} tracks`,async t=>{
  const page=await open(t,engine,1050,false);
  const tracks=makeCatalog(count).map((track,index)=>({...track,bpm:122+index%9,key:'8A'}));
  await importTracks(page,tracks);
  const nav=screen=>page.locator(`.application-nav [data-application-screen="${screen}"]`).click();
  const familyKeys=()=>page.evaluate(()=>playlist.map(recordingKey));
  const seen=new Set(await familyKeys());
  async function assertFresh(){
   const families=await familyKeys();
   assert.equal(families.length,25);
   assert.equal(new Set(families).size,25);
   assert.ok(families.every(family=>!seen.has(family)));
   families.forEach(family=>seen.add(family));
   assert.ok(await page.evaluate(()=>playlist.slice(1).every((track,index)=>match(track.key,playlist[index].key)&&Math.abs(track.bpm-playlist[index].bpm)<=3)));
  }
  for(let i=0;i<2;i++){
   await nav('home');
   await page.locator('#appStartNewSet').click();
   await page.locator('#buildGenerate').click();
   await page.locator('#application-editor').waitFor();
   await assertFresh();
  }
  const before=await familyKeys();
  await page.locator('#editorMore').click();
  await page.locator('[data-editor-command="reroll"]').click();
  await assertFresh();
  const rolled=await familyKeys();
  await page.locator('#undoOrder').click();
  assert.deepEqual(await familyKeys(),before);
  await page.locator('#editorMore').click();
  await page.locator('[data-editor-command="reroll"]').click();
  assert.deepEqual(await familyKeys(),rolled);
  await page.locator('#refreshOrder').click();
  await page.waitForFunction(()=>!refreshBusy);
  await assertFresh();
  await nav('home');
  await page.locator('#appStartNewSet').click();
  await page.locator('[data-build-open="buildAdvanced"]').click();
  await page.locator('#buildResetRotation').check();
  await page.locator('#buildAdvanced [data-build-close]').click();
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
  assert.ok(await page.evaluate(()=>cfg.refreshHistory.length===0&&cfg.refreshAvoid.length===0));
 });
 for(const count of [3206,10000])test(`platform ${engine}: ranked track searches and Must-Play availability with ${count} tracks`,async t=>{
  const page=await open(t,engine,count===3206?1050:390,false);
  const nav=screen=>page.locator(`.application-nav [data-application-screen="${screen}"]`).click();
  await importTracks(page,searchCatalog(count));
  await page.locator('#appStartNewSet').click();
  await page.locator('[data-build-open="buildTracks"]').click();
  const buildSearch=page.locator('#buildTrackSearch'),buildRows=page.locator('#buildTrackResults strong');
  const expected=['Q.R.V.Z','Synthetic Q-R-V-Z (Closing Edit)'];
  for(const query of ['Q.R.V.Z','qrvz','Q R V Z']){
   await buildSearch.fill(query);
   assert.deepEqual(await buildRows.allTextContents(),expected);
   assert.match(await page.locator('#buildTrackStatus').textContent(),/2 matches · 2 available/);
  }
  await buildSearch.fill('Quartz Lantern');
  assert.match(await page.locator('#buildTrackStatus').textContent(),/1 match · none available to select for Must-Play/);
  assert.match(await page.locator('#buildTrackResults button:disabled').textContent(),/BPM is required/);
  await buildSearch.fill('No Fictional Match 094BC');
  assert.match(await page.locator('#buildTrackStatus').textContent(),/^No matching tracks/);
  assert.equal(await buildRows.count(),0);
  await buildSearch.fill('qrvz');
  await page.locator(`[data-build-add-track="${count}"]`).click();
  await page.locator('#buildTracks [data-build-close]').click();
  await page.locator('#buildGenerate').click();
  await page.waitForFunction(id=>applicationView.screen==='editor'&&playlist.some(track=>track.id===id),String(count));
  const before=await page.evaluate(()=>JSON.stringify(payloadFromSession()));

  await nav('home');
  await page.locator('#appBrowseMusic').click();
  const search=page.locator('#findTrack'),titles=page.locator('#catalogue tr td:first-child strong');
  await search.fill('q/r/v/z');
  assert.deepEqual(await titles.allTextContents(),expected);
  await search.fill("Night's Tide After-Hours");
  assert.deepEqual(await titles.allTextContents(),['Synthetic Night’s Tide — After-Hours']);
  await search.fill('SYN-849X');
  assert.equal(await page.locator('#catalogue [data-discovery-id="SYN-849X"]').count(),1);
  await page.locator('#editorLibraryDialog [data-editor-close]').click();

  await nav('editor');
  await page.locator('#editorAdd').click();
  await search.fill('Q-R-V-Z');
  assert.deepEqual(await titles.allTextContents(),expected);
  assert.ok(await page.locator(`[data-add-track="${count}"]`).isDisabled());
  await page.locator('#editorLibraryDialog [data-editor-close]').click();
  const replaceable=await page.evaluate(()=>playlist.find(track=>!selectedLock(track.id)).id);
  await page.locator(`[data-studio-select="${replaceable}"]`).click();
  await page.locator('#editorSwap').click();
  await page.locator('[data-swap-tab="manual"]').click();
  await search.fill('QRVZ');
  assert.deepEqual(await titles.allTextContents(),expected);
  assert.ok(await page.locator(`[data-discover-track="${count}"]`).isDisabled());
  await page.locator('#closeSwap').click();
  assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),before);

  if(count===3206){
   await nav('home');
   await page.locator('#appCompatibility').click();
   await page.locator('.studio-nav a[href="#studioDirection"]').click();
   await page.locator('#mustPlayOptions').evaluate(details=>details.open=true);
   await page.locator('#mustPlaySearch').fill('QRVZ');
   assert.deepEqual(await page.locator('#mustPlayResults [data-must-play-add]').evaluateAll(buttons=>buttons.map(button=>button.dataset.mustPlayAdd)),['3206','3205']);
   assert.match(await page.locator('#mustPlayMessage').textContent(),/2 matches · 1 available/);
   await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
   await page.evaluate(id=>openSwapPicker(playlist.findIndex(track=>track.id===id)),replaceable);
   await page.locator('[data-swap-tab="manual"]').click();
   await page.locator('#swapSearch').fill('Q R V Z');
   assert.deepEqual(await page.locator('#swapResults .track-name').allTextContents(),expected);
   await page.locator('#closeSwap').click();
  }
 });
 for(const count of [3206,10000])test(`platform ${engine}: Build and Apply include eligible preferred artists from ${count} tracks`,async t=>{
  const page=await open(t,engine,1050,false);
  await importTracks(page,preferredArtistCatalog(count));
  await page.locator('#appStartNewSet').click();
  assert.equal(await page.locator('#buildStyle').inputValue(),'auto');
  await page.locator('#buildStyle').selectOption('blend');
  const openArtists=()=>page.locator('[data-build-open="buildArtists"]').click();
  const closeArtists=()=>page.locator('#buildArtists [data-build-close]').click();
  const search=page.locator('#buildArtistSearch'),influence=page.locator('#buildInfluence');
  await openArtists();
  for(const artist of ['Fictional Aster','Fictional Beacon','Fictional Cinder']){
   await search.fill(artist);
   await page.locator(`[data-build-artist="${artist.toLowerCase()}"]`).click();
  }
  await influence.fill('77');
  assert.equal(await page.locator('#buildInfluenceValue').textContent(),'77%');
  await closeArtists();
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
  const direct=()=>page.evaluate(()=>playlist.filter(t=>preferredDirectIds.has(t.id)).map(t=>t.id).sort());
  assert.deepEqual(await direct(),['1','2','3']);
  assert.equal(await page.locator('#studioTracks tr').count(),25);
  await page.locator('#studioConfigure').click();
  await openArtists();
  await influence.fill('100');
  await closeArtists();
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
  assert.deepEqual(await direct(),['1','2','3']);
  await page.locator('#studioConfigure').click();
  await openArtists();
  await page.locator('#buildArtists [data-build-field="featureArtists"]').uncheck();
  await closeArtists();
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
  assert.deepEqual(await direct(),[]);
 });
 for(const count of [3206,10000])test(`platform ${engine}: narrow 70-track pool trades repetition for a mixable set in a ${count}-track library`,async t=>{
  const page=await open(t,engine,1050,false);
  const tracks=narrowRotationCatalog(count);
  tracks[0].artist='Fictional Aster / Fictional Écho (UK)';
  tracks[1].artist='Fictional Beacon';
  tracks[2].artist='Fictional Cinder';
  await importTracks(page,tracks);
  const nav=screen=>page.locator(`.application-nav [data-application-screen="${screen}"]`).click();
  const build=()=>page.locator('#appStartNewSet').click();
  const generate=async()=>{
   await page.locator('#buildGenerate').click();
   await page.locator('#application-editor').waitFor();
  };
  const setData=()=>page.evaluate(()=>({
   ids:playlist.map(track=>track.id),families:playlist.map(recordingKey),eligible:filterPool().length,
   largestBpmJump:Math.max(...playlist.slice(1).map((track,index)=>Math.abs(track.bpm-playlist[index].bpm))),
   largestEnergyShift:Math.max(...playlist.slice(1).map((track,index)=>Math.abs(energyGuess(track)-energyGuess(playlist[index])))),
   compatibleKeys:playlist.slice(1).filter((track,index)=>match(track.key,playlist[index].key)).length,
   nextRotation:cfg.refreshAvoid
  }));
  const assertMix=async(maxJump=2)=>{
   const data=await setData();
   assert.equal(data.eligible,70);
   assert.equal(data.ids.length,25);
   assert.equal(new Set(data.families).size,25);
   assert.ok(data.largestBpmJump<=maxJump,`Largest jump: ${data.largestBpmJump} BPM`);
   assert.ok(data.largestEnergyShift<=.2);
   assert.equal(data.compatibleKeys,24);
   return data;
  };
  const initial=await assertMix();
  await build();
  await generate();
  const next=await assertMix();
  const overlap=next.families.filter(family=>initial.families.includes(family)).length;
  assert.ok(overlap>=20&&overlap<25);
  assert.match(await page.locator('#notify').textContent(),/recent recordings reused.*musical fit/);
  t.diagnostic(`Initial max jump ${initial.largestBpmJump} BPM; regenerated max ${next.largestBpmJump} BPM with ${overlap}/25 prior recordings and ${next.compatibleKeys}/24 adjacent key matches.`);

  await page.locator('#studioConfigure').click();
  await page.locator('[data-build-open="buildArtists"]').click();
  for(const artist of ['Aster','Beacon','Cinder']){
   await page.locator('#buildArtistSearch').fill(artist);
   await page.locator(`[data-build-artist="fictional ${artist.toLowerCase()}"]`).click();
  }
  await page.locator('#buildInfluence').fill('77');
  await page.locator('#buildArtists [data-build-close]').click();
  await page.locator('[data-build-open="buildTracks"]').click();
  for(const id of ['27','28']){
   await page.locator('#buildTrackSearch').fill(id);
   await page.locator(`[data-build-add-track="${id}"]`).click();
  }
  await page.locator('#buildTracks [data-build-close]').click();
  await page.locator('[data-build-track="27"][data-placement-field="placement"]').selectOption('opening');
  await page.locator('[data-build-track="27"][data-placement-field="locked"]').check();
  await generate();
  const verifyProtected=async()=>{
   const data=await assertMix(4);
   assert.equal(data.ids[0],'27');
   for(const id of ['1','2','3','28'])assert.ok(data.ids.includes(id),`Missing track ${id}`);
   return data;
  };
  const before=await verifyProtected();
  await page.locator('#editorMore').click();
  await page.locator('[data-editor-command="reroll"]').click();
  const rerolled=await verifyProtected();
  assert.deepEqual(rerolled.nextRotation,before.ids);
  await page.locator('#undoOrder').click();
  assert.deepEqual(await setData(),before);
  await page.locator('#refreshOrder').click();
  await page.waitForFunction(()=>!refreshBusy);
  const refreshed=await verifyProtected();
  assert.deepEqual(refreshed.nextRotation,before.ids);
  assert.match(await page.locator('#refreshResultOrder').textContent(),/recent recordings reused.*2 protected/);
  await nav('insights');
  assert.equal(await page.locator('[data-warning-kind="tempo"]').count()>0,refreshed.largestBpmJump>2.6);
  assert.equal(await page.locator('[data-warning-kind="key"]').count(),0);
  assert.match(await page.locator('#studioArtistInsight').textContent(),/3 selected tracks credit a preferred artist/);
  const saved=await page.context().newPage();
  const beforeSave=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
  await saved.goto(await save(t,page));
  await saved.waitForFunction(()=>document.body.dataset.sessionReady==='true');
  assert.equal(await saved.evaluate(()=>JSON.stringify(payloadFromSession())),beforeSave);
 });
 test('platform '+engine+': real 3206-track batch, refresh/restore, dialog save, portable reopen and native recovery policy',async t=>{
  const page=await open(t,engine);await importTracks(page,alphaCatalog());await page.locator('.studio-nav a[href="#studioDirection"]').click();await page.locator('#mustPlayOptions').evaluate(e=>e.open=true);
  for(const [id,placement] of [[80,'opening'],[90,'closing']]){await page.locator('#mustPlaySearch').fill('Track '+String(id).padStart(5,'0'));await page.locator(`[data-must-play-add="${id}"]`).click();await page.locator(`select[data-must-play-id="${id}"]`).selectOption(placement);await page.locator(`input[type=checkbox][data-must-play-id="${id}"]`).check();}
  assert.equal(await page.evaluate(()=>cfg.mustPlay.length),0);await page.locator('#mustPlayApply').click();assert.equal(await page.evaluate(()=>playlist[0].id),'80');assert.equal(await page.evaluate(()=>playlist.at(-1).id),'90');await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
  const before=await page.evaluate(()=>JSON.stringify(payloadFromSession()));await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);await page.locator('#restoreFullSet').click();assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),before);
  await page.evaluate(()=>openSwapPicker(3));const event=page.waitForEvent('download');await page.locator('#swapBackdrop [data-save-session]').click();const dir=await mkdtemp(join(tmpdir(),'dj-platform-dialog-'));t.after(()=>rm(dir,{recursive:true,force:true}));const file=join(dir,'synthetic-dialog.html');await(await event).saveAs(file);const saved=await page.context().newPage();await saved.goto(pathToFileURL(file).href);await saved.waitForFunction(()=>document.body.dataset.sessionReady==='true');assert.equal(await saved.evaluate(()=>JSON.stringify(payloadFromSession())),before);assert.ok(await saved.locator('#swapBackdrop').isHidden());await page.locator('#closeSwap').click();
  const written=await page.evaluate(()=>flushAutoSave());if(written){await page.waitForFunction(()=>!autoDirty&&!autoSaving&&!!autoLastSaved);await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>library.length===3206&&!autoRecovering&&!autoDirty&&!autoSaving);assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),before);t.diagnostic(engine+': native file:// IndexedDB exact recovery passed.');}
  else{assert.match(await page.locator('#autoSaveStatus').innerText(),/Save Failed/);assert.match(await page.locator('#autoSaveDetail').innerText(),/Download|backup/);t.diagnostic(engine+': native file:// storage unavailable; explicit warning and portable backup passed.');}
 });
 test('platform '+engine+': all 11 frozen orders and 33 profile/duration combinations remain unchanged',async t=>{
  const page=await open(t,engine);await importTracks(page,makeCatalog());const golden=JSON.parse(await readFile(new URL('../fixtures/synthetic/generation-golden.json',import.meta.url)));
  for(const [profile,ids] of Object.entries(golden)){await page.locator('#studioProfile').selectOption(profile);assert.deepEqual(await page.evaluate(()=>playlist.map(t=>t.id)),ids);}
  for(const profile of Object.keys(golden))for(const duration of [60,90,120]){await page.locator('#studioProfile').selectOption(profile);await page.locator(`#presets [data-dur="${duration}"]`).click();assert.ok(await page.evaluate(()=>new Set(playlist.map(recordingKey)).size===playlist.length&&playlist.length===Math.round(cfg.duration/cfg.interval)));}
 });
 test('platform '+engine+': 10000-track discovery, mobile keyboard editing and older sealed sessions remain offline',async t=>{
  const page=await open(t,engine,390,false);
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await importTracks(page,makeCatalog(10000));
  await page.locator('#homeImportDialog [data-editor-close]').click();
  await page.locator('#homeContinue').click();
  await page.locator('#editorAdd').click();
  await page.locator('#findTrack').fill('Track 09999');
  assert.equal(await page.locator('#editorLibraryDialog #catalogue tr').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await page.keyboard.press('Escape');
  await page.waitForFunction(()=>document.activeElement.id==='editorAdd');
  const id=await page.evaluate(()=>playlist[3].id);
  const track=page.locator(`[data-studio-select="${id}"]`);
  await track.click();
  await page.locator('#editorMove').click();
  await page.locator('#studioPosition').selectOption('5');
  await page.keyboard.press('Escape');
  await page.locator('#editorProtection').click();
  await page.locator('#studioLock').selectOption('keep');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(()=>playlist[5].id),id);
  assert.ok(await page.evaluate(id=>explicitSelectedLock(id)?.mode==='keep',id));
  await page.waitForFunction(()=>!document.getElementById('editorTrackDialog').open);
  await page.keyboard.press('Escape');
  await page.waitForFunction(id=>document.activeElement.dataset.studioSelect===id,id);
  await page.locator('.application-nav [data-application-screen="insights"]').click();
  assert.ok(await page.locator('#insightEnergySlot #chart').isVisible());
  await page.locator('#insightWarningFilter').selectOption('key');
  const review=page.locator('[data-warning-kind="key"] [data-insight-track]').first();
  const reviewId=await review.getAttribute('data-insight-track');
  await review.click();
  await page.waitForFunction(id=>applicationView.screen==='editor'&&studioSelectedId===id,reviewId);
  const target=await save(t,page),saved=await page.context().newPage();await saved.goto(target);await saved.waitForFunction(()=>document.body.dataset.sessionReady==='true');assert.deepEqual(await saved.evaluate(()=>playlist.map(t=>t.id)),await page.evaluate(()=>playlist.map(t=>t.id)));
  const old=await page.evaluate(async()=>{const p=payloadFromSession();function strip(v){if(v&&typeof v==='object'){delete v.mustPlay;delete v.mustPlayDraft;Object.values(v).forEach(strip);}}strip(p);return sealSessionPayload(p);});await page.evaluate(async p=>{await verifySessionIntegrity(p);sessionTransaction(()=>applyPortableSession(p,true));},old);assert.equal(await page.evaluate(()=>cfg.mustPlayDraft),null);
 });
 test('platform '+engine+': named sets or explicit storage fallback, editable project download and offline reopen',async t=>{
  const page=await open(t,engine,390,false);
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await importTracks(page,alphaCatalog());
  await page.locator('#homeImportDialog [data-editor-close]').click();
  const initial=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
  await page.locator('#projectSave').click();
  await page.locator('#projectName').fill('Synthetic platform set');
  await page.locator('#projectNameForm [type=submit]').click();
  await page.waitForFunction(()=>!!activeProject||document.querySelector('#projectNameDialog .project-dialog-status').textContent.length>0);
  const durable=await page.evaluate(()=>!!activeProject);
  if(durable){
   await page.locator('#projectNameDialog').waitFor({state:'hidden'});
   await page.reload();
   await page.getByRole('button',{name:'Open Synthetic platform set',exact:true}).click();
   await page.locator('#application-editor').waitFor();
   assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),initial);
   await page.locator('.application-nav [data-application-screen="home"]').click();
  }else{
   assert.ok(await page.locator('#projectNameDialog .project-dialog-status').isVisible());
   await page.locator('#projectNameDialog [data-editor-close]').click();
  }
  const exported=page.waitForEvent('download');
  await page.locator('#projectExport').click();
  const file=await(await exported).path();
  const text=await readFile(file,'utf8');
  assert.equal(JSON.parse(text).format,'dj-set-project');
  assert.equal(await page.evaluate(async text=>JSON.stringify((await decodeProjectFile(text)).payload),text),initial);
  if(durable){
   await page.locator('#projectFile').setInputFiles({name:'synthetic-platform.djset',mimeType:'application/json',buffer:Buffer.from(text)});
   await page.locator('#application-editor').waitFor();
   assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),initial);
   assert.equal(await page.evaluate(async()=> (await listProjects()).projects.length),2);
  }
 });

}
