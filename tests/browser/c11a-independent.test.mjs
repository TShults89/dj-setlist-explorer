import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium, firefox, webkit } from 'playwright';
import { build } from '../../scripts/build-offline.mjs';

const engine=process.env.DJ_C11_ENGINE||'chromium';
const evidence=process.env.DJ_C11_OUTPUT;
const sha=bytes=>createHash('sha256').update(bytes).digest('hex');
let browser,html,digest,offline=true;
before(async()=>{
 html=process.env.DJ_C11_HTML?pathToFileURL(process.env.DJ_C11_HTML):await build();
 digest=sha(await readFile(html));
 if(process.env.DJ_C11_HTML_SHA256)assert.equal(digest,process.env.DJ_C11_HTML_SHA256);
 if(evidence)await mkdir(evidence,{recursive:true});
 browser=await {chromium,firefox,webkit}[engine].launch({
  executablePath:engine==='chromium'?process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH:undefined
 });
 if(engine==='webkit'){
  const probe=await browser.newContext({offline:true});
  await probe.route(/^https?:\/\//,route=>route.abort());
  try{await (await probe.newPage()).goto(html.href);}catch{offline=false;}
  finally{await probe.close();}
 }
 console.log(JSON.stringify({engine,browser:browser.version(),htmlSha256:digest,offline,blockAndAssertNoHttp:true}));
});
after(()=>browser?.close());

function tracks(count, overrides={}) {
  return Array.from({length: count}, (_, slot) => {
    const id = slot + 1;
    return {
      TrackID: String(id), Name: 'Synthetic C11 Track ' + String(id).padStart(3, '0'),
      Artist: 'Fictional C11 Producer', Genre: 'Tech House', AverageBpm: 126, Tonality: '8A',
      TotalTime: 300, Kind: 'MP3 File', Size: 1000000, BitRate: 320,
      Label: 'Fictional C11 Label', Location: 'file://localhost/synthetic/c11-' + id + '.mp3',
      ...overrides[id],
    };
  });
}
function xml(rows) {
  const escape = value => String(value).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  const entries = rows.map(track => '<TRACK ' + Object.entries(track)
    .filter(([,v]) => v !== undefined).map(([key,value]) => key + '="' + escape(value) + '"')
    .join(' ') + '/>');
  return '<?xml version="1.0"?><DJ_PLAYLISTS Version="1.0.0"><COLLECTION Entries="' + rows.length + '">' +
    entries.join('') + '</COLLECTION></DJ_PLAYLISTS>';
}

async function open(t) {
  const context = await browser.newContext({offline, viewport:{width:1320,height:1050}});
  const requests = [], errors = [];
  await context.route(/^https?:\/\//, route => {
    requests.push(route.request().url());
    return route.abort();
  });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', dialog => dialog.type() === 'beforeunload' ? dialog.accept() : dialog.dismiss());
  t.after(async () => {
    await context.close();
    assert.deepEqual(requests, [], 'application makes no outbound requests');
    assert.deepEqual(errors, [], 'application has no page errors');
  });
  await page.goto(html.href);
  await page.waitForFunction(() => document.body.dataset.sessionReady === 'true' &&
    document.body.dataset.recoveryReady === 'true');
  return {page, context, requests, errors};
}
const nav = (page, screen) => page.locator('.application-nav [data-application-screen="' + screen + '"]').click();
const close = (page, id) => page.locator('#'+id+' [data-editor-close]').click();
const order = page => page.evaluate(() => playlist.map(track => String(track.id)));

async function importXML(page, name, catalog, mode) {
  await nav(page, 'home');
  await page.locator('[data-home-task="homeImportDialog"]').click();
  await page.locator('#xmlImportMode').selectOption(mode);
  const contents = xml(catalog);
  if(evidence)await writeFile(join(evidence,name), contents);
  await page.locator('#homeImportDialog #newXmlFile').setInputFiles({
    name, mimeType:'text/xml', buffer:Buffer.from(contents),
  });
  await page.waitForFunction(name => !importBusy && libraryInfo.name === name, name);
  assert.match(await page.locator('#libraryImportMessage').textContent(), /^ACTIVE LIBRARY VERIFIED:/);
  assert.equal(await page.evaluate(() => library.length), catalog.length);
  await close(page, 'homeImportDialog');
}

async function generate(page, preferred=false) {
  await page.locator('#appStartNewSet').click();
  await page.locator('#buildSetName').fill('Synthetic C11 Set');
  await page.locator('#buildProfile').selectOption('steady');
  await page.locator('[data-build-open="buildAdvanced"]').click();
  for (const [key,value] of Object.entries({energy:'8',start:'126',peak:'126'})) {
    await page.locator('#buildAdvanced [data-build-field="'+key+'"]').fill(value);
  }
  await page.locator('#buildAdvanced [data-build-close]').click();
  if (preferred) {
    await page.locator('[data-build-open="buildArtists"]').click();
    await page.locator('#buildArtistSearch').fill('Fictional C11 Producer');
    await page.locator('#buildUseArtist').click();
    await page.locator('#buildArtists [data-build-close]').click();
  }
  await page.locator('#buildGenerate').click();
  await page.locator('#application-editor').waitFor();
  assert.deepEqual(await page.evaluate(() => [cfg.profile,cfg.energy,cfg.start,cfg.peak]), ['steady',8,126,126]);
}

async function explicitOrder(page) {
  await nav(page, 'editor');
  for (const [index,id] of ['1','2','3'].entries()) {
    if ((await order(page))[index] === id) continue;
    await page.locator('[data-studio-select="'+id+'"]').click();
    await page.locator('#editorMove').click();
    await page.locator('#studioPosition').selectOption(String(index));
    await close(page, 'editorTrackDialog');
  }
  assert.deepEqual(await order(page), ['1','2','3']);
}

async function readInsights(page, screenshot) {
  const before = await page.evaluate(() => JSON.stringify(payloadFromSession()));
  await nav(page, 'insights');
  if (await page.locator('#insightLedgerDetails').getAttribute('open') === null) {
    await page.locator('#insightLedgerDetails > summary').click();
  }
  const result = await page.evaluate(() => {
    const text = id => document.getElementById(id).textContent;
    const data = setInsightData();
    return {
      ids: playlist.map(t => String(t.id)),
      summary: text('studioInsightSummary'), legacyHarmonic: text('harmonic'), legacySpan: text('bpm'),
      flow: document.querySelector('#flowCheck strong').textContent,
      bpmChart: document.querySelector('#studioBpmChart title')?.textContent,
      chartActualPoints: document.querySelector('#studioBpmChart polyline[stroke="#79e3cc"]')?.getAttribute('points'),
      rows: [...document.querySelectorAll('#studioInsightRows tr')]
        .map(tr => [...tr.cells].slice(1,4).map(td => td.innerText)),
      rowEvidence: data.rows.map(row => ({
        id:String(row.track.id), bpm:row.track.bpm, key:row.track.key, energy:row.energy,
        rated:row.rated, transition:row.transition, keyState:row.keyState,
      })),
      warnings: data.warnings, information:data.information, keys:data.keys,
      warningKinds: [...document.querySelectorAll('#studioWarnings [data-warning-kind]')].map(el => el.dataset.warningKind),
    };
  });
  const after = await page.evaluate(() => JSON.stringify(payloadFromSession()));
  assert.equal(after, before, 'opening and reading Insights preserves the portable session exactly');
  if (screenshot&&evidence) await page.locator('#studioInsights').screenshot({path:join(evidence, screenshot)});
  return {...result, payloadSha256:sha(before)};
}

async function record(id, result, context) {
  assert.deepEqual(context.requests, []);
  assert.deepEqual(context.errors, []);
  if(evidence)await writeFile(join(evidence,id+'.json'), JSON.stringify({
    finding:id, browser:browser.version(), htmlSha256:digest, zeroOutbound:true, zeroPageErrors:true, ...result,
  },null,2)+'\n');
}

test('INS-06 independently distinguishes all-missing adjacent pairs from known incompatibility',async t => {
  const variants = {};
  let last;
  for (const [variant,middle] of Object.entries({known:'8A',incompatible:'2B',missing:''})) {
    last = await open(t);
    const {page} = last;
    await importXML(page, 'synthetic-c11-keys-'+variant+'.xml', tracks(3,{2:{Tonality:middle}}), 'new');
    await explicitOrder(page);
    variants[variant] = await readInsights(page, variant === 'known' ? '' : 'INS-06-'+variant+'.png');
  }
  await record('INS-06', {variants}, last);
  assert.match(variants.known.summary, /2\s*\/\s*2/);
  assert.match(variants.incompatible.summary, /0\s*\/\s*2/);
  assert.deepEqual(variants.missing.rowEvidence.map(x=>x.key), ['8A','','8A']);
  assert.match(variants.missing.rowEvidence[1].transition, /Unknown key/i);
  assert.deepEqual(variants.missing.keys,{compatible:0,incompatible:0,unknown:2,known:0});
  assert.match(variants.missing.summary,/No known adjacent key pairs · 2 unknown/);
  assert.doesNotMatch(variants.missing.summary, /0\s*\/\s*2.*compatible/i,
    'unknown pairs must not be presented as two known failures');
});

test('INS-07 successful Re-roll novelty must not count as a potential issue',async t => {
  const context = await open(t);
  const {page} = context;
  await importXML(page, 'synthetic-c11-rotation-320.xml',tracks(320),'new');
  await generate(page);
  const generated = await readInsights(page);
  await nav(page,'editor');
  await page.locator('#editorMore').click();
  await page.locator('#editorSetDialog [data-editor-command="reroll"]').click();
  const rolled = await readInsights(page,'INS-07-reroll.png');
  const notices = await page.evaluate(() => ({
    notify:document.getElementById('notify').textContent,
    selection:[...selectionDiagnostics],
  }));
  await record('INS-07',{generated,rolled,notices},context);
  assert.equal(rolled.ids.length,25);
  assert.match(notices.selection.join(' '), /25 selections outside recent history; 0 recent recordings reused; 0 protected/i);
  assert.ok(rolled.rowEvidence.every(track=>track.bpm===126&&track.key==='8A'));
  assert.doesNotMatch(rolled.flow, /\d+ potential issues?/i, 'positive rotation status must not increment issues');
  assert.equal(rolled.information[0].severity,'info');
  const info=page.locator('#studioInformation');
  assert.match(await info.innerText(),/Discovery:/);
  await page.locator('#insightWarningFilter').selectOption('tempo');
  assert.equal(await info.isVisible(),false);
  await page.locator('#insightWarningFilter').selectOption('selection');
  assert.equal(await info.isVisible(),true);
});

test('C11A labels inherited artist scores and preserves CSV compatibility',async t=>{
 const context=await open(t),{page}=context;
 await importXML(page,'synthetic-fit-label.xml',tracks(36),'new');
 await generate(page,true);
 const preserved=await page.evaluate(()=>{
  const track=playlist[1],fit=artistSimilarity(track),metric=swapMetric(track,0);
  return {csv:csv(),percentage:Math.round(fit.score*85),fitLabel:fit.label,swap:swapReason(track,0,metric)};
 });
 assert.match(preserved.swap,/uncalibrated metadata score/);
 assert.ok(preserved.csv.includes('"Metadata artist fit"'));
 assert.ok(preserved.csv.includes('"'+preserved.percentage+'% '+preserved.fitLabel+'"'));
 await nav(page,'insights');
 assert.match(await page.locator('#studioArtistInsight').textContent(),/uncalibrated heuristic scores/);
 assert.ok((await page.locator('#studioInsightRows').textContent()).includes(preserved.percentage+'% uncalibrated metadata score'));
 assert.equal(await page.evaluate(()=>csv()),preserved.csv);
 assert.match(await page.locator('#download').getAttribute('title'),/uncalibrated metadata heuristic scores/);
 await record('c11a-artist-score-wording',{percentage:preserved.percentage,csvCompatible:true},context);
});
