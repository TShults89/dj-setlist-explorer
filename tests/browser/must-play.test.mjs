import test,{before,after} from 'node:test';
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {build} from '../../scripts/build-offline.mjs';
import {alphaCatalog,makeCatalog,replacementCatalog,toXml} from '../helpers/synthetic.mjs';
let browser,url,temp;
const executablePath=process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
before(async()=>{url=(await build()).href;temp=await mkdtemp(join(tmpdir(),'dj-must-play-synthetic-'));browser=await chromium.launch({headless:true,...(executablePath?{executablePath}:{})});});
after(async()=>{await browser?.close();await rm(temp,{recursive:true,force:true});});
async function open(t,{width=1440,context,target=url}={}){
 if(!context){context=await browser.newContext({offline:true,acceptDownloads:true,viewport:{width,height:900}});const errors=[],requests=[];context.setDefaultTimeout(12000);await context.route(/^https?:\/\//,r=>{requests.push(r.request().url());return r.abort();});context.on('page',p=>{p.on('pageerror',e=>errors.push(e.message));p.on('dialog',d=>{if(p.listenerCount('dialog')>1)return;return d.type()==='beforeunload'?d.accept():d.dismiss();});});t.after(async()=>{await context.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);});}
 const page=await context.newPage();await page.goto(target);await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');return page;
}
async function importTracks(page,tracks=alphaCatalog()){await page.locator('#newXmlFile').setInputFiles({name:'synthetic-must-play.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(n=>library.length===n&&!importBusy,tracks.length);}
async function configure(page){await page.locator('.studio-nav a[href="#studioDirection"]').click();await page.locator('#mustPlayOptions').evaluate(e=>e.open=true);}
async function add(page,id){await page.locator('#mustPlaySearch').fill('');await page.locator('#mustPlaySearch').fill('Track '+String(id).padStart(5,'0'));await page.locator(`[data-must-play-add="${id}"]`).click();await page.locator('#mustPlayApply').click();await page.waitForFunction(id=>cfg.mustPlay.some(v=>v.id===String(id)),id);}
async function place(page,id,placement,locked=false){await page.locator(`select[data-must-play-id="${id}"]`).selectOption(placement);if(locked)await page.locator(`input[type="checkbox"][data-must-play-id="${id}"]`).check();await page.locator('#mustPlayApply').click();}
async function saveAuto(page){await page.evaluate(()=>flushAutoSave());await page.waitForFunction(()=>!autoDirty&&!autoSaving&&!!autoLastSaved);}
const exact=page=>page.evaluate(()=>JSON.stringify(payloadFromSession()));

test('must-play: real 3206-track Studio search, fixed endpoints, flexible peak and independent protection stay functional',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);
 await add(page,80);await place(page,80,'opening',true);await add(page,90);await place(page,90,'closing',true);await add(page,100);await place(page,100,'peak');
 assert.equal(await page.evaluate(()=>playlist[0].id),'80');assert.equal(await page.evaluate(()=>playlist.at(-1).id),'90');assert.equal(await page.locator('#mustPlayCount').innerText(),'3');assert.equal(await page.locator('.must-play-entry').count(),3);
 assert.ok(await page.evaluate(()=>playlist.some(t=>t.id==='100')));assert.ok(await page.locator('[data-studio-id="100"] .must-play-badge').isVisible());
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('[data-studio-select="100"]').click();assert.equal(await page.locator('#studioLock').inputValue(),'none');assert.ok(await page.locator('#studioSwap').isDisabled());assert.match(await page.locator('#studioProtectionHelp').innerText(),/Must-Play/);
 await page.locator('#studioLock').selectOption('keep');await page.locator('#studioLock').selectOption('none');assert.ok(await page.evaluate(()=>cfg.mustPlay.some(v=>v.id==='100')));assert.ok(await page.locator('#studioSwap').isDisabled());
});
test('must-play: consecutive refreshes, re-roll, Undo and previous-set restore preserve every anchor and exact histories',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await add(page,80);await place(page,80,'opening',true);await add(page,90);await place(page,90,'closing',true);await add(page,100);
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('[data-studio-select="100"]').click();await page.locator('#studioRating').selectOption('8');await page.keyboard.press('Escape');const before=await exact(page);
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);await page.locator('#restoreFullSet').click();assert.equal(await exact(page),before);
 for(let i=0;i<3;i++){await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);assert.equal(await page.evaluate(()=>playlist[0].id),'80');assert.equal(await page.evaluate(()=>playlist.at(-1).id),'90');assert.ok(await page.evaluate(()=>playlist.some(t=>t.id==='100')));}
 await configure(page);await page.locator('#reroll').click();assert.equal(await page.evaluate(()=>playlist.at(-1).id),'90');assert.ok(await page.evaluate(()=>playlist.some(t=>t.id==='100')));
 const previous=await exact(page);await page.locator('[data-must-play-remove="100"]').click();await page.locator('#mustPlayApply').click();await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('#undoOrder').click();assert.equal(await exact(page),previous);
});
test('must-play: duplicate family options stay searchable, distinct remixes selectable, failed fixed slots roll back exactly',async t=>{
 const page=await open(t);await importTracks(page,replacementCatalog());await configure(page);
 await page.locator('#mustPlaySearch').fill('ID'); // no invented replacement data; search the real imported records
 await page.locator('#mustPlaySearch').fill('Candidate Beam');await page.locator('[data-must-play-add="7"]').click();await page.locator('#mustPlayApply').click();
 await page.locator('#mustPlaySearch').fill('Candidate Beam');assert.ok(await page.locator('[data-must-play-add="8"]').isDisabled());
 await page.locator('#mustPlaySearch').fill('Violet Remix');await page.locator('[data-must-play-add="25"]').click();await page.locator('#mustPlayApply').click();assert.equal(await page.evaluate(()=>cfg.mustPlay.length),2);
 await place(page,7,'closing',true);await place(page,25,'closing');await page.locator('input[type="checkbox"][data-must-play-id="25"]').click();const before=await exact(page);await page.locator('#mustPlayApply').click();assert.equal(await exact(page),before);assert.ok(await page.locator('input[type="checkbox"][data-must-play-id="25"]').isChecked());assert.match(await page.locator('#libraryImportMessage').innerText(),/Conflicting|cancelled/);
});
test('must-play: portable HTML, reload AutoSave recovery and exact old saved-session restoration retain requirements',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await add(page,80);await place(page,80,'opening',true);await add(page,90);await place(page,90,'closing',true);
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);await saveAuto(page);const before=await exact(page);
 const event=page.waitForEvent('download');await page.locator('#saveUpdatedHtml').click();const file=join(temp,'synthetic-must-play-session.html');await(await event).saveAs(file);
 const saved=await open(t,{context:page.context(),target:pathToFileURL(file).href});assert.equal(await exact(saved),before);assert.equal(await saved.evaluate(()=>cfg.mustPlay.length),2);
 await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');assert.equal(await page.evaluate(()=>library.length),0);await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving&&library.length===3206);assert.equal(await exact(page),before);
 // Version 1 before Must-Play remains accepted, without touching its integrity-protected bytes.
 const old=await page.evaluate(async()=>{const p=payloadFromSession();function strip(v){if(v&&typeof v==='object'){delete v.mustPlay;Object.values(v).forEach(strip);}}strip(p);return sealSessionPayload(p);});
 await page.evaluate(async old=>{await verifySessionIntegrity(old);sessionTransaction(()=>applyPortableSession(old,true));},old);assert.equal(await page.evaluate(()=>cfg.mustPlay.length),0);
});
test('must-play: 10000-track bounded search and numeric fixed placement work on a laptop, impossible updates remain atomic',async t=>{
 const page=await open(t,{width:1050});await importTracks(page,makeCatalog(10000));await configure(page);await page.locator('#mustPlaySearch').fill('Synthetic');assert.equal(await page.locator('.must-play-result').count(),20);assert.match(await page.locator('#mustPlayMessage').innerText(),/10,000 matches/);
 await add(page,9999);await place(page,9999,'middle',true);const input=page.locator('input[type="number"][data-must-play-id="9999"]');await input.fill('6');await input.press('Tab');await page.locator('#mustPlayApply').click();assert.equal(await page.evaluate(()=>playlist[5].id),'9999');
 await input.fill('99');await input.press('Tab');const before=await exact(page);await page.locator('#mustPlayApply').click();assert.equal(await exact(page),before);assert.equal(await input.inputValue(),'99');await page.locator('#mustPlayDiscard').click();
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('[data-studio-select="9999"]').click();const rect=await page.locator('#studioInspector').boundingBox();assert.ok(rect.y>=0&&rect.y+rect.height<=901);assert.ok(await page.locator('#studioPosition').isDisabled());
});
test('must-play: sparse real XML supports endpoint locks and mobile configuration without dropping identities',async t=>{
 const page=await open(t,{width:390});await importTracks(page,makeCatalog(3));await configure(page);await add(page,3);await place(page,3,'closing',true);await add(page,2);await place(page,2,'opening',true);
 assert.equal(await page.evaluate(()=>playlist[0].id),'2');assert.equal(await page.evaluate(()=>playlist.at(-1).id),'3');assert.equal(await page.evaluate(()=>playlist.length),3);assert.match(await page.locator('#notify').innerText(),/Built around/);
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);assert.equal(overflow,false);
});

test('must-play: updated XML and recovery retain the newer catalog, unrelated collections cannot resume old requirements',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await add(page,80);await place(page,80,'closing',true);await saveAuto(page);const checkpoint=await page.evaluate(()=>autoLastSaved.id),scope=await page.evaluate(()=>collectionScope()),ids=await page.evaluate(()=>playlist.map(t=>t.id));
 const updated=[...alphaCatalog(),{...makeCatalog(1)[0],id:'4000',title:'Synthetic Additional Catalog Track'}];page.once('dialog',d=>d.accept());await importTracks(page,updated);assert.equal(await page.evaluate(()=>collectionScope()),scope);assert.deepEqual(await page.evaluate(()=>playlist.map(t=>t.id)),ids);
 await page.locator('#refreshRecoveryChoices').click();await page.waitForFunction(()=>document.body.dataset.recoveryReady==='true');await page.locator('#recoveryChoices').selectOption(String(checkpoint));await page.locator('#resumeLastSession').click();await page.waitForFunction(()=>!autoRecovering&&!autoDirty&&!autoSaving);assert.equal(await page.evaluate(()=>library.length),3207);assert.equal(await page.evaluate(()=>playlist.at(-1).id),'80');
 const other=makeCatalog(36).map(t=>({...t,title:t.title+' Synthetic Other Collection'}));await importTracks(page,other);assert.notEqual(await page.evaluate(()=>collectionScope()),scope);assert.equal(await page.evaluate(()=>cfg.mustPlay.length),0);const before=await exact(page);
 await page.evaluate(async id=>{await refreshRecoveryChoices();document.getElementById('recoveryChoices').value=String(id);await resumeRecoveryCheckpoint();},checkpoint);assert.equal(await exact(page),before);assert.match(await page.locator('#recoveryNotice').innerText(),/different collection|unrelated|unchanged/i);
});

test('must-play: flexible manual move, anchored rebuild and exact restore preserve membership, selection and scroll',async t=>{
 const page=await open(t);await importTracks(page);await configure(page);await add(page,80);await place(page,80,'closing',true);await add(page,90);await place(page,90,'middle');await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
 await page.locator('[data-studio-select="90"]').click();const from=await page.evaluate(()=>playlist.findIndex(t=>t.id==='90'));const to=from===0?1:from-1;await page.locator('#studioPosition').selectOption(String(to));assert.equal(await page.evaluate(to=>playlist[to].id,to),'90');
 await page.locator('#studioList').evaluate(e=>e.scrollTop=160);const scroll=await page.locator('#studioList').evaluate(e=>e.scrollTop);await page.locator('#studioRating').selectOption('7');assert.equal(await page.locator('#studioList').evaluate(e=>e.scrollTop),scroll);assert.equal(await page.evaluate(()=>studioSelectedId),'90');
 const before=await exact(page);page.once('dialog',d=>d.accept());await page.locator('#reflowAroundMoved').click();assert.equal(await page.evaluate(()=>playlist.at(-1).id),'80');assert.ok(await page.evaluate(()=>playlist.some(t=>t.id==='90')));await page.locator('#restoreReflow').click();assert.equal(await exact(page),before);assert.equal(await page.evaluate(()=>studioSelectedId),'90');
});

