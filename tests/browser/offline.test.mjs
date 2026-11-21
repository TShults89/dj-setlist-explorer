import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from '../../scripts/build-offline.mjs';
import { makeCatalog, toXml, alphaCatalog, replacementCatalog } from '../helpers/synthetic.mjs';
let browser, cleanUrl, demoUrl, temp;
before(async () => {
  cleanUrl = (await build()).href; demoUrl = (await build({ demo: true })).href;
  temp = await mkdtemp(join(tmpdir(), 'dj-synthetic-tests-'));
  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH;
  browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
});
after(async () => { await browser?.close(); if (temp) await rm(temp, { recursive: true, force: true }); });
async function open(t, url = demoUrl, { storageDenied = false, configExpanded = true, editorExpanded = true } = {}) {
  const context = await browser.newContext({ acceptDownloads: true, offline: true });
  const requests = [], errors = [];
  await context.route(/^https?:\/\//, route => { requests.push(route.request().url()); return route.abort(); });
  if (storageDenied) await context.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', { get() { throw new Error('synthetic storage denied'); } });
    Object.defineProperty(window, 'indexedDB', { get() { throw new Error('synthetic database denied'); } });
  });
  context.setDefaultTimeout(10000);
  const page = await context.newPage();
  page.on('dialog',async dialog=>{if(page.listenerCount('dialog')>1)return;if(dialog.type()==='beforeunload')await dialog.accept();else await dialog.dismiss();});
  page.on('pageerror', error => errors.push(error.message));
  await page.goto(url);await page.locator("#appCompatibility").click();
  await page.waitForFunction(()=>document.body.dataset.sessionReady==='true');
  if(configExpanded)await page.locator('#studioDirection details.studio-config-section').evaluateAll(nodes=>nodes.forEach(d=>d.open=true));
  if(editorExpanded)await page.locator('#studioSetTools').evaluate(el=>el.open=true);
  t.after(async () => { await context.close(); assert.deepEqual(errors, [], 'No unhandled application errors'); assert.deepEqual(requests, [], 'No app network requests'); });
  return page;
}
const ids = page => page.evaluate(() => playlist.map(t => t.id));
async function importReplacementFixture(page,count=80){
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-replacements.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(replacementCatalog(count)))});
 await page.waitForFunction(n=>library.length===n&&!importBusy,count);
 await page.evaluate(()=>{cfg.manualOrder=['1','2','3'];updateAndRender();});
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('[data-studio-select="2"]').click();
}
const fixture = name => fileURLToPath(new URL(`../fixtures/synthetic/${name}`, import.meta.url));
async function importXml(page, name, count) {
  await page.locator('#newXmlFile').setInputFiles(fixture(name));
  await page.waitForFunction(n => library.length === n, count);
  await page.waitForFunction(() => document.querySelector('#libraryImportMessage').textContent.includes('ACTIVE LIBRARY VERIFIED'));
}
async function save(page, name) {
  const download = page.waitForEvent('download');
  await page.locator('#saveUpdatedHtml').click();
  const file = await download;
  const path = join(temp, name);await file.saveAs(path);return path;
}

async function editTrack(page,id){await page.locator(`[data-studio-select="${id}"]`).click();}
async function editSlot(page,index){await editTrack(page,await page.evaluate(i=>String(playlist[i].id),index));}
test('clean file:// build starts empty, has all eleven controls and works without storage', async t => {
  const page = await open(t, cleanUrl, { storageDenied: true });
  assert.equal(await page.evaluate(() => library.length), 0);
  assert.equal(await page.locator('#studioProfile option').count(), 11);
  assert.equal(await page.locator('#tbody tr').count(), 0);
  assert.match(await page.locator('#libraryImportOrigin').innerText(), /No library imported/);
  await importXml(page, 'local.xml', 36);
  assert.match(await page.locator('#libraryImportMessage').innerText(), /See AutoSave for browser recovery status/);
  await page.waitForFunction(()=>autoStatusCurrent.state==='failed');
  assert.match(await page.locator('#autoSaveStatus').innerText(), /Save Failed/);
  const path = await save(page, 'storage-denied.html');
  const reopened = await open(t, pathToFileURL(path).href, { storageDenied: true });
  assert.deepEqual(await ids(reopened), await ids(page));
});
test('real DOMParser import replaces catalog, excludes streams, undo and malformed input retain previous catalog', async t => {
  const page = await open(t);
  await importXml(page, 'local.xml', 36);
  const before = await ids(page);
  for (const name of ['malformed.xml', 'empty.xml', 'count-mismatch.xml']) {
    await page.locator('#newXmlFile').setInputFiles(fixture(name));
    await page.waitForFunction(() => document.querySelector('#libraryImportMessage').classList.contains('error'));
    assert.equal(await page.evaluate(() => library.length), 36);
    assert.deepEqual(await ids(page), before);
  }
  await importXml(page, 'mixed.xml', 7);
  assert.equal(await page.evaluate(() => library.some(t => t.stream)), false);
  assert.equal(await page.evaluate(() => library.find(t => t.id === '6').title), 'Synthetic 夜 & 星 <demo> "one"');
  await page.locator('#undoXmlImport').click();
  assert.equal(await page.evaluate(() => library.length), 36);
  await page.locator('.advanced-library summary').click();
  await page.locator('#allowStreams').check();
  await importXml(page, 'mixed.xml', 8);
  assert.equal(await page.evaluate(() => library.filter(t => t.stream).length), 1);
});
test('all eleven profile controls preserve golden recommendation orders and chart rendering', async t => {
  const page = await open(t);
  const golden = JSON.parse(await readFile(new URL('../fixtures/synthetic/generation-golden.json', import.meta.url)));
  for (const [profile, expected] of Object.entries(golden)) {
    await page.locator('#studioProfile').selectOption(profile);
    assert.deepEqual(await ids(page), expected, profile);
    assert.equal(await page.locator('#chart polyline').count(), 2);
    assert.ok((await page.locator('#profileExplanation').innerText()).length > 5);
  }
});
test('artist guidance and JSON preference export/import retain fictional references', async t => {
  const page = await open(t);
  await page.locator('#artistSearch').fill('Fictional Producer 01');
  await page.locator('#artistAdd').click();
  assert.equal(await page.locator('#artistChips .artist-chip').count(), 1);
  await page.locator('#styles [data-style="explore"]').click();
  const download = page.waitForEvent('download');await page.locator('#exportArtistPrefs').click();
  const path = join(temp, 'synthetic-preferences.json');await (await download).saveAs(path);
  await page.locator('#clearArtists').click();
  await page.locator('#importArtistPrefs').setInputFiles(path);
  await page.waitForFunction(() => cfg.preferredArtists.length === 1);
  assert.deepEqual(await page.evaluate(() => cfg.preferredArtists), ['Fictional Producer 01']);
});
test('swap suggestion, pin, undo, library search, add/remove and edit undo', async t => {
  const page = await open(t);const original = await ids(page);
  await editSlot(page,3);await page.locator('#studioSwap').click();
  await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();
  assert.equal(await page.evaluate(() => cfg.pins.length), 1);
  assert.notEqual((await ids(page))[3], original[3]);
  await page.locator('#undoSwap').click();assert.deepEqual(await ids(page), original);
  await page.locator('#findTrack').fill('Synthetic Track');
  await page.locator('#catalogue [data-add-track]:not([disabled])').first().click();
  await page.locator('#confirmAdd').click();assert.equal((await ids(page)).length, 26);
  await editSlot(page,3);await page.locator('#studioRemove').click();assert.equal((await ids(page)).length, 25);
  await page.locator('#undoOrder').click();assert.equal((await ids(page)).length, 26);
});
test('manual selector and arrows preserve order across variation; moved-anchor rebuild restores exactly', async t => {
  const page = await open(t);const original = await ids(page);
  await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
  assert.equal((await ids(page))[4], original[0]);
  const manual = await ids(page);
  await page.locator('#reroll').click();assert.deepEqual(await ids(page), manual);
  await page.locator('#suggestMoveNeighbors').click();
  assert.equal(await page.locator('.move-neighbor').count(), 2);
  await page.locator('#reflowAroundMoved').click();assert.equal((await ids(page))[4], original[0]);
  await page.locator('#restoreReflow').click();assert.deepEqual(await ids(page), manual);
  await editSlot(page,4);await page.locator('#studioUp').click();assert.equal((await ids(page))[3], original[0]);
  await page.locator('#undoOrder').click();assert.deepEqual(await ids(page), manual);
});
test('Keep Song and fixed slot survive refresh; restore returns exact set and all-protected is no-op', async t => {
  const page = await open(t);
  let before = await ids(page);const fixed = before[3];
  await page.locator(`[data-studio-lock="${fixed}"]`).selectOption('position');
  before = await ids(page);const kept = before[7];
  await page.locator(`[data-studio-lock="${kept}"]`).selectOption('keep');
  before = await ids(page);
  await page.locator('#refreshOrder').click();
  await page.waitForFunction(() => !refreshBusy);
  const after = await ids(page);assert.equal(after[3], fixed);assert.ok(after.includes(kept));
  assert.ok(after.some(id => !before.includes(id)));
  await page.locator('#restoreFullSet').click();assert.deepEqual(await ids(page), before);
  await page.evaluate(() => { cfg.locks = playlist.map((t, i) => ({ id: t.id, mode: 'position', slot: i, position: i / (playlist.length - 1) })); render(); });
  const protectedSet = await ids(page);
  await page.locator('#refreshOrder').click();assert.deepEqual(await ids(page), protectedSet);
  assert.match(await page.locator('#refreshResult').innerText(), /All .* protected/);
});
test('manual energy rating and exact automatic HTML snapshot round-trip offline', async t => {
  const page = await open(t);
  const id = (await ids(page))[0];await editTrack(page,id);await page.locator('#studioRating').selectOption('8');
  const keptId = (await ids(page))[0];
  await page.locator(`[data-studio-lock="${keptId}"]`).selectOption('keep');
  const before = await ids(page);
  const path = await save(page, 'automatic.html');
  const reopened = await open(t, pathToFileURL(path).href);
  assert.deepEqual(await ids(reopened), before);
  assert.equal(await reopened.evaluate(id => cfg.energyRatings[id], id), 8);
  assert.equal(await reopened.evaluate(id => selectedLock(id).mode, keptId), 'keep');
});
test('manual HTML snapshot and previous-HTML migration preserve order without replacing active XML', async t => {
  const page = await open(t);
  await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
  const before = await ids(page);
  const path = await save(page, 'manual.html');
  const reopened = await open(t, pathToFileURL(path).href);assert.deepEqual(await ids(reopened), before);
  const target = await open(t, cleanUrl);
  // Different catalog size, same fictional identity namespace for legacy ID matching.
  await target.locator('#newXmlFile').setInputFiles({ name: 'synthetic-target.xml', mimeType: 'application/xml', buffer: Buffer.from(toXml(makeCatalog(200))) });
  await target.waitForFunction(() => library.length === 200);
  await target.locator('#oldHtmlFile').setInputFiles(path);
  await target.waitForFunction(() => document.querySelector('#libraryImportMessage').textContent.includes('WITHOUT changing your active library'));
  assert.equal(await target.evaluate(() => library.length), 200);assert.deepEqual(await ids(target), before);
});
test('CSV download matches current set and includes fictional metadata only', async t => {
  const page = await open(t);const download = page.waitForEvent('download');
  await page.locator('#download').click();const path = join(temp, 'synthetic-set.csv');await (await download).saveAs(path);
  const csv = await readFile(path, 'utf8');assert.match(csv, /Synthetic Track/);assert.match(csv, /Fictional Producer/);
  assert.equal(csv.split('\r\n').length, (await ids(page)).length + 1);
});

test('real mouse pointer reorder and cancellation preserve membership and undo', async t => {
  const page = await open(t);const original = await ids(page);
  await page.setViewportSize({width:1440,height:900});await page.locator('#studioSetTools').evaluate(e=>e.open=false);await page.waitForFunction(()=>document.getElementById('studioList').clientHeight>200);
  const handle = page.locator('#studioTracks tr').nth(0).locator('.studio-drag');
  await handle.scrollIntoViewIfNeeded();
  const from = await handle.boundingBox();
  const target = await page.locator('#studioTracks tr').nth(2).boundingBox();
  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.mouse.move(target.x + 20, target.y + target.height / 2, { steps: 10 });
  await page.mouse.up();
  const moved = await ids(page);
  assert.equal(moved[2], original[0]);
  assert.deepEqual([...moved].sort(), [...original].sort());
  await page.locator('#undoOrder').click();assert.deepEqual(await ids(page), original);
  await page.locator('#studioTracks tr').nth(0).locator('.studio-drag').scrollIntoViewIfNeeded();
  const cancelled = await page.locator('#studioTracks tr').nth(0).locator('.studio-drag').boundingBox();
  await page.mouse.move(cancelled.x + cancelled.width / 2, cancelled.y + cancelled.height / 2);
  await page.mouse.down();
  await page.evaluate(() => document.dispatchEvent(new PointerEvent('pointercancel', { bubbles: true, pointerId: 1 })));
  await page.mouse.up();
  assert.equal(await page.evaluate(() => pointerReorder), null);
  assert.deepEqual(await ids(page), original);
});

test('native drag/drop event wiring reorders once and clears transient state', async t => {
  const page = await open(t);const original = await ids(page);
  await page.evaluate(() => {
    const rows = document.querySelectorAll('#studioTracks tr'), dataTransfer = new DataTransfer();
    rows[0].dispatchEvent(new DragEvent('dragstart', { bubbles: true, dataTransfer }));
    rows[3].dispatchEvent(new DragEvent('dragover', { bubbles: true, cancelable: true, dataTransfer }));
    rows[3].dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer }));
    document.querySelector('#studioTracks tr').dispatchEvent(new DragEvent('dragend', { bubbles: true, dataTransfer }));
  });
  assert.equal((await ids(page))[3], original[0]);
  assert.equal(await page.evaluate(() => dragOrigin), null);
  assert.equal(await page.locator('#studioTracks .drop-target,#studioTracks .dragging').count(), 0);
  await page.locator('#undoOrder').click();assert.deepEqual(await ids(page), original);
});

test('all profiles at 60/90/120 minutes retain deterministic selection across saved-file generations', async t => {
  const page = await open(t);
  const profiles = await page.evaluate(() => Object.keys(shapes));
  for (const duration of [60, 90, 120]) {
    await page.locator(`#presets [data-dur="${duration}"]`).click();
    for (const profile of profiles) {
      await page.locator('#studioProfile').selectOption(profile);
      const actual = await ids(page);
      const expected = await page.evaluate(() => generate().map(t => t.id));
      assert.deepEqual(actual, expected, `${duration}/${profile}`);
      assert.equal(actual.length, Math.round(duration / 3.6));
      assert.equal(new Set(actual).size, actual.length);
    }
  }
  const before = await ids(page);
  const first = await open(t, pathToFileURL(await save(page, 'first-generation.html')).href);
  assert.deepEqual(await ids(first), before);
  const second = await open(t, pathToFileURL(await save(first, 'second-generation.html')).href);
  assert.deepEqual(await ids(second), before);
  assert.equal(await second.evaluate(() => cfg.duration), 120);
  assert.equal(await second.evaluate(() => cfg.profile), 'closing');
  assert.equal(await second.locator('script#appLogic').count(), 1);
});

test('unsafe and ambiguous XML inputs leave the complete active session unchanged', async t => {
 const page=await open(t);await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
 const before=await page.evaluate(()=>JSON.stringify({library,cfg,playlist,manualUndo,lockUndo,swapUndo}));
 const xml=toXml(makeCatalog(36));
 const invalid=[xml.replace('TrackID="2"','TrackID="1"'),xml.replace('TrackID="1"','TrackID=""'),xml.replace('AverageBpm="120"','AverageBpm="Infinity"'),xml.replace('TotalTime="360"','TotalTime="-1"'),'<!DOCTYPE DJ_PLAYLISTS [<!ENTITY x "bad">]>'+xml,xml.replace('file://localhost/synthetic/','javascript:')];
 for(const raw of invalid){
  await page.locator('#newXmlFile').setInputFiles({name:'synthetic-invalid.xml',mimeType:'application/xml',buffer:Buffer.from(raw)});
  await page.waitForFunction(()=>!importBusy&&document.querySelector('#libraryImportMessage').classList.contains('error'));
  assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist,manualUndo,lockUndo,swapUndo})),before);
 }
});
test('new collection with overlapping IDs clears annotations; undo restores exact order, histories and prior editor undo', async t=>{
 const page=await open(t),snapshot=()=>page.evaluate(()=>JSON.stringify({library,cfg,playlist,manualUndo,lockUndo,swapUndo}));
 const original=await snapshot();await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
 const moved=await snapshot();
 const first=(await ids(page))[0];await page.locator(`[data-studio-lock="${first}"]`).selectOption('keep');
 const kept=await snapshot();
 await editTrack(page,first);await page.locator('#studioRating').selectOption('8');
 const before=await page.evaluate(()=>JSON.stringify({library,cfg,playlist,manualUndo,lockUndo,swapUndo}));
 const tracks=makeCatalog(60).map(t=>({...t,title:'Synthetic Other '+t.id,artist:'Fictional Other'}));
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-overlap.xml',mimeType:'application/xml',buffer:Buffer.from(toXml(tracks))});
 await page.waitForFunction(()=>!importBusy&&library.length===60);
 assert.equal(await page.evaluate(()=>cfg.locks.length),0);assert.equal(await page.evaluate(()=>Object.keys(cfg.energyRatings).length),0);
 const path=await save(page,'scoped.html'),reopened=await open(t,pathToFileURL(path).href);
 assert.equal(await reopened.evaluate(()=>collectionScope()),await page.evaluate(()=>collectionScope()));
 assert.equal(await reopened.evaluate(()=>catalogRevision(library)),await reopened.evaluate(()=>libraryInfo.revision));
 await page.locator('#undoXmlImport').click();await page.waitForFunction(()=>library.length===180);
 assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist,manualUndo,lockUndo,swapUndo})),before);
 await page.locator('#undoOrder').click();assert.equal(await snapshot(),kept);
 await page.locator('#undoOrder').click();assert.equal(await snapshot(),moved);
 await page.locator('#undoOrder').click();assert.equal(await snapshot(),original);
});
test('confirmed collection updates preserve exact set; missing selected IDs and reassigned IDs report conflicts',async t=>{
 const page=await open(t);await importXml(page,'local.xml',36);await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
 const before=await ids(page),scope=await page.evaluate(()=>collectionScope());
 page.on('dialog',d=>d.accept());
 const upload=async tracks=>{await page.locator('#newXmlFile').setInputFiles({name:'synthetic-update.xml',mimeType:'application/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(()=>!importBusy);};
 await upload(makeCatalog(36).map(t=>({...t,bpm:t.bpm+1})));
 assert.deepEqual(await ids(page),before);assert.equal(await page.evaluate(()=>collectionScope()),scope);
 const stable=await page.evaluate(()=>JSON.stringify({library,cfg,playlist}));
 for(const tracks of [makeCatalog(36).map(t=>({...t,id:t.id===before[0]?'changed-id':t.id})),makeCatalog(36).map(t=>({...t,title:t.id===before[0]?'Synthetic Reassigned':t.title}))]){
  await upload(tracks);assert.match(await page.locator('#libraryImportMessage').innerText(),/Unresolved/);
  assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist})),stable);
 }
});
test('actual render failure rolls back XML and saved-state operations, including visible running order',async t=>{
 const page=await open(t);const path=await save(page,'valid-state.html');
 const before=await page.evaluate(()=>JSON.stringify({library,cfg,playlist})),table=await page.locator('#tbody').innerHTML();
 await page.evaluate(()=>{originalRender=render;render=()=>{originalRender();throw Error('synthetic render fault')};});
 await page.locator('#newXmlFile').setInputFiles(fixture('local.xml'));
 await page.waitForFunction(()=>!importBusy);
 assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist})),before);assert.equal(await page.locator('#tbody').innerHTML(),table);
 await page.locator('#oldHtmlFile').setInputFiles(path);await page.waitForFunction(()=>!importBusy);
 assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist})),before);assert.equal(await page.locator('#tbody').innerHTML(),table);
 await page.evaluate(()=>{render=originalRender;});
 // Reject well-formed but unsafe saved controls before changing any state.
 const raw=(await readFile(path,'utf8')).replace(/"duration":90/, '"duration":"bad"');
 await page.locator('#oldHtmlFile').setInputFiles({name:'synthetic-bad-state.html',mimeType:'text/html',buffer:Buffer.from(raw)});
 await page.waitForFunction(()=>!importBusy);assert.match(await page.locator('#libraryImportMessage').innerText(),/integrity|Invalid saved duration/);
 assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist})),before);
 const collision=(await readFile(path,'utf8')).replace('\"title\":\"Synthetic Track 00003\"','\"title\":\"Synthetic Reassigned\"');
 await page.locator('#oldHtmlFile').setInputFiles({name:'synthetic-conflict.html',mimeType:'text/html',buffer:Buffer.from(collision)});
 await page.waitForFunction(()=>!importBusy);assert.match(await page.locator('#libraryImportMessage').innerText(),/integrity|Unresolved/);
 assert.equal(await page.evaluate(()=>JSON.stringify({library,cfg,playlist})),before);
});

test('partial editor rendering retains the focused node, its listener and exact durable state',async t=>{
 const page=await open(t);
 await importXml(page,'local.xml',36);
 const before=await page.evaluate(async()=>{
  await flushAutoSave();
  const row=document.querySelector('#studioTracks tr');
  const button=row.querySelector('[data-studio-select]');
  button.focus();
  let calls=0;
  button.addEventListener('click',()=>calls++);
  window.rollbackProbe={row,button,calls:()=>calls,render,checkpoint:autoLastSaved.id};
  render=()=>{
   rollbackProbe.render();
   row.innerHTML='<td>Interrupted paint</td>';
   throw Error('synthetic partial editor paint');
  };
  return JSON.stringify(payloadFromSession());
 });
 assert.equal(await page.evaluate(()=>changeSettings(()=>{cfg.variation+=1;})),false);
 assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),before);
 const probe=await page.evaluate(async()=>{
  const {row,button,calls,render:original,checkpoint}=rollbackProbe;
  render=original;
  const sameNode=row.querySelector('[data-studio-select]')===button;
  const focused=document.activeElement===button;
  button.dispatchEvent(new Event('click'));
  await flushAutoSave();
  return {sameNode,focused,calls:calls(),sameCheckpoint:autoLastSaved.id===checkpoint};
 });
 assert.deepEqual(probe,{sameNode:true,focused:true,calls:1,sameCheckpoint:true});
 assert.match(await page.locator('#libraryImportMessage').textContent(),/Previous session retained/);
});

for(const [input,action] of [['newXmlFile','XML import'],['oldHtmlFile','HTML restore']]){
 test('delayed '+action+' preserves a Build draft entered while the selected file is read',async t=>{
  const page=await open(t);const initial=await ids(page);
  const file=input==='newXmlFile'?fixture('local.xml'):await save(page,'browse-and-edit-session.html');
  await page.evaluate(()=>{
   const read=File.prototype.text;
   File.prototype.text=async function(){
    File.prototype.text=read;window.allowUploadRead=null;
    await new Promise(resolve=>{window.allowUploadRead=resolve;});
    return read.call(this);
   };
  });
  await page.locator('#'+input).setInputFiles(file);
  await page.waitForFunction(()=>importBusy&&window.allowUploadRead);
  await page.locator('#applicationCompatNotice button').click();
  await page.locator('.application-nav [data-application-screen="build"]').click();
  const name='Synthetic draft while reading '+input;
  await page.locator('#buildSetName').fill(name);
  const current=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
  await page.evaluate(()=>window.allowUploadRead());await page.waitForFunction(()=>!importBusy);
  assert.match(await page.locator('#libraryImportMessage').textContent(),/Working changes arrived/);
  assert.equal(await page.evaluate(()=>JSON.stringify(payloadFromSession())),current);
  assert.deepEqual(await ids(page),initial);
  assert.equal(await page.locator('#buildSetName').inputValue(),name);
  assert.equal(await page.evaluate(()=>flushAutoSave()),true);
 });
}

test('suggestion dismissal is temporary, family rejection is portable, and Home can restore it',async t=>{
 const page=await open(t);
 await importReplacementFixture(page);
 const before=await ids(page);
 await page.locator('#studioSwap').click();
 const choice=page.locator('.swap-choice').first();
 const first=await choice.locator('[data-use-track]').getAttribute('data-use-track');
 await choice.locator('summary').click();
 await choice.getByRole('button',{name:'Not This Time',exact:true}).click();
 assert.equal(await page.locator(`#swapResults [data-use-track="${first}"]`).count(),0);
 await page.locator('#closeSwap').click();
 await page.locator('#studioSwap').click();
 const returned=page.locator(`#swapResults .swap-choice:has([data-use-track="${first}"])`);
 await returned.locator('summary').click();
 await returned.locator('[data-exclusion-mode="recording"]').click();
 assert.match(await page.locator('#swapSuggestionHelp').textContent(),/recording family will be skipped/);
 assert.deepEqual(await ids(page),before);
 assert.ok(await page.evaluate(id=>{const track=library.find(t=>t.id===id);return !swapEligibility(track,1)&&exclusionMatcher()(track);},first));
 await page.locator('#closeSwap').click();
 const backup=await save(page,'synthetic-exclusions.html');
 const reopened=await open(t,pathToFileURL(backup).href);
 assert.deepEqual(await ids(reopened),before);
 assert.ok(await reopened.evaluate(id=>exclusionMatcher()(library.find(t=>t.id===id)),first));
 await reopened.locator('#applicationCompatNotice button').click();
 await reopened.locator('.application-nav [data-application-screen="home"]').click();
 await reopened.locator('#manageExcludedTracks').click();
 await reopened.locator('#excludedTracksSearch').fill('recording family');
 assert.match(await reopened.locator('#excludedTracksList').textContent(),/Recording family/);
 await reopened.locator('[data-restore-exclusion]').click();
 assert.match(await reopened.locator('#excludedTracksStatus').textContent(),/Restored 1/);
 assert.equal(await reopened.evaluate(()=>exclusionMatcher()),null);
 assert.deepEqual(await ids(reopened),before);
});

const exactSession = page => page.evaluate(()=>JSON.stringify({cfg,ids:playlist.map(t=>t.id),manualUndo,lockUndo,swapUndo,lastFullRefresh,lastReflow,moveAssist}));
test('versioned data is inert and exact across three generations; executable script stays unchanged',async t=>{
 let page=await open(t);await importXml(page,'local.xml',36);
 await page.locator('#artistSearch').fill('Fictional Producer 01');await page.locator('#artistAdd').click();
 await page.locator('#influence').fill('0');await page.locator('#influence').dispatchEvent('input');
 const id=(await ids(page))[0];await editTrack(page,id);await page.locator('#studioRating').selectOption('8');
 await page.locator(`[data-studio-lock="${id}"]`).selectOption('keep');
 const beforeMove=await ids(page);await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
 const before=await exactSession(page),code=await page.locator('#appLogic').textContent(),scope=await page.evaluate(()=>collectionScope());
 for(let i=0;i<3;i++){
  const path=await save(page,`session-generation-${i}.html`);page=await open(t,pathToFileURL(path).href);
  assert.equal(await exactSession(page),before);assert.equal(await page.locator('#appLogic').textContent(),code);
  assert.equal(await page.evaluate(()=>collectionScope()),scope);
  assert.equal(await page.locator('#sessionData').getAttribute('type'),'application/json');
  assert.equal(await page.evaluate(()=>cfg.influence),0);
 }
 await page.locator('#undoOrder').click();assert.deepEqual(await ids(page),beforeMove);
 // Portable import undo also restores the catalog preceding the XML import.
 await page.locator('#undoXmlImport').click();await page.waitForFunction(()=>library.length===180);
 assert.equal(await page.evaluate(()=>cfg.influence),75);
});
test('refresh restore and editor undo remain exact after reopening with storage denied',async t=>{
 const page=await open(t,demoUrl,{storageDenied:true});
 await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');const before=await exactSession(page);
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 const after=await exactSession(page),path=await save(page,'refresh-history.html');
 const reopened=await open(t,pathToFileURL(path).href,{storageDenied:true});assert.equal(await exactSession(reopened),after);
 await page.locator('#restoreBrowserSession').evaluate(e=>e.closest('details').open=true);assert.match(await page.locator('#sessionPersistenceStatus').innerText(),/could not be saved/);
 await reopened.locator('#restoreFullSet').click();assert.equal(await exactSession(reopened),before);
 await reopened.locator('#undoOrder').click();assert.equal(await reopened.evaluate(()=>cfg.manualOrder),null);
});
test('browser cache restores only on explicit request and retains active catalog',async t=>{
 const page=await open(t);await importXml(page,'local.xml',36);
 const before=await exactSession(page),catalog=await page.evaluate(()=>canonicalCatalog(library));
 await save(page,'browser-cache.html');
 await page.locator('#reroll').click();assert.notEqual(await exactSession(page),before);
 await page.locator('#restoreBrowserSession').evaluate(e=>e.closest('details').open=true);await page.locator('#restoreBrowserSession').click();await page.waitForFunction(()=>!importBusy&&document.querySelector('#sessionPersistenceStatus').textContent.includes('restored explicitly'));
 assert.equal(await exactSession(page),before);assert.equal(await page.evaluate(()=>canonicalCatalog(library)),catalog);
 await page.evaluate(()=>localStorage.setItem(SESSION_CACHE_KEY+collectionScope(),'{broken'));
 await page.locator('#restoreBrowserSession').evaluate(e=>e.closest('details').open=true);await page.locator('#restoreBrowserSession').click();await page.waitForFunction(()=>!importBusy);
 assert.equal(await exactSession(page),before);assert.match(await page.locator('#sessionPersistenceStatus').innerText(),/restore failed/);
});
test('legacy adapter accepts JSON markers and old info literals without executing uploaded code',async t=>{
 const page=await open(t);const order=(await ids(page)).reverse();
 const legacy=await page.evaluate(order=>{
  const controls={...cfg,savedPlaylist:order,manualOrder:null};
  const prefs={artists:['Fictional Producer 01'],influence:0,feature:true,manualStyles:{}};
  const enc=v=>JSON.stringify(v).replace(/</g,'\\u003c');
  return '<script id="appLogic">window.legacyExecuted=true;\n/*__LIBRARY_START__*/let library='+enc(library)+';/*__LIBRARY_END__*/\n/*__SNAPSHOT_STATE_START__*/const EMBEDDED_LIBRARY_INFO={name:\'Legacy Synthetic\',importedAt:null};\nconst EMBEDDED_PREFS='+enc(prefs)+';\nconst EMBEDDED_CONTROLS='+enc(controls)+';\n/*__SNAPSHOT_STATE_END__*/</script>';
 },order);
 await page.locator('#oldHtmlFile').setInputFiles({name:'synthetic-legacy.html',mimeType:'text/html',buffer:Buffer.from(legacy)});
 await page.waitForFunction(()=>!importBusy);assert.deepEqual(await ids(page),order);assert.equal(await page.evaluate(()=>window.legacyExecuted),undefined);assert.equal(await page.evaluate(()=>cfg.influence),0);
 const stable=await exactSession(page);
 await page.locator('#oldHtmlFile').setInputFiles({name:'synthetic-bad-legacy.html',mimeType:'text/html',buffer:Buffer.from(legacy.replace('"savedPlaylist":[','"savedPlaylist":["missing",'))});
 await page.waitForFunction(()=>!importBusy);assert.equal(await exactSession(page),stable);assert.match(await page.locator('#libraryImportMessage').innerText(),/Unresolved/);
});
test('corrupted and future-version snapshots open safely without falling back to browser state',async t=>{
 const page=await open(t),path=await save(page,'integrity-source.html');
 const raw=await readFile(path,'utf8');
 for(const [i,bad] of [raw.replace('"influence":75','"influence":74'),raw.replace('"version":1','"version":999')].entries()){
  const target=join(temp,`corrupt-${i}.html`);const {writeFile}=await import('node:fs/promises');await writeFile(target,bad);
  const reopened=await open(t,pathToFileURL(target).href);assert.equal(await reopened.evaluate(()=>library.length),0);
  assert.match(await reopened.locator('#libraryImportMessage').innerText(),/could not be opened/);
 }
});
test('zero artist influence persists through artist JSON and invalid preferences leave session unchanged',async t=>{
 const page=await open(t);const pref={preferredArtists:['Fictional Producer 01'],influence:0,featurePreferredArtists:true,manualStyles:{}};
 await page.locator('#importArtistPrefs').setInputFiles({name:'synthetic-prefs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(pref))});
 await page.waitForFunction(()=>cfg.influence===0);const before=await exactSession(page);
 await page.locator('#importArtistPrefs').setInputFiles({name:'synthetic-bad-prefs.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify({...pref,influence:'bad'}))});
 await page.waitForFunction(()=>document.querySelector('#notify').textContent.includes('Could not load preferences'));
 assert.equal(await exactSession(page),before);
 await page.reload();await page.locator("#appCompatibility").click();await page.waitForFunction(()=>document.body.dataset.sessionReady==='true');
  await page.locator('#studioDirection details.studio-config-section').evaluateAll(nodes=>nodes.forEach(d=>d.open=true));
 assert.equal(await page.evaluate(()=>cfg.influence),0);assert.deepEqual(await page.evaluate(()=>cfg.preferredArtists),pref.preferredArtists);
});

test('rebuild restore retains exact settings and prior editor history after portable reopening',async t=>{
 const page=await open(t);await editSlot(page,0);await page.locator('#studioPosition').selectOption('4');
 await page.locator('#suggestMoveNeighbors').click();const before=await exactSession(page);
 await page.locator('#reflowAroundMoved').click();const rebuilt=await exactSession(page);
 const reopened=await open(t,pathToFileURL(await save(page,'rebuild-history.html')).href);assert.equal(await exactSession(reopened),rebuilt);
 await reopened.locator('#reroll').click();await reopened.locator('#restoreReflow').click();
 assert.equal(await exactSession(reopened),before);
});

test('every existing genre direction saves and reopens exactly',async t=>{
 const page=await open(t);
 for(const style of ['auto','blend','explore']){
  await page.locator('#styles [data-style="'+style+'"]').click();const before=await exactSession(page);
  const reopened=await open(t,pathToFileURL(await save(page,'direction-'+style+'.html')).href);
  assert.equal(await exactSession(reopened),before);
 }
});

test('painting is read-only; selection changes happen through the planning controller',async t=>{
 const page=await open(t);const before=await exactSession(page);
 await page.evaluate(()=>{originalPlanner=planGeneratedSet;planningCalls=0;planGeneratedSet=(...args)=>{planningCalls++;return originalPlanner(...args)};render();render();});
 assert.equal(await page.evaluate(()=>planningCalls),0);assert.equal(await exactSession(page),before);
 await page.locator('#studioProfile').selectOption('build');assert.ok(await page.evaluate(()=>planningCalls>0));
});
test('sparse XML retains every kept identity on refresh and reports a shorter set',async t=>{
 const page=await open(t,cleanUrl);
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-sparse.xml',mimeType:'application/xml',buffer:Buffer.from(toXml(makeCatalog(3)))});
 await page.waitForFunction(()=>!importBusy&&library.length===3);
 const id=(await ids(page))[2];await page.locator(`[data-studio-lock="${id}"]`).selectOption('keep');
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 assert.equal((await ids(page)).length,3);assert.ok((await ids(page)).includes(id));
 assert.match(await page.locator('#flowCheck').innerText(),/Short set/);
 const reopened=await open(t,pathToFileURL(await save(page,'sparse-protected.html')).href);assert.deepEqual(await ids(reopened),await ids(page));
});
test('impossible fixed-slot shortening rolls back settings and preserves exact set and locks',async t=>{
 const page=await open(t),beforeIds=await ids(page);const id=beforeIds[24];
 await page.locator(`[data-studio-lock="${id}"]`).selectOption('position');const before=await exactSession(page);
 await page.locator('#presets [data-dur="60"]').click();
 assert.equal(await exactSession(page),before);assert.equal(await page.locator('#dur').inputValue(),'90');
 assert.match(await page.locator('#libraryImportMessage').innerText(),/locked slot/i);
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);assert.equal((await ids(page))[24],id);
});
test('explicit editing cannot remove, replace, or shift a protected song until it is unlocked',async t=>{
 const page=await open(t),id=(await ids(page))[3];await page.locator(`[data-studio-lock="${id}"]`).selectOption('position');const before=await exactSession(page);
 await editSlot(page,3);assert.ok(await page.locator('#studioPosition').isDisabled());await page.evaluate(()=>moveTrack(3,5));assert.equal(await exactSession(page),before);
 assert.ok(await page.locator('#studioRemove').isDisabled());await page.evaluate(()=>removeTrack(3));assert.equal(await exactSession(page),before);
 assert.ok(await page.locator('#studioSwap').isDisabled());await page.evaluate(()=>openSwapPicker(3));assert.equal(await page.locator('#swapResults [data-use-track]:not([disabled])').count(),0);
 await page.locator('#closeSwap').click();
 await page.locator(`[data-studio-lock="${id}"]`).selectOption('keep');await editSlot(page,3);await page.locator('#studioPosition').selectOption('5');assert.equal((await ids(page))[5],id);
 await page.locator(`[data-studio-lock="${id}"]`).selectOption('none');await editSlot(page,5);await page.locator('#studioRemove').click();assert.equal((await ids(page)).includes(id),false);
 await page.locator('#undoOrder').click();assert.equal((await ids(page))[5],id);
});
test('Unicode, remixes and nonnumeric source IDs survive generation, editing, refresh and save',async t=>{
 const page=await open(t,cleanUrl);const tracks=makeCatalog(8).map((t,i)=>({...t,id:'synthetic-id-'+i}));
 tracks[0].title='Synthetic 夜';tracks[1].title='Synthetic 星';tracks[2].title='Synthetic One (Original Mix)';tracks[3].title='Synthetic One (Remix)';tracks[3].artist=tracks[2].artist;tracks[7]={...tracks[0],id:'synthetic-id-7'};
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-unicode.xml',mimeType:'application/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(()=>!importBusy&&library.length===8);
 const order=await ids(page);assert.equal(order.length,7);assert.ok(order.includes('synthetic-id-1'));assert.ok(order.includes('synthetic-id-2'));assert.ok(order.includes('synthetic-id-3'));
 await page.locator('#reroll').click();assert.equal(new Set(await ids(page)).size,7);
 await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
 const reopened=await open(t,pathToFileURL(await save(page,'unicode-versions.html')).href);assert.deepEqual(await ids(reopened),await ids(page));
});

test('clear pinned replacements recomputes after reopening and undo restores the saved swapped set',async t=>{
 const page=await open(t),original=await ids(page);
 await editSlot(page,3);await page.locator('#studioSwap').click();await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();const swapped=await ids(page);
 const reopened=await open(t,pathToFileURL(await save(page,'clear-pins.html')).href);
 await reopened.locator('#clearSwaps').click();assert.deepEqual(await ids(reopened),original);assert.equal(await reopened.evaluate(()=>cfg.pins.length),0);
 await reopened.locator('#undoSwap').click();assert.deepEqual(await ids(reopened),swapped);assert.equal(await reopened.evaluate(()=>cfg.pins.length),1);
});


test('alpha: realistic XML, equivalent edits, new-song refresh, save/reopen and exact history restore stay offline', async t => {
 const page=await open(t,cleanUrl);
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-alpha.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(alphaCatalog()))});
 await page.waitForFunction(()=>library.length===3206&&!importBusy);
 assert.equal(await page.evaluate(()=>filterPool().length),2758);
 assert.match(await page.locator('#reroll').innerText(),/Re-roll automatic/);
 assert.match(await page.locator('#refreshOrder').innerText(),/Refresh for new songs/);
 await page.locator('#discoveryMode').selectOption('deep');
 await page.evaluate(()=>{cfg.manualOrder=['1','6','8','9','10'];updateAndRender();});
 assert.equal(await page.evaluate(()=>addEligibility(library[3])),'Already in set');
 assert.equal(await page.evaluate(()=>swapEligibility(library[3],1)),'Already in the running order');
 await page.evaluate(()=>{clearManualOrder();setSongLock(playlist[3].id,'position');setSongLock(playlist[7].id,'keep');cfg.pins=[{id:playlist[10].id,slot:10,position:.4}];});
 const protectedIds=await page.evaluate(()=>({fixed:playlist[3].id,kept:playlist[7].id,pin:playlist[10].id}));
 const seen=new Set(await page.evaluate(()=>playlist.map(recordingKey)));
 let before;
 for(let round=0;round<5;round++){
  before=await page.evaluate(()=>JSON.stringify({frame:selectionFrame(),history:historyFrame()}));
  await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
  const result=await page.evaluate(()=>playlist.map(t=>({id:t.id,key:recordingKey(t)})));
  assert.equal(result[3].id,protectedIds.fixed);assert.equal(result[10].id,protectedIds.pin);assert.ok(result.some(t=>t.id===protectedIds.kept));
  for(const track of result){if(!Object.values(protectedIds).includes(track.id))assert.ok(!seen.has(track.key));seen.add(track.key);}
  assert.equal(new Set(result.map(t=>t.key)).size,result.length);
 }
 assert.match(await page.locator('#refreshResultOrder').innerText(),/recent history/);
 const current=await page.evaluate(()=>JSON.stringify({frame:selectionFrame(),history:historyFrame()}));
 const path=await save(page,'alpha-history.html'),reopened=await open(t,pathToFileURL(path).href);
 assert.equal(await reopened.evaluate(()=>JSON.stringify({frame:selectionFrame(),history:historyFrame()})),current);
 await reopened.locator('#restoreFullSet').click();assert.equal(await reopened.evaluate(()=>JSON.stringify({frame:selectionFrame(),history:historyFrame()})),before);
});

test('alpha: all 11 profile controls x 60/90/120 minute sets select distinct recording families',async t=>{
 const page=await open(t,cleanUrl);
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-matrix.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(alphaCatalog()))});
 await page.waitForFunction(()=>library.length===3206&&!importBusy);
 assert.equal(await page.evaluate(()=>filterPool().length),2758);
 const profiles=await page.locator('#studioProfile option').evaluateAll(inputs=>inputs.map(x=>x.value));
 for(const duration of [60,90,120]){
  await page.locator(`#presets [data-dur="${duration}"]`).click();
  for(const profile of profiles){
   await page.locator('#studioProfile').selectOption(profile);
   assert.equal((await ids(page)).length,Math.round(duration/3.6));
   assert.ok(await page.evaluate(()=>new Set(playlist.map(recordingKey)).size===playlist.length));
   assert.equal(await page.locator('#chart polyline').count(),2);
   const before=await page.evaluate(()=>playlist.map(recordingKey));
   await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);
   assert.equal((await ids(page)).length,Math.round(duration/3.6));
   assert.ok(await page.evaluate(before=>playlist.every(t=>!before.includes(recordingKey(t))),before));
  }
 }
});

test('alpha: older manual snapshot with equivalent edits preserves exact songs, warns and can be corrected',async t=>{
 const page=await open(t);
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-equivalents.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(alphaCatalog().slice(0,12)))});
 await page.waitForFunction(()=>library.length===12&&!importBusy);
 // Deliberately emulate a pre-stabilization saved selection without bypassing the serializer.
 await page.evaluate(()=>{cfg.manualOrder=['1','4','6','8'];updateAndRender();});
 const before=await ids(page),path=await save(page,'older-equivalent-set.html');
 const reopened=await open(t,pathToFileURL(path).href);assert.deepEqual(await ids(reopened),before);
 assert.match(await reopened.locator('#flowCheck').innerText(),/equivalent recordings/);
 await reopened.evaluate(()=>removeTrack(1));assert.equal((await ids(reopened)).length,3);
 await reopened.locator('#undoOrder').click();assert.deepEqual(await ids(reopened),before);
 await reopened.locator('#refreshOrder').click();await reopened.waitForFunction(()=>!refreshBusy);
 assert.equal(await reopened.evaluate(()=>new Set(playlist.map(recordingKey)).size),6);
});

test('studio: real 3206-entry import, compact workspace, stable scroll/focus, editing and exact undo',async t=>{
 const page=await open(t,cleanUrl,{editorExpanded:false});await page.setViewportSize({width:1440,height:900});
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-studio.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(alphaCatalog()))});
 await page.waitForFunction(()=>library.length===3206&&!importBusy);
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
 assert.equal(await page.locator('#studioTracks tr').count(),25);assert.equal(await page.evaluate(()=>filterPool().length),2758);
 await page.locator('#studioToggleEnergy').click();await page.locator('#studioList').evaluate(el=>el.scrollTop=250);
 const top=await page.locator('#studioList').evaluate(el=>el.scrollTop),id=await page.evaluate(()=>playlist[8].id);
 await page.locator(`[data-studio-select="${id}"]`).click();assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 await page.locator('#studioLock').selectOption('keep');await page.locator('#studioRating').focus();await page.locator('#studioRating').selectOption('8');assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);assert.equal(await page.evaluate(()=>document.activeElement.id),'studioRating');
 await page.locator('#studioLock').selectOption('keep');assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 await page.locator('#studioLock').selectOption('none');const before=await ids(page);
 await page.locator('#studioDown').click();assert.equal((await ids(page))[9],id);assert.equal(await page.evaluate(()=>studioSelectedId),id);assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 await page.locator('#undoOrder').click();assert.deepEqual(await ids(page),before);assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 await page.evaluate(()=>{studioDrag=new DataTransfer();document.querySelectorAll('#studioTracks tr')[8].dispatchEvent(new DragEvent('dragstart',{bubbles:true,dataTransfer:studioDrag}));});
 assert.equal(await page.evaluate(()=>dragOrigin),8);await page.evaluate(()=>downloadUpdatedHtml());assert.match(await page.locator('#libraryImportMessage').innerText(),/Finish the active operation/);
 await page.evaluate(()=>document.querySelectorAll('#studioTracks tr')[9].dispatchEvent(new DragEvent('drop',{bubbles:true,dataTransfer:studioDrag})));
 assert.equal(await page.evaluate(()=>dragOrigin),null);assert.equal((await ids(page))[9],id);assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);await page.locator('#undoOrder').click();assert.deepEqual(await ids(page),before);
 const frame=await exactSession(page);await page.evaluate(()=>{render();render()});assert.equal(await exactSession(page),frame);
 // A detached/rebuilt row elsewhere must not steal this control's identity.
 await page.locator('#studioLock').selectOption('position');assert.match(await page.locator('#studioProtectionHelp').innerText(),/exact track/);
});

test('studio: laptop and mobile editors stay in the viewport and return keyboard focus without list jumps',async t=>{
 const page=await open(t);
 for(const [width,height] of [[950,800],[1024,800],[1200,800],[390,844]]){
  await page.setViewportSize({width,height});await page.locator('.studio-nav a[href="#studioWorkspace"]').click();
  const id=await page.evaluate(()=>playlist[4].id);await page.locator('#studioList').evaluate(el=>el.scrollTop=150);
  await page.locator(`[data-studio-select="${id}"]`).click();const top=await page.locator('#studioList').evaluate(el=>el.scrollTop);
  const bounds=await page.locator('#studioInspector').boundingBox();assert.ok(bounds.y>=64&&bounds.y+bounds.height<=height);
  await page.locator('#studioLock').selectOption('keep');await page.locator('#studioRating').focus();await page.locator('#studioRating').selectOption('7');assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
  await page.keyboard.press('Escape');assert.ok(!await page.locator('#studioInspector').isVisible());assert.equal(await page.evaluate(()=>document.activeElement.dataset.studioSelect),id);
  await page.locator('#studioOpenEditor').click();assert.equal(await page.evaluate(()=>document.activeElement.id),'studioRating');await page.locator('#studioCloseEditor').click();
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
 await page.locator('#studioConfigure').click();await page.locator('#studioProfile').selectOption('build');assert.equal(await page.evaluate(()=>cfg.profile),'build');await page.keyboard.press('Escape');assert.ok(!await page.locator('#studioDirection').isVisible());await page.locator('#studioConfigure').click();await page.locator('#studioArtistOptions summary').click();await page.keyboard.press('Escape');assert.ok(!await page.locator('#studioDirection').isVisible());
});

test('studio: genuine swap/pin, refresh/restore and session generations retain exact production data',async t=>{
 const page=await open(t);await page.locator('[data-studio-select]').nth(3).click();
 await page.locator('#studioSwap').click();await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();
 assert.ok(await page.evaluate(()=>cfg.pins.length===1));await page.locator('[data-studio-select]').nth(3).click();assert.match(await page.locator('#studioProtectionHelp').innerText(),/pinned/);
 await page.locator('#studioLock').selectOption('keep');assert.ok(await page.evaluate(()=>cfg.pins.length===0&&cfg.locks.some(l=>l.mode==='keep')));
 const kept=await page.evaluate(()=>studioSelectedId),before=await exactSession(page);await page.locator('#refreshOrder').click();await page.waitForFunction(()=>!refreshBusy);assert.ok((await ids(page)).includes(kept));
 await page.locator('#restoreFullSet').click();assert.equal(await exactSession(page),before);
 const path=await save(page,'studio-generation.html'),reopened=await open(t,pathToFileURL(path).href);assert.equal(await exactSession(reopened),before);
 assert.ok(!await reopened.locator('#swapBackdrop').isVisible());assert.ok(await reopened.locator('#studioTracks tr').count());assert.ok(await reopened.evaluate(()=>!document.body.classList.contains('studio-editor-open')));
});

test('studio: failed XML transaction restores selected track, viewport and existing editing state',async t=>{
 const page=await open(t);await page.locator('#studioList').evaluate(el=>el.scrollTop=200);const id=await page.evaluate(()=>playlist[7].id);
 await page.locator(`[data-studio-select="${id}"]`).click();const frame=await exactSession(page),top=await page.locator('#studioList').evaluate(el=>el.scrollTop);
 await page.evaluate(()=>{savedPaint=render;render=()=>{savedPaint();throw Error('synthetic studio paint failure')};});
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-rollback.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(10)))});await page.waitForFunction(()=>!importBusy);
 assert.equal(await exactSession(page),frame);assert.equal(await page.evaluate(()=>studioSelectedId),id);assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 await page.evaluate(()=>{render=savedPaint;});
});

test('studio: all eleven quick profiles preserve frozen recommendations; rating retains library context',async t=>{
 const page=await open(t);const golden=JSON.parse(await readFile(new URL('../fixtures/synthetic/generation-golden.json',import.meta.url)));
 for(const [profile,expected] of Object.entries(golden)){
  await page.locator('#studioProfile').selectOption(profile);assert.deepEqual(await ids(page),expected,profile);
 }
 const id=await page.evaluate(()=>playlist[4].id);await page.locator(`[data-studio-select="${id}"]`).click();
 await page.locator('#studioRating').focus();await page.locator('#studioRating').selectOption('10');
 assert.equal(await page.evaluate(()=>studioSelectedId),id);assert.equal(await page.evaluate(id=>cfg.energyRatings[id],id),10);
 if(!(await ids(page)).includes(id)){assert.match(await page.locator('#studioProtectionHelp').innerText(),/no longer in the running order/);assert.ok(await page.locator('#studioLock').isDisabled());}
});

test('stage2: one real configuration surface, progressive controls, zero influence and reset parity',async t=>{
 const page=await open(t,demoUrl,{configExpanded:false});
 assert.equal(await page.locator('#legacySettings,#studioDuration,#studioStyle,#refreshAll,#profiles input').count(),0);
 assert.equal(await page.locator('#studioProfile option').count(),11);
 for(const width of [1440,1024,390]){await page.setViewportSize({width,height:900});if(width===390)await page.locator('#studioConfigure').click();const heights=await page.locator('#styles button').evaluateAll(nodes=>nodes.map(el=>el.getBoundingClientRect().height));assert.ok(heights.every(h=>h>=40&&h<=60),'Direction controls stay compact at desktop, laptop and mobile widths');if(width===390)await page.keyboard.press('Escape');}await page.setViewportSize({width:1440,height:900});
 assert.ok(!await page.locator('#artistSearch').isVisible());await page.locator('#studioArtistOptions summary').focus();await page.keyboard.press('Enter');
 await page.locator('#artistSearch').fill('Fictional Producer 01');await page.locator('#artistAdd').click();assert.equal(await page.evaluate(()=>cfg.preferredArtists.length),1);
 await page.locator('#influence').evaluate(el=>{el.value='0';el.dispatchEvent(new Event('input',{bubbles:true}));});await page.locator('#featureArtists').uncheck();
 await page.locator('#studioMixOptions summary').click();await page.locator('#interval').evaluate(el=>{el.value='4';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#start').evaluate(el=>{el.value='124';el.dispatchEvent(new Event('input',{bubbles:true}));});await page.locator('#peak').evaluate(el=>{el.value='132';el.dispatchEvent(new Event('input',{bubbles:true}));});
 await page.locator('#studioDiscoverySettings > summary').click();await page.locator('#discoveryMode').selectOption('deep');
 await page.locator('#styles [data-style="explore"]').click();
 assert.deepEqual(await page.evaluate(()=>[cfg.influence,cfg.featureArtists,cfg.interval,cfg.start,cfg.peak,cfg.discovery,cfg.style]),[0,false,4,124,132,'deep','explore']);
 await page.locator('#reset').click();assert.deepEqual(await page.evaluate(()=>[cfg.duration,cfg.profile,cfg.energy,cfg.start,cfg.peak,cfg.interval,cfg.style,cfg.influence,cfg.featureArtists]),[90,'two',9,122,130,3.6,'blend',0,false]);
 await page.locator('#clearArtists').click();await page.locator('#artistSearch').fill('Fictional Missing');await page.locator('#artistAdd').click();await page.locator('#artistProfile select').focus();await page.locator('#artistProfile select').selectOption('tech');assert.equal(await page.evaluate(()=>document.activeElement.dataset.manualArtist),'fictional missing');await page.locator('#artistChips button').focus();await page.keyboard.press('Enter');assert.equal(await page.evaluate(()=>document.activeElement.id),'artistSearch');
 const unique=await page.evaluate(()=>{const ids=[...document.querySelectorAll('[id]')].map(el=>el.id);return new Set(ids).size===ids.length;});assert.ok(unique);
 const before=await exactSession(page),path=await save(page,'stage2-config.html'),reopened=await open(t,pathToFileURL(path).href);assert.equal(await exactSession(reopened),before);
});

test('stage2: all 3206 entries are reachable with bounded pages, real filters, sorts and cards',async t=>{
 const page=await open(t,cleanUrl);await page.locator('#newXmlFile').setInputFiles({name:'synthetic-discovery.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(alphaCatalog()))});await page.waitForFunction(()=>library.length===3206&&!importBusy);
 const before=await exactSession(page),selected=await page.evaluate(()=>studioSelectedId);
 await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();assert.equal(await page.locator('#catalogue tr').count(),50);assert.match(await page.locator('#browserStats').innerText(),/3,206/);
 const count=await page.evaluate(()=>{const ids=new Set();for(let p=1;p<=65;p++){const input=document.getElementById('discoverPage');input.value=p;input.dispatchEvent(new Event('change',{bubbles:true}));document.querySelectorAll('#catalogue [data-discovery-id]').forEach(r=>ids.add(r.dataset.discoveryId));}return ids.size;});assert.equal(count,3206);assert.equal(await page.locator('#catalogue tr').count(),6);assert.ok(await page.locator('#browseMore').isDisabled());
 await page.locator('#findTrack').fill('3206');assert.equal(await page.locator('#catalogue tr').count(),1);
 await page.locator('#discoverClear').click();await page.locator('#discoverAvailability').selectOption('eligible');assert.match(await page.locator('#browserStats').innerText(),/2,758/);
 await page.locator('#discoverAvailability').selectOption('excluded');assert.match(await page.locator('#browserStats').innerText(),/448/);
 await page.locator('#discoverClear').click();await page.locator('#discoverSort').selectOption('bpm');let bpms=await page.locator('#catalogue tr').evaluateAll(rows=>rows.map(r=>Number(r.children[1].textContent.split(' ')[0])));assert.ok(bpms.every((b,i)=>!i||b>=bpms[i-1]));
 await page.locator('#discoverReverse').click();bpms=await page.locator('#catalogue tr').evaluateAll(rows=>rows.map(r=>Number(r.children[1].textContent.split(' ')[0])));assert.ok(bpms.every((b,i)=>!i||b<=bpms[i-1]));
 await page.locator('#discoverGenre').selectOption('Tech House');await page.locator('#discoverMinBpm').fill('124');await page.locator('#discoverMinBpm').dispatchEvent('change');await page.locator('#discoverMaxBpm').fill('128');await page.locator('#discoverMaxBpm').dispatchEvent('change');
 await page.locator('#discoverCards').click();assert.ok(await page.locator('#discoverCardGrid article').count()<=18);assert.equal(await page.locator('#catalogue tr').count(),0);
 await page.locator('#discoverList').click();assert.equal(await page.locator('#discoverGenre').inputValue(),'Tech House');
 await page.locator('#discoverMinBpm').fill('140');await page.locator('#discoverMinBpm').dispatchEvent('change');assert.match(await page.locator('#discoverError').innerText(),/minimum/);
 await page.locator('#discoverClear').click();await page.locator('#findTrack').fill('not-a-fictional-track-zz');assert.equal(await page.locator('#catalogue tr').count(),0);assert.match(await page.locator('#browserStats').innerText(),/No matching/);
 assert.equal(await exactSession(page),before);assert.equal(await page.evaluate(()=>studioSelectedId),selected);
});

test('stage2: discovery uses intelligent add placement and guarded real swap/pin/undo commands',async t=>{
 const page=await open(t);const fixed=await page.evaluate(()=>playlist[3].id);await page.locator(`[data-studio-select="${fixed}"]`).click();await page.locator('#studioLock').selectOption('position');
 const before=await ids(page),candidate=await page.evaluate(()=>library.find(t=>!addEligibility(t)).title);
 await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();await page.locator('#findTrack').fill(candidate);
 assert.ok(await page.locator('#catalogue [data-discover-action="swap"]').first().isDisabled());await page.locator('#catalogue [data-add-track]:not([disabled])').first().click();assert.ok(await page.locator('#addBackdrop').isVisible());
 assert.ok(await page.locator('#addPosition option[value="0"]').isDisabled());
 const expected=await page.evaluate(()=>getPlacementChoices(addCandidate).filter(p=>!insertionIssue(addCandidate,p.index)).slice(0,3).map(p=>String(p.index))),shown=await page.locator('#addPlacements [data-recommended-position]').evaluateAll(nodes=>nodes.map(n=>n.dataset.recommendedPosition));assert.deepEqual(shown,expected);
 await page.locator('#addPosition').selectOption(String(before.length));const added=await page.evaluate(()=>addCandidate.id);await page.locator('#confirmAdd').click();assert.equal((await ids(page)).length,26);assert.equal(await page.evaluate(()=>studioSelectedId),added);assert.equal((await ids(page))[3],fixed);
 await page.locator('#undoOrder').click();assert.deepEqual(await ids(page),before);
 await page.locator(`[data-studio-select="${fixed}"]`).click();await page.locator('#studioLock').selectOption('none');const swapBefore=await ids(page),replacement=await page.evaluate(()=>library.find(t=>!swapEligibility(t,3)).title),undoCount=await page.evaluate(()=>swapUndo.length);
 await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();await page.locator('#findTrack').fill(replacement);const swapId=await page.locator('#catalogue [data-discover-track]:not([disabled])').first().getAttribute('data-discover-track');
 await page.locator('#catalogue [data-discover-track]:not([disabled])').first().click();assert.equal((await ids(page))[3],swapId);assert.equal(await page.evaluate(()=>swapUndo.length),undoCount+1);assert.match(await page.locator('#studioProtectionHelp').innerText(),/pinned/);
 await page.locator('#undoSwap').click();assert.deepEqual(await ids(page),swapBefore);
});

test('stage2: 10000-track browsing, keyboard paging and responsive list/card views stay offline',async t=>{
 const page=await open(t,cleanUrl);await page.locator('#newXmlFile').setInputFiles({name:'synthetic-large.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(10000)))});await page.waitForFunction(()=>library.length===10000&&!importBusy);
 await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();assert.equal(await page.locator('#catalogue tr').count(),50);
 await page.locator('#discoverPage').fill('200');await page.locator('#discoverPage').press('Tab');assert.equal(await page.locator('#catalogue tr').count(),50);assert.ok(await page.locator('#browseMore').isDisabled());
 await page.locator('#findTrack').fill('10000');assert.equal(await page.locator('#catalogue tr').count(),1);
 for(const [width,height] of [[1024,800],[390,844]]){
  await page.setViewportSize({width,height});await page.locator('#discoverClear').click();await page.locator('#discoverCards').click();assert.equal(await page.locator('#discoverCardGrid article').count(),18);
  await page.locator('#browseMore').focus();await page.keyboard.press('Enter');assert.equal(await page.locator('#discoverPage').inputValue(),'2');
  await page.locator('#discoverList').click();assert.equal(await page.locator('#catalogue tr').count(),50);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 }
});

test('stage2: failed XML restore rolls back browse state, query and viewport with the session',async t=>{
 const page=await open(t);await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();await page.locator('#discoverSort').selectOption('title');await page.locator('#discoverReverse').click();await page.locator('#discoverCards').click();await page.locator('#browseMore').click();await page.locator('#discoverViewport').evaluate(el=>el.scrollTop=100);
 const before=await exactSession(page),view=await page.evaluate(()=>JSON.stringify(captureDiscoveryView()));
 await page.evaluate(()=>{originalStage2Paint=render;render=()=>{originalStage2Paint();throw Error('synthetic discovery render failure')};});
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-failed.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(makeCatalog(10)))});await page.waitForFunction(()=>!importBusy);
 assert.equal(await exactSession(page),before);assert.equal(await page.evaluate(()=>JSON.stringify(captureDiscoveryView())),view);await page.evaluate(()=>{render=originalStage2Paint;});
});

test('stage3: exact positioning and real distinct histories preserve selected identity and scroll',async t=>{
 const page=await open(t,demoUrl,{editorExpanded:false});await page.setViewportSize({width:1440,height:900});
 await page.locator('#studioList').evaluate(el=>el.scrollTop=180);
 const original=await ids(page),id=original[6];await page.locator(`[data-studio-select="${id}"]`).click();
 const top=await page.locator('#studioList').evaluate(el=>el.scrollTop);
 await page.locator('#studioPosition').focus();await page.locator('#studioPosition').selectOption('3');assert.equal(await page.evaluate(()=>document.activeElement.id),'studioPosition');const expected=[...original];expected.splice(3,0,expected.splice(6,1)[0]);
 assert.deepEqual(await ids(page),expected);assert.equal(await page.evaluate(()=>studioSelectedId),id);assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 assert.equal(await page.evaluate(()=>moveAssist.id),id);assert.ok(await page.locator('#moveAssist').isVisible());
 await page.locator('#undoOrder').click();assert.deepEqual(await ids(page),original);assert.equal(await page.locator('#studioList').evaluate(el=>el.scrollTop),top);
 await page.locator('#studioLock').selectOption('position');assert.ok(await page.locator('#studioPosition').isDisabled());
 const locked=await exactSession(page);await page.locator('#studioUp').click();assert.equal(await exactSession(page),locked);assert.match(await page.locator('#libraryImportMessage').innerText(),/cancelled|fixed|locked/i);
 await page.locator('#studioLock').selectOption('keep');assert.ok(await page.locator('#studioPosition').isEnabled());
 await page.locator('#studioSetTools summary').focus();await page.keyboard.press('Enter');assert.match(await page.locator('#studioHistoryGuide').innerText(),/Undo edit.*Undo swap.*Restore previous set/);
 assert.equal(await page.locator('#studioWorkspace #undoOrder,#studioWorkspace #undoSwap,#studioWorkspace #clearOrder,#studioWorkspace #clearSwaps,#studioWorkspace #clearSongLocks').count(),5);
 assert.equal(await page.locator('#studioUndoEdit,#studioUndoSwap').count(),0);
});

test('stage3: neighboring suggestions and anchored rebuild restore exact history after saved reopening',async t=>{
 const page=await open(t);await page.setViewportSize({width:1440,height:900});const initial=await ids(page);
 await page.locator(`[data-studio-select="${initial[0]}"]`).click();await page.locator('#studioPosition').selectOption('4');
 await page.locator('#suggestMoveNeighbors').click();assert.equal(await page.locator('.move-neighbor').count(),2);
 const metrics=await page.evaluate(()=>neighborCandidates(moveAssist.index-1).map(({track,metric})=>({id:track.id,reason:swapReason(track,moveAssist.index-1,metric)})));
 for(const item of metrics)assert.match(await page.locator(`[data-move-swap-id="${item.id}"]`).first().locator('..').innerText(),new RegExp(item.reason.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
 const candidate=page.locator('[data-move-swap-id]').first(),neighborId=await candidate.getAttribute('data-move-swap-id');await candidate.click();assert.equal(await page.evaluate(()=>document.activeElement.id),'suggestMoveNeighbors');
 assert.equal((await ids(page))[4],initial[0]);assert.ok(await page.evaluate(id=>pinSnapshot().some(p=>p.id===id),neighborId));
 const before=await exactSession(page);page.once('dialog',dialog=>dialog.accept());await page.locator('#reflowAroundMoved').click();assert.equal((await ids(page))[4],initial[0]);
 const rebuilt=await exactSession(page);assert.ok(await page.locator('#restoreReflow').isVisible());
 const reopened=await open(t,pathToFileURL(await save(page,'studio-stage3-rebuild.html')).href);await reopened.setViewportSize({width:1440,height:900});assert.equal(await exactSession(reopened),rebuilt);
 await reopened.locator('#restoreReflow').click();assert.equal(await exactSession(reopened),before);
});

test('stage3: original pin, clear, unlock, automatic-order and distinct undo commands work in Studio',async t=>{
 const page=await open(t);await page.setViewportSize({width:1440,height:900});const before=await ids(page),id=before[2];
 await page.locator(`[data-studio-select="${id}"]`).click();await page.locator('#studioSwap').click();await page.locator('#swapResults [data-use-track]:not([disabled])').first().click();const pinned=await ids(page);assert.equal(await page.evaluate(()=>studioSelectedId),pinned[2]);
 await page.locator('#studioUnpin').click();assert.equal(await page.evaluate(()=>cfg.pins.length),0);await page.locator('#undoSwap').click();assert.deepEqual(await ids(page),pinned);
 assert.ok(await page.evaluate(()=>cfg.pins.length===1));await page.locator('#clearSwaps').click();assert.equal(await page.evaluate(()=>cfg.pins.length),0);
 await page.locator('#undoSwap').click();assert.deepEqual(await ids(page),pinned);assert.equal(await page.evaluate(()=>cfg.pins.length),1);
 await page.locator('#undoSwap').click();assert.deepEqual(await ids(page),before);assert.equal(await page.evaluate(()=>studioSelectedId),id);
 await page.locator(`[data-studio-select="${id}"]`).click();await page.locator('#studioLock').selectOption('keep');
 page.once('dialog',dialog=>dialog.accept());await page.locator('#clearSongLocks').click();assert.equal(await page.evaluate(()=>cfg.locks.length+cfg.pins.length),0);
 await page.locator('#studioPosition').selectOption('4');const manual=await ids(page);assert.ok(await page.evaluate(()=>Array.isArray(cfg.manualOrder)));
 page.once('dialog',dialog=>dialog.accept());await page.locator('#clearOrder').click();assert.equal(await page.evaluate(()=>cfg.manualOrder),null);
 await page.locator('#undoOrder').click();assert.deepEqual(await ids(page),manual);
});

test('stage3: real Insights warning and transition actions select exact tracks without scoring writes',async t=>{
 const page=await open(t,cleanUrl);const tracks=makeCatalog(3206);tracks[13].bpm=134;tracks[3].title='Synthetic 夜 <星> & \"mix\"';
 await page.locator('#newXmlFile').setInputFiles({name:'synthetic-insights.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});await page.waitForFunction(()=>library.length===3206&&!importBusy);
 await page.evaluate(()=>{cfg.manualOrder=['1','14','4','7','10','13'];cfg.energyRatings={'4':1};cfg.preferredArtists=['Fictional Producer 01'];cfg.influence=0;updateAndRender();setSongLock('14','position');});
 const before=await exactSession(page),data=await page.evaluate(()=>setInsightData().warnings);
 await page.locator('.studio-nav a[href="#studioInsights"]').click();assert.equal(await page.locator('#studioInsightRows tr').count(),6);assert.ok((await page.locator('#studioInsightRows').innerText()).includes(tracks[3].title));assert.equal(await page.locator('.insight-warning').count(),data.length);
 assert.match(await page.locator('#studioArtistInsight').innerText(),/0% sound influence.*1 selected tracks credit a preferred artist/);assert.equal(await page.locator('#studioBpmChart polyline').count(),2);
 assert.equal(await exactSession(page),before);assert.ok(await page.locator('[data-insight-swap="14"]').isDisabled());
 await page.locator('.insight-warning [data-insight-track="4"]').first().click();assert.equal(await page.evaluate(()=>studioSelectedId),'4');assert.equal(await page.evaluate(()=>document.activeElement.id),'studioRating');assert.equal(await exactSession(page),before);
 await page.locator('.studio-nav a[href="#studioInsights"]').click();await page.locator('[data-insight-swap="1"]').click();assert.equal(await page.evaluate(()=>swapSlot),0);assert.ok(await page.locator('#swapBackdrop').isVisible());await page.locator('#closeSwap').click();assert.equal(await exactSession(page),before);
 await page.locator('.studio-nav a[href="#studioInsights"]').click();await page.locator('#studioInsightArtists').click();assert.ok(await page.locator('#artistSearch').isVisible());assert.equal(await page.evaluate(()=>document.activeElement.id),'artistSearch');
});

test('stage3: Studio CSV and Copy setlist use the actual ordered export and fail clearly',async t=>{
 const page=await open(t);await page.setViewportSize({width:1440,height:900});const original=await ids(page);await page.locator(`[data-studio-select="${original[0]}"]`).click();await page.locator('#studioPosition').selectOption('4');
 const expected=await page.evaluate(()=>csv()),download=page.waitForEvent('download');await page.locator('#download').click();const path=join(temp,'stage3-setlist.csv');await (await download).saveAs(path);assert.equal((await readFile(path,'utf8')).replace(/^\uFEFF/,''),expected);
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async text=>{window.copiedSetlist=text;}}}));await page.locator('#copy').click();assert.equal(await page.evaluate(()=>window.copiedSetlist),expected);
 await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async()=>{throw Error('synthetic denied');}}}));await page.locator('#copy').click();assert.match(await page.locator('#notify').innerText(),/Clipboard unavailable.*CSV/);
});

test('stage3: responsive arrangement, warning navigation and failed import retain exact workspace state',async t=>{
 const page=await open(t);const first=(await ids(page))[0];
 for(const width of [1024,390]){
  await page.setViewportSize({width,height:900});await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator(`[data-studio-select="${first}"]`).click();
  if(!await page.locator('#studioArrangement').evaluate(el=>el.open))await page.locator('#studioArrangement summary').click();await page.locator('#studioAnchorSelected').click();await page.locator('#suggestMoveNeighbors').click();assert.ok(await page.locator('#moveAssist').isVisible());
  const rect=await page.locator('#studioInspector').boundingBox(),close=await page.locator('#studioCloseEditor').boundingBox();assert.ok(rect.y>=64&&rect.y+rect.height<=900);assert.ok(close.y>=rect.y&&close.y+close.height<=rect.y+rect.height,'Close stays reachable in a scrolled arrangement drawer');if(width===390)assert.ok((await page.locator('#studioAnchorSelected').boundingBox()).height>=44);
  await page.keyboard.press('Escape');assert.ok(!await page.locator('#studioInspector').isVisible());
  await page.locator('.studio-nav a[href="#studioInsights"]').click();await page.locator(`[data-insight-track="${first}"]`).last().click();assert.ok(await page.locator('#studioInspector').isVisible());assert.equal(await page.evaluate(()=>document.activeElement.id),'studioRating');await page.keyboard.press('Escape');
 }
 await page.setViewportSize({width:1440,height:900});await page.locator(`[data-studio-select="${first}"]`).click();
 await page.locator('#studioInspector').evaluate(el=>el.scrollTop=200);const before=await exactSession(page),view=await page.evaluate(()=>captureStudioView());
 await page.evaluate(()=>{originalStage3Render=render;render=()=>{originalStage3Render();throw Error('synthetic stage3 paint failure');};});
 await page.locator('#newXmlFile').setInputFiles(fixture('local.xml'));await page.waitForFunction(()=>!importBusy&&document.getElementById('libraryImportMessage').textContent.includes('paint failure'));
 assert.equal(await exactSession(page),before);assert.deepEqual(await page.evaluate(()=>({id:studioSelectedId,arrangementOpen:document.getElementById('studioArrangement').open,inspectorScroll:document.getElementById('studioInspector').scrollTop})),{id:view.id,arrangementOpen:view.arrangementOpen,inspectorScroll:view.inspectorScroll});
 await page.evaluate(()=>render=originalStage3Render);
});

test('hotfix: replacement suggestions fill distinct families and manual search retains guarded individual records',async t=>{
 const page=await open(t,cleanUrl);await importReplacementFixture(page,3206);const before=await exactSession(page);
 await page.locator('#studioSwap').click();const buttons=page.locator('#swapResults [data-use-track]');assert.equal(await buttons.count(),12);
 const suggested=await buttons.evaluateAll(nodes=>nodes.map(n=>n.dataset.useTrack));
 assert.ok(suggested.includes('22'));assert.ok(!suggested.some(id=>Number(id)>=7&&Number(id)<22));
 assert.equal(await page.evaluate(ids=>new Set(ids.map(id=>recordingKey(library.find(t=>String(t.id)===id)))).size,suggested),12);
 assert.ok(await page.evaluate(ids=>ids.every(id=>recordingKey(library.find(t=>String(t.id)===id))!==recordingKey(playlist[1])),suggested));
 await page.locator('[data-swap-tab="manual"]').click();await page.locator('#swapSearch').fill('Synthetic Current Signal');assert.equal(await buttons.count(),4);assert.equal(await page.locator('#swapResults [data-use-track]:not([disabled])').count(),0);
 for(const id of ['4','5','6'])assert.match(await page.locator(`[data-use-track="${id}"]`).getAttribute('title'),/Equivalent recording already at this position/);
 await page.locator('#swapSearch').fill('Synthetic Candidate Beam');assert.equal(await buttons.count(),24);
 await page.locator('[data-use-track="7"]').click();assert.deepEqual(await ids(page),['1','7','3']);assert.ok(await page.evaluate(()=>cfg.pins.some(p=>p.id==='7'&&p.slot===1)));
 await page.locator('#undoSwap').click();assert.equal(await exactSession(page),before);assert.equal(await page.evaluate(()=>library.length),3206);
});

test('hotfix: before and after suggestions are unique per slot and update eligibility after a neighbor is used',async t=>{
 const page=await open(t,cleanUrl);await importReplacementFixture(page);await page.setViewportSize({width:1440,height:900});
 await page.locator('#studioArrangement summary').click();await page.locator('#studioAnchorSelected').click();await page.locator('#suggestMoveNeighbors').click();
 for(const side of [0,1]){
  const suggested=await page.locator('.move-neighbor').nth(side).locator('[data-move-swap-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.moveSwapId));assert.equal(suggested.length,3);
  assert.equal(await page.evaluate(ids=>new Set(ids.map(id=>recordingKey(library.find(t=>String(t.id)===id)))).size,suggested),3);
  assert.ok(!suggested.some(id=>['4','5','6','33','34'].includes(id)));
 }
 const before=await ids(page);await page.locator('.move-neighbor').first().locator('[data-move-swap-id="22"]').click();assert.deepEqual(await ids(page),['22','2','3']);
 const remaining=await page.locator('.move-neighbor').nth(1).locator('[data-move-swap-id]').evaluateAll(nodes=>nodes.map(n=>n.dataset.moveSwapId));
 assert.equal(remaining.length,3);assert.ok(await page.evaluate(ids=>ids.every(id=>recordingKey(library.find(t=>String(t.id)===id))!==recordingKey(library.find(t=>t.id==='22'))),remaining));
 const committed=await exactSession(page);await page.evaluate(()=>changePin(2,'7'));assert.equal(await exactSession(page),committed);
 await page.locator('#undoSwap').click();assert.deepEqual(await ids(page),before);assert.equal(await page.evaluate(()=>cfg.pins.length),0);
});

test('hotfix: Discover keeps all copies in list and cards while Add and Replace share current-family protection',async t=>{
 const page=await open(t,cleanUrl);await importReplacementFixture(page);const before=await exactSession(page);
 await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();await page.locator('#findTrack').fill('Synthetic Current Signal');assert.equal(await page.locator('#catalogue tr').count(),4);
 assert.equal(await page.locator('#catalogue [data-discover-track]:not([disabled]),#catalogue [data-add-track]:not([disabled])').count(),0);
 await page.locator('#discoverCards').click();assert.equal(await page.locator('#discoverCardGrid article').count(),4);assert.equal(await page.locator('#discoverCardGrid [data-discover-track]:not([disabled]),#discoverCardGrid [data-add-track]:not([disabled])').count(),0);
 await page.locator('#findTrack').fill('Synthetic Candidate Beam');await page.locator('#discoverList').click();assert.equal(await page.locator('#catalogue tr').count(),24);assert.ok(await page.locator('[data-discover-track="7"]').isEnabled());assert.ok(await page.locator('[data-discover-track="22"]').isEnabled());
 await page.locator('[data-discover-track="22"]').click();assert.deepEqual(await ids(page),['1','22','3']);assert.ok(await page.evaluate(()=>cfg.pins.some(p=>p.id==='22')));
 await page.locator('#studioLock').selectOption('none');
 await page.locator('.studio-nav a[href="#legacyDiscovery"]').click();assert.equal(await page.locator('#catalogue tr').count(),24);
 for(const id of ['7','8','22']){assert.ok(await page.locator(`[data-discover-track="${id}"]`).isDisabled());assert.ok(await page.locator(`[data-add-track="${id}"]`).isDisabled());}
 assert.ok(await page.locator('[data-discover-track="23"]').isEnabled());assert.ok(await page.locator('[data-discover-track="25"]').isEnabled());
 await page.locator('#discoverCards').click();assert.equal(await page.locator('#discoverCardGrid article').count(),18);assert.ok(await page.locator('#discoverCardGrid [data-discover-track="7"]').isDisabled());
 await page.locator('.studio-nav a[href="#studioWorkspace"]').click();await page.locator('#undoSwap').click();assert.equal(await exactSession(page),before);
 assert.deepEqual(await page.evaluate(()=>library.map(t=>t.id)),replacementCatalog().map(t=>t.id));
});

test('hotfix: XML with repeated identical or conflicting TrackIDs is rejected atomically, never silently deduplicated',async t=>{
 const page=await open(t,cleanUrl);await importReplacementFixture(page);const before=await exactSession(page),catalog=await page.evaluate(()=>JSON.stringify({library,libraryInfo}));
 for(const conflicting of [false,true]){
  const tracks=makeCatalog(2);tracks.push({...tracks[0],...(conflicting?{title:'Synthetic Conflicting Identity'}:{})});
  await page.locator('#newXmlFile').setInputFiles({name:'synthetic-duplicate-ids.xml',mimeType:'text/xml',buffer:Buffer.from(toXml(tracks))});
  await page.waitForFunction(()=>!importBusy&&document.getElementById('libraryImportMessage').classList.contains('error'));
  assert.match(await page.locator('#libraryImportMessage').innerText(),/duplicate.*TrackID|TrackID.*duplicate/i);assert.equal(await exactSession(page),before);assert.equal(await page.evaluate(()=>JSON.stringify({library,libraryInfo})),catalog);
 }
});

