import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {alphaCatalog,makeCatalog,toXml} from '../helpers/synthetic.mjs';
let browser,url,temp;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
before(async()=>{url=(await build()).href;temp=await mkdtemp(join(tmpdir(),'dj-stage4-synthetic-'));browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});});
after(async()=>{await browser?.close();await rm(temp,{recursive:true,force:true});});
async function open(t,{width=1440,context,target=url}={}){
 if(!context){context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width,height:900}});const errors=[],requests=[];context.setDefaultTimeout(15000);await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});context.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{if(p.listenerCount('dialog')>1)return;return d.type()==='beforeunload'?d.accept():d.dismiss();});});t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});}
 const page=await context.newPage();await page.goto(target);await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');return page;
}
async function importTracks(page,tracks=alphaCatalog()){await page.locator('#newXmlFile').setInputFiles({name:'synthetic-stage4.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(n=>library.length===n&&!importBusy,tracks.length);}
async function configure(page){await page.locator('.studio-nav a[href="#studioDirection"]').click();await page.locator('#mustPlayOptions').evaluate(e=>e.open=true);}
async function queue(page,id){await page.locator('#mustPlaySearch').fill('Track '+String(id).padStart(5,'0'));await page.locator(`[data-must-play-add="${id}"]`).click();}
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));
async function save(page,name,button='#saveUpdatedHtml'){const event=page.waitForEvent('download');await page.locator(button).click();const path=join(temp,name);await(await event).saveAs(path);return path;}
async function autoSaved(page){await page.evaluate(()=>flushAutoSave());await page.waitForFunction(()=>!autoDirty&&!autoSaving&&!!autoLastSaved);}

test('stage4: one 3206-track batch, flexible/fixed preferences, one real rebuild and one exact Undo',async t=>{
 const page=await open(t);await importTracks(page);const prior=await exact(page);const visible=await page.locator('#studioTracks tr').evaluateAll(rows=>{const box=document.getElementById('studioList').getBoundingClientRect();return rows.filter(r=>{const b=r.getBoundingClientRect();return b.top>=box.top+28&&b.bottom<=box.bottom;}).length;});assert.ok(visible>=6,'At least six full tracks fit at 1440 × 900');await configure(page);
 await page.evaluate(()=>{window.planningCalls=0;const original=planGeneratedSet;planGeneratedSet=function(){window.planningCalls++;return original();};});
 await queue(page,80);await queue(page,90);await queue(page,100);await page.locator('select[data-must-play-id="80"]').selectOption('opening');await page.locator('input[type=checkbox][data-must-play-id="80"]').check();await page.locator('select[data-must-play-id="90"]').selectOption('closing');await page.locator('input[type=checkbox][data-must-play-id="90"]').check();await page.locator('select[data-must-play-id="100"]').selectOption('peak');
 assert.equal(await page.evaluate(()=>window.planningCalls),0);assert.equal(await page.evaluate(()=>cfg.mustPlay.length),0);assert.match(await page.locator('#mustPlayDraftStatus').innerText(),/3 planned/);
 await page.locator('#mustPlayApply').click();assert.equal(await page.evaluate(()=>window.planningCalls),1);assert.equal(await page.evaluate(()=>playlist[0].id),'80');assert.equal(await page.evaluate(()=>playlist.at(-1).id),'90');assert.ok(await page.locator('#mustPlayApply').isDisabled());
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('#undoOrder').click();assert.equal(await exact(page),prior);
});
test('stage4: pending batch is recovered by AutoSave and portable HTML without applying, discard leaves set unchanged',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await queue(page,80);await queue(page,90);await page.locator('select[data-must-play-id="90"]').selectOption('closing');await page.locator('input[type=checkbox][data-must-play-id="90"]').check();await autoSaved(page);const prior=await exact(page);
 const file=await save(page,'synthetic-pending.html');const saved=await open(t,{context:page.context(),target:pathToFileURL(file).href});assert.equal(await exact(saved),prior);assert.equal(await saved.evaluate(()=>cfg.mustPlay.length),0);
 await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>library.length===3206&&!autoRecovering&&!autoDirty&&!autoSaving);assert.equal(await exact(page),prior);await configure(page);const ids=await page.evaluate(()=>playlist.map(t=>t.id));await page.locator('#mustPlayDiscard').click();assert.deepEqual(await page.evaluate(()=>playlist.map(t=>t.id)),ids);assert.equal(await page.evaluate(()=>cfg.mustPlayDraft),null);
});
test('stage4: a conflicting batch stays editable and cannot overwrite active locks, preferences or histories',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await queue(page,80);await queue(page,90);
 for(const id of [80,90]){await page.locator(`select[data-must-play-id="${id}"]`).selectOption('closing');await page.locator(`input[type=checkbox][data-must-play-id="${id}"]`).check();}
 const prior=await exact(page);await page.locator('#mustPlayApply').click();assert.equal(await exact(page),prior);assert.match(await page.locator('#mustPlayDraftStatus').innerText(),/refused|Conflicting/);assert.equal(await page.locator('.must-play-entry').count(),2);
 await page.locator('input[type=checkbox][data-must-play-id="80"]').uncheck();await page.locator('#mustPlayApply').click();assert.equal(await page.evaluate(()=>cfg.mustPlay.length),2);assert.equal(await page.evaluate(()=>playlist.at(-1).id),'90');
});
test('stage4: Save session works inside Add and Swap, snapshots reopen exact committed data with closed dialogs',async t=>{
 const page=await open(t);await importTracks(page);const committed=await exact(page);
 await page.evaluate(()=>openSwapPicker(3));await page.locator('#closeSwap').focus();await page.keyboard.press('Shift+Tab');assert.ok(await page.locator('#swapBackdrop').evaluate(e=>e.contains(document.activeElement)));
 const swapped=await save(page,'synthetic-open-swap.html','#swapBackdrop [data-save-session]');assert.ok(await page.locator('#swapBackdrop').isVisible());const reopened=await open(t,{context:page.context(),target:pathToFileURL(swapped).href});assert.equal(await exact(reopened),committed);assert.ok(await reopened.locator('#swapBackdrop').isHidden());assert.equal(await reopened.evaluate(()=>document.body.style.overflow),'');
 await page.locator('#closeSwap').click();await page.evaluate(()=>openAddPicker(library.find(t=>!addEligibility(t)).id));const added=await save(page,'synthetic-open-add.html','#addBackdrop [data-save-session]');const restored=await open(t,{context:page.context(),target:pathToFileURL(added).href});assert.equal(await exact(restored),committed);assert.ok(await restored.locator('#addBackdrop').isHidden());assert.ok(await page.locator('#addBackdrop').isVisible());
});
test('stage4: excessive history fails visibly, explicit current-set backup preserves exact set without mutating full histories',async t=>{
 const page=await open(t);await importTracks(page);await page.evaluate(()=>{let deep={};for(let i=0;i<40;i++)deep={nested:deep};lastFullRefresh=deep;requestAutoSave();});const current=await page.evaluate(()=>JSON.stringify(selectionFrame())),history=await page.evaluate(()=>JSON.stringify(lastFullRefresh));
 await page.locator('#saveUpdatedHtml').click();assert.match(await page.locator('#libraryImportMessage').innerText(),/complex|Current-set backup/);await page.waitForFunction(()=>autoStatusCurrent.state==='failed');
 await page.locator('#saveCurrentSetHtml').evaluate(e=>e.closest('details').open=true);const file=await save(page,'synthetic-current-only.html','#saveCurrentSetHtml');const restored=await open(t,{context:page.context(),target:pathToFileURL(file).href});assert.equal(await restored.evaluate(()=>JSON.stringify(selectionFrame())),current);assert.equal(await restored.evaluate(()=>manualUndo.length+swapUndo.length),0);assert.equal(await restored.evaluate(()=>lastFullRefresh),null);assert.equal(await page.evaluate(()=>JSON.stringify(lastFullRefresh)),history);assert.match(await page.locator('#portableBackupStatus').innerText(),/undo history omitted/);
 assert.ok((await readFile(file,'utf8')).includes('application/json'));
});
test('stage4: explicit XML update/new modes, import Undo, identity verification and consolidated recovery remain safe',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await queue(page,80);await page.locator('#mustPlayApply').click();const prior=await exact(page),scope=await page.evaluate(()=>collectionScope());
 assert.equal(await page.locator('#libraryImportSection #sessionRecoverySection').count(),1);await page.locator('#xmlImportMode').selectOption('update');await importTracks(page,[...alphaCatalog(),{...makeCatalog(1)[0],id:'4000',title:'Synthetic Added Record'}]);assert.equal(await page.evaluate(()=>collectionScope()),scope);assert.ok(await page.evaluate(()=>cfg.mustPlay.some(t=>t.id==='80')));
 await page.locator('#undoXmlImport').click();await page.waitForFunction(()=>!importBusy);const reverted=JSON.parse(await exact(page)),expected=JSON.parse(prior);expected.importUndo=null;assert.deepEqual(reverted,expected);
 const before=await exact(page);await page.locator('#newXmlFile').setInputFiles({name:'synthetic-unrelated.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(2).map(t=>({...t,id:'other-'+t.id}))))});await page.waitForFunction(()=>!importBusy);assert.equal(await exact(page),before);assert.match(await page.locator('#libraryImportMessage').innerText(),/No corroborated/);
 await page.locator('#xmlImportMode').selectOption('new');await importTracks(page,makeCatalog(36));assert.notEqual(await page.evaluate(()=>collectionScope()),scope);assert.equal(await page.evaluate(()=>cfg.mustPlay.length),0);
});
test('stage4: duplicate legacy editors retired after parity, Studio pointer/keyboard editing preserves context on laptop/mobile',async t=>{
 for(const width of [1440,1050,390]){const page=await open(t,{width});await importTracks(page);assert.equal(await page.locator('#legacyEditor [data-swap-slot],#legacyEditor [data-lock-track],#legacyEditor [data-move-index],#legacyEditor [data-energy-track]').count(),0);assert.equal(await page.locator('.studio-nav a[href="#legacyEditor"]').count(),0);
  const original=await exact(page),id=await page.evaluate(()=>playlist[3].id);await page.locator(`[data-studio-select="${id}"]`).click();await page.locator('#studioPosition').selectOption('5');
  const moved=await exact(page);await page.locator('#studioLock').selectOption('keep');
  const kept=await exact(page);await page.locator('#studioRating').selectOption('8');assert.equal(await page.evaluate(()=>studioSelectedId),id);
  await page.locator('#undoOrder').click();assert.equal(await exact(page),kept);
  await page.locator('#undoOrder').click();assert.equal(await exact(page),moved);
  await page.locator('#undoOrder').click();assert.equal(await exact(page),original);
  await page.keyboard.press('Escape');if(width<1201)assert.ok(!(await page.evaluate(()=>document.body.classList.contains('studio-editor-open'))));assert.ok(await page.locator(`[data-studio-select="${id}"]`).evaluate(e=>e===document.activeElement));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 }
});
test('stage4: Insights filters are read-only and transition actions reveal actual tracks and Must-Play protection',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await queue(page,80);await page.locator('#mustPlayApply').click();const prior=await exact(page);
 await page.locator('#insightWarningFilter').selectOption('energy');assert.equal(await page.locator('#studioWarnings [data-warning-kind="tempo"]:visible').count(),0);assert.equal(await exact(page),prior);await page.locator('#insightWarningFilter').selectOption('all');
 await page.locator('[data-insight-track="80"]').first().click();assert.equal(await page.evaluate(()=>studioSelectedId),'80');assert.ok(await page.locator('#studioRequiredEdit').isVisible());await page.locator('#studioRequiredEdit').click();assert.ok(await page.locator('#mustPlaySearch').evaluate(e=>e===document.activeElement));assert.equal(await exact(page),prior);
});
test('stage4: portable feedback distinguishes browser AutoSave from a stale downloaded backup',async t=>{
 const page=await open(t);await importTracks(page);await save(page,'synthetic-portable-status.html');assert.match(await page.locator('#portableBackupStatus').innerText(),/matches/);await page.locator('#studioProfile').selectOption('build');await autoSaved(page);assert.match(await page.locator('#autoSaveStatus').innerText(),/All Changes Saved/);assert.match(await page.locator('#portableBackupStatus').innerText(),/Newer changes/);
});

