import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdtemp, readFile, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import test from 'node:test';
import {chromium, firefox, webkit} from 'playwright';

test('P01 opens synthetic XML offline, preserves Original, and rejects malformed replacements', async t => {
 const directory = await mkdtemp(join(tmpdir(), 'p01-test-'));
 t.after(() => rm(directory, {force: true, recursive: true}));
 const prototype = new URL('../../prototypes/playlist-preview/', import.meta.url);
 const html = join(directory, 'preview.html');
 execFileSync(process.execPath, [new URL('build.mjs', prototype).pathname, html]);
 const xml = await readFile(new URL('synthetic-playlists.fixture.txt', prototype), 'utf8');
 const engine = process.env.DJ_P01_ENGINE || 'chromium';
 const browser = await {chromium, firefox, webkit}[engine].launch();
 t.after(() => browser.close());
 const context = await browser.newContext({offline: engine !== 'webkit'});
 const outbound = [], failures = [];
 await context.route(/^https?:\/\//, route => { outbound.push(route.request().url()); return route.abort(); });
 const page = await context.newPage();
 page.on('pageerror', error => failures.push(error.message));
 await page.goto(pathToFileURL(html).href);
 const source = page.locator('#source');
 const importXml = value => source.setInputFiles({name: 'synthetic.xml', mimeType: 'application/xml', buffer: Buffer.from(value)});
 await importXml(xml);
 const rows = id => page.locator(id+' tr').evaluateAll(items => items.map(row=>({
  occurrenceId: row.dataset.occurrenceId,
  cells: [...row.cells].slice(0, 4).map(cell => cell.textContent)
 })));
 await page.waitForFunction(() => document.querySelector('#originalRows').rows.length === 5 && document.querySelector('#revisionDigest').textContent.length === 64);
 const digest = await page.locator('#sourceDigest').textContent();
 assert.equal(digest, createHash('sha256').update(xml).digest('hex'));
 const savedHash = await page.locator('#revisionDigest').textContent();
 const original = await rows('#originalRows');
 assert.deepEqual(original.map(r => r.cells[1]), ['8', '7', '8', '999', '007']);
 assert.deepEqual(original.map(r => r.cells[2]), ['resolved','resolved','resolved','missing','missing']);
 assert.equal(new Set(original.map(r => r.occurrenceId)).size, 5);
 assert.deepEqual(await rows('#revisionRows'), original);
 await page.getByRole('button', {name:'Move down revision row 1', exact:true}).click();
 const firstEdit = await rows('#revisionRows');
 assert.deepEqual(firstEdit.map(r=>r.occurrenceId), [1,0,2,3,4].map(index=>original[index].occurrenceId));
 await page.waitForFunction(previous => document.querySelector('#revisionDigest').textContent.length === 64 && document.querySelector('#revisionDigest').textContent !== previous, savedHash);
 await page.getByRole('button',{name:'Remove revision row 2',exact:true}).click();
 assert.equal((await rows('#revisionRows')).length, 4);
 assert.deepEqual(await rows('#originalRows'),original);
 await page.locator('#undo').click();
 assert.deepEqual(await rows('#revisionRows'),firstEdit);
 await page.locator('#undo').click();
 assert.deepEqual(await rows('#revisionRows'),original);
 await page.waitForFunction(expected => document.querySelector('#revisionDigest').textContent === expected,savedHash);
 const negatives = [
  xml.replace('Entries="4"','Entries="04a"'), xml.replace('Count="2"','Count="3"'),
  xml.replace('KeyType="0"','KeyType="7"'), xml.replace('TrackID="10"','TrackID="9"'),
  xml.replace('<TRACK Key="999"/>','<UNKNOWN Key="999"/>'), xml.replace('Version="1.0.0"','Version="2.0.0"'),
  xml.replace('<DJ_PLAYLISTS','<!DOCTYPE DJ_PLAYLISTS><DJ_PLAYLISTS'), xml.replace('</DJ_PLAYLISTS>','</BROKEN>')
 ];
 for (const bad of negatives) {
  await importXml(bad);
  await page.waitForFunction(() => document.querySelector('#status').textContent.startsWith('XML not opened.'));
  assert.deepEqual(await rows('#originalRows'),original);
  assert.equal(await page.locator('#sourceDigest').textContent(),digest);
  assert.equal(await page.locator('#revisionDigest').textContent(),savedHash);
 }
 const selector = page.locator('#playlist');
 assert.deepEqual(await selector.locator('option').allTextContents(),['ROOT / Synthetic House / Exact ID Order','ROOT / Synthetic House / Empty','ROOT / Exact Location Order']);
 await selector.selectOption('1');
 assert.equal((await rows('#originalRows')).length,0);
 await selector.selectOption('2');
 const locations = await rows('#originalRows');
 assert.deepEqual(locations.map(row=>row.cells.slice(1,3)),[['Local reference hidden','resolved'],['Local reference hidden','resolved'],['Local reference hidden','ambiguous'],['Local reference hidden','missing']]);
 await page.locator('#showBindings').check();
 assert.match((await rows('#originalRows'))[0].cells[1], /%C3%89cho%20Remix/);
 const many='<TRACK Key="8"/>'.repeat(101);
 await importXml(xml.replace('Entries="5"','Entries="101"').replace(/<TRACK Key="8"\/><TRACK Key="7"\/><TRACK Key="8"\/><TRACK Key="999"\/><TRACK Key="007"\/>/,many));
 await page.waitForFunction(()=>document.querySelector('#status').textContent.includes('Exact ID Order loaded'));
 await page.locator('#next').click();
 assert.equal((await rows('#originalRows')).length,1);
 await page.getByRole('button',{name:'Remove revision row 101',exact:true}).click();
 assert.equal((await rows('#revisionRows')).length,0);
 assert.equal((await rows('#originalRows')).length,1);
 await page.locator('#undo').click();
 assert.deepEqual(await rows('#revisionRows'),await rows('#originalRows'));
 await page.locator('#clear').click();
 assert.equal((await rows('#originalRows')).length,0);
 assert.equal(await page.locator('#sourceDigest').textContent(),'—');
 assert.equal(await page.locator('#showBindings').isChecked(),false);
 assert.deepEqual(outbound,[]);
 assert.deepEqual(failures,[]);
 console.log(JSON.stringify({engine,version:browser.version(),sourceDigest:digest,revisionDigest:savedHash,negativeFixtures:negatives.length,originalBytesUnchanged:true,zeroOutbound:true}));
});

test('P01 protects an edited revision across replacement, switching, reset and cancellation',async t=>{
 const directory=await mkdtemp(join(tmpdir(),'p01-lifecycle-'));
 t.after(()=>rm(directory,{force:true,recursive:true}));
 const prototype=new URL('../../prototypes/playlist-preview/',import.meta.url), html=join(directory,'preview.html');
 execFileSync(process.execPath,[new URL('build.mjs',prototype).pathname,html]);
 const xml=await readFile(new URL('synthetic-playlists.fixture.txt',prototype),'utf8');
 const engine=process.env.DJ_P01_ENGINE||'chromium', browser=await {chromium,firefox,webkit}[engine].launch();
 t.after(()=>browser.close());
 const context=await browser.newContext({offline:engine!=='webkit'}), page=await context.newPage();
 const outbound=[];
 await context.route(/^https?:\/\//,route=>{outbound.push(route.request().url());return route.abort();});
 await page.goto(pathToFileURL(html).href);
 const put=text=>page.locator('#source').setInputFiles({name:'synthetic.xml',mimeType:'text/xml',buffer:Buffer.from(text)});
 const captured=()=>page.evaluate(async()=>({source:snapshot?.sourceSha256,bytes:sourceBytes&&await digest(sourceBytes),rev:revision&&await revision.checksum(),ids:revision?.entries().map(row=>row.occurrenceId),picker:document.querySelector('#playlist').value}));
 await put(xml);
 await page.waitForFunction(()=>Boolean(revision));
 await page.getByRole('button',{name:'Move down revision row 1',exact:true}).click();
 const edited=await captured();
 assert.equal(edited.source,edited.bytes);
 await page.locator('#playlist').selectOption('1');
 assert.ok(await page.locator('#discardDialog').isVisible());
 await page.getByRole('button',{name:'Keep revision'}).click();
 assert.deepEqual(await captured(),edited);
 await page.locator('#reset').click();
 await page.keyboard.press('Escape');
 assert.deepEqual(await captured(),edited);
 await put(xml.replace('Synthetic House','Synthetic Second Folder'));
 await page.locator('#discardDialog').waitFor();
 await page.getByRole('button',{name:'Keep revision'}).click();
 assert.deepEqual(await captured(),edited);
 // Delay acceptance after the bytes have been checked and cancel the operation
 // while the read is still tentative. Late completion must not open a dialog.
 await page.evaluate(()=>{
  const parse=parsePlaylistSnapshot;
  parsePlaylistSnapshot=async input=>{const model=await parse(input);await new Promise(resolve=>window.releaseFixture=resolve);return model;};
 });
 await put(xml);
 await page.waitForFunction(()=>typeof window.releaseFixture==='function');
 await page.locator('#cancelSource').click();
 await page.evaluate(()=>window.releaseFixture());
 assert.deepEqual(await captured(),edited);
 assert.equal(await page.locator('#discardDialog').isVisible(),false);
 await page.locator('#playlist').selectOption('1');
 await page.getByRole('button',{name:'Discard edits'}).click();
 await page.waitForFunction(()=>playlistIndex===1);
 assert.equal((await captured()).ids.length,0);
 assert.deepEqual(outbound,[]);
 console.log(JSON.stringify({engine,immutableSourceBytes:edited.source,editedDigest:edited.rev,exactOnCancelledReplacement:true,zeroOutbound:true}));
});
