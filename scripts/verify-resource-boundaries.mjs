import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {pathToFileURL} from 'node:url';
import {chromium, firefox, webkit} from 'playwright';
import {build} from './build-offline.mjs';

const engine = process.env.DJ_RESOURCE_ENGINE || 'chromium';
const engines = {chromium, firefox, webkit};
assert.ok(Object.hasOwn(engines, engine), 'Choose chromium, firefox or webkit');
const html = process.env.DJ_RESOURCE_HTML ? pathToFileURL(process.env.DJ_RESOURCE_HTML) : await build();
const htmlSha256 = createHash('sha256').update(await readFile(html)).digest('hex');
if (process.env.DJ_RESOURCE_HTML_SHA256) assert.equal(htmlSha256, process.env.DJ_RESOURCE_HTML_SHA256);

const cases = [
 {name:'track-at-limit', tracks:100000, expected:100000},
 {name:'track-over-limit', tracks:100001, error:'structure is too large'},
 {name:'elements-at-limit', elements:1000000, expected:1},
 {name:'elements-over-limit', elements:1000001, error:'structure is too large'},
 {name:'depth-at-limit', depth:64, expected:1},
 {name:'depth-over-limit', depth:65, error:'nesting exceeds 64'},
 {name:'malformed', malformed:true, error:'XML is malformed'},
 {name:'dtd-denied', declaration:true, error:'DTD and entity declarations are not accepted'},
];

// A fresh browser per input keeps prior DOMs, caches and renderer heaps out of the observation.
for (const probe of cases) {
 const browser = await engines[engine].launch();
 try {
  const context = await browser.newContext();
  const outbound = [];
  await context.route(/^https?:\/\//, route => {
   outbound.push(route.request().url());
   return route.abort();
  });
  const page = await context.newPage();
  await page.goto(html.href);
  const result = await page.evaluate(({tracks=1, elements, depth, malformed, declaration}) => {
   const head = '<DJ_PLAYLISTS><COLLECTION Entries="' + tracks + '">';
   let xml = head + Array.from({length:tracks}, (_, index) =>
    '<TRACK TrackID="' + (index + 1) + '" Name="Synthetic resource case"/>').join('') + '</COLLECTION>';
   if (elements) xml += '<NODE/>'.repeat(elements - tracks - 2);
   if (depth) xml += '<NODE>'.repeat(depth) + '</NODE>'.repeat(depth);
   if (declaration) xml = '<!DOCTYPE DJ_PLAYLISTS>' + xml;
   xml += malformed ? '</DIFFERENT>' : '</DJ_PLAYLISTS>';
   const utf8Bytes = new TextEncoder().encode(xml).length;
   const start = performance.now();
   let parsedTracks = null, error = null;
   try { parsedTracks = extractRekordboxXML(xml).length; }
   catch (failure) { error = failure.message; }
   return {utf8Bytes, utf16Units:xml.length, parsedTracks, error, parseMs:Math.round(performance.now()-start)};
  }, probe);
  assert.deepEqual(outbound, []);
  console.log(JSON.stringify({name:probe.name,engine,browser:browser.version(),htmlSha256,...result}));
  if (probe.error) assert.ok(result.error?.includes(probe.error));
  else {
   assert.equal(result.error,null);
   assert.equal(result.parsedTracks,probe.expected);
  }
 } finally { await browser.close(); }
}

const browser = await engines[engine].launch();
try {
 const context = await browser.newContext();
 const outbound = [];
 await context.route(/^https?:\/\//, route => {
  outbound.push(route.request().url());
  return route.abort();
 });
 const page = await context.newPage();
 await page.goto(html.href);
 await page.waitForFunction(() => document.body.dataset.recoveryReady === 'true');
 const exactPayload = () => page.evaluate(() => JSON.stringify(payloadFromSession()));
 await page.locator('.application-nav [data-application-screen="home"]').click();
 await page.locator('[data-home-task="homeImportDialog"]').click();
 await page.locator('#xmlImportMode').selectOption('new');
 await page.locator('#newXmlFile').setInputFiles({
  name:'r01-seed.xml',mimeType:'text/xml',
  buffer:Buffer.from('<DJ_PLAYLISTS><COLLECTION Entries="1"><TRACK TrackID="1" Name="Synthetic seeded track" AverageBpm="126"/></COLLECTION></DJ_PLAYLISTS>'),
 });
 await page.waitForFunction(() => !importBusy && libraryInfo.name === 'r01-seed.xml');
 const before = await exactPayload();

 const oversized = Buffer.from('é'.repeat(22500001));
 for (const [selector, name, message] of [
  ['#newXmlFile','oversize.xml','XML exceeds the 45 MB limit'],
  ['#oldHtmlFile','oversize.html','HTML exceeds 45 MB'],
 ]) {
  await page.locator(selector).setInputFiles({name,mimeType:'application/octet-stream',buffer:oversized});
  await page.waitForFunction(message => !importBusy && document.querySelector('#libraryImportMessage').textContent.includes(message),message);
  assert.equal(await exactPayload(),before);
  console.log(JSON.stringify({name,engine,browser:browser.version(),htmlSha256,
   utf8Bytes:oversized.length,utf16Units:22500001,rollbackExact:true,message}));
 }
 assert.deepEqual(outbound, []);
} finally { await browser.close(); }
