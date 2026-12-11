import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, mkdtemp, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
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
        rated:row.rated, transition:row.transition, fit:row.fitInfo, energyInfo:row.energyInfo, keyState:row.keyState,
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

test('WA-INS-08 a same-collection XML update must not turn missing BPM into a measured zero',async t => {
  const context = await open(t);
  const {page} = context;
  await importXML(page, 'synthetic-c11-tempo-first.xml',tracks(3),'new');
  await explicitOrder(page);
  const before = await readInsights(page);
  await importXML(page, 'synthetic-c11-tempo-update.xml',tracks(3,{2:{AverageBpm:undefined}}),'update');
  const updated = await readInsights(page,'WA-INS-08-updated.png');
  await record('WA-INS-08',{before,updated},context);
  assert.deepEqual(updated.ids,before.ids,'same-collection update keeps the exact selected order');
  assert.equal(updated.rowEvidence[1].bpm,0,'compatible internal zero representation');
  assert.equal(updated.rowEvidence[1].energy,null);
  assert.equal(updated.rowEvidence[1].energyInfo.source,'unknown');
  assert.match(updated.rows[1][0],/Unknown BPM/);
  assert.match(updated.rows[1][1],/Energy unknown/);
  assert.equal(updated.legacySpan,'126–126');
  for(const series of ['track-tempo','track-energy']){
    assert.equal(await page.locator(`circle[data-series="${series}"]`).count(),2);
    assert.equal(await page.locator(`polyline[data-series="${series}"]`).count(),0);
  }
  assert.doesNotMatch(JSON.stringify({
    span:updated.legacySpan, warnings:updated.warnings, row:updated.rows[1],
  }), /0–126|126\.0 BPM jump|0 BPM · 8A/,
  'unknown BPM must not appear as a measured zero, zero-based span or invented jump');
});

test('INS-MODEL versioned estimates and actual UI personal-rating control',async t => {
  const context = await open(t);
  const {page} = context;
  await importXML(page,'synthetic-c11-model.xml',tracks(3),'new');
  await generate(page,true);
  const estimated = await readInsights(page,'INS-MODEL-estimated.png');
  assert.equal(estimated.rowEvidence[0].energy,6.8);
  assert.match(estimated.rows[0][1], /Metadata estimate/);
  assert.match(estimated.rows[0][2], /Strong metadata relation/);
  assert.doesNotMatch(estimated.rows[0][2],/\d+%|confidence|probability/i);
  assert.equal(await page.evaluate(()=>MUSICAL_EVIDENCE_VERSION),'C11 metadata evidence v1');
  assert.equal(await page.locator('#c11-local-case').count(),0,'observation entry is absent in normal app');
  const id = estimated.ids[0];
  await nav(page,'editor');
  await page.locator('[data-studio-select="'+id+'"]').click();
  await page.locator('#editorTrackMore').click();
  await page.locator('#studioRating').selectOption('9');
  await close(page,'editorTrackDialog');
  const rated = await readInsights(page,'INS-MODEL-rated.png');
  await record('INS-MODEL',{estimated,rated},context);
  assert.equal(rated.rowEvidence[0].energy,9);
  assert.equal(rated.rowEvidence[0].rated,true);
  assert.match(rated.rows[0][1], /Your rating/);
  assert.deepEqual(rated.ids,estimated.ids);
  assert.equal(rated.rows[0][2],estimated.rows[0][2]);
});

test('WA-INS-08 320-track generated set preserves selected order through the missing-tempo update',async t => {
  const context = await open(t);
  const {page} = context;
  await importXML(page,'synthetic-c11-tempo-320-first.xml',tracks(320),'new');
  await generate(page);
  const before = await readInsights(page);
  assert.equal(before.ids.length,25);
  assert.ok(before.rowEvidence.every(t=>t.bpm===126));
  const id = before.ids[12];
  await importXML(page,'synthetic-c11-tempo-320-update.xml',tracks(320,{[id]:{AverageBpm:undefined}}),'update');
  const updated = await readInsights(page);
  assert.deepEqual(updated.ids,before.ids);
  const selected = updated.rowEvidence[12];
  await record('WA-INS-08-320',{
    changedTrackId:id, changedSlot:13, estimatedSource:selected,
    before:{span:before.legacySpan,warnings:before.warnings,ids:before.ids},
    after:{span:updated.legacySpan,warnings:updated.warnings,ids:updated.ids,chart:updated.bpmChart},
  },context);
  assert.equal(selected.id,id);
  assert.equal(selected.bpm,0);
  assert.ok(!updated.warnings.some(w=>/126\.0 BPM jump/.test(w.message)),
    'missing selected BPM must not create endpoint jumps in a preserved generated set');
});

test('WA-INS-08 portable reopen preserves all-unknown tempos, exact order and rating undo',async t=>{
  const {page,context}=await open(t);
  await importXML(page,'synthetic-c11-reopen-first.xml',tracks(3),'new');
  await explicitOrder(page);
  await importXML(page,'synthetic-c11-reopen-update.xml',tracks(3,{
    1:{AverageBpm:0,Tonality:'bad'},2:{AverageBpm:undefined},3:{AverageBpm:0}
  }),'update');
  const unknown=await readInsights(page);
  assert.equal(unknown.legacySpan,'Unknown BPM');
  assert.match(unknown.summary,/BPM on 0\/3 tracks · 0\/2 tempo pairs known/);
  assert.ok(unknown.rowEvidence.every(row=>row.energy===null));
  assert.equal(await page.locator('circle[data-series="track-tempo"]').count(),0);
  assert.equal(await page.locator('circle[data-series="track-energy"]').count(),0);
  await nav(page,'editor');
  await page.locator('[data-studio-select="2"]').click();
  await page.locator('#editorTrackMore').click();
  await page.locator('#studioRating').selectOption('7');
  await close(page,'editorTrackDialog');
  const rated=await page.evaluate(()=>JSON.stringify(payloadFromSession()));
  const directory=await mkdtemp(join(tmpdir(),'c11-portable-'));
  t.after(()=>rm(directory,{recursive:true,force:true}));
  const path=join(directory,'synthetic-c11-portable.html');
  await nav(page,'home');
  await page.locator('[data-home-task="homeBackupsDialog"]').click();
  const download=page.waitForEvent('download');
  await page.locator('#homeBackupsDialog [data-save-session]').click();
  await (await download).saveAs(path);
  const reopened=await context.newPage();
  reopened.on('dialog',dialog=>dialog.accept());
  await reopened.goto(pathToFileURL(path).href);
  await reopened.waitForFunction(()=>document.body.dataset.sessionReady==='true'&&document.body.dataset.recoveryReady==='true');
  assert.equal(await reopened.evaluate(()=>JSON.stringify(payloadFromSession())),rated);
  const restored=await readInsights(reopened);
  assert.deepEqual(restored.ids,['1','2','3']);
  assert.deepEqual(restored.rowEvidence.map(row=>row.energy),[null,7,null]);
  assert.equal(restored.rowEvidence[1].energyInfo.source,'personal rating');
  assert.equal(restored.legacySpan,'Unknown BPM');
  await nav(reopened,'editor');
  await reopened.locator('#undoOrder').click();
  const undone=await readInsights(reopened);
  assert.deepEqual(undone.ids,restored.ids);
  assert.deepEqual(undone.rowEvidence.map(row=>row.energy),[null,null,null]);
  assert.equal(undone.legacySpan,'Unknown BPM');
});

test('Add and Swap score known tempo gaps and keep unknown edges unmeasured',async t=>{
 const context=await open(t),{page}=context;
 const initial=tracks(4,{4:{Artist:'Synthetic Alternate Artist',Name:'Synthetic Alternative Four'}});
 // Build only the first three into the active set, then add the fourth to the same catalog.
 await importXML(page,'initial.xml',initial.slice(0,3),'new');
 await explicitOrder(page);
 const read=()=>page.evaluate(()=>{
   const track=library.find(row=>String(row.id)==='4');
   const swap=swapMetric(track,0);
   const add=placeAnalysis(track,1);
   return {ids:playlist.map(row=>String(row.id)), tempo:playlist[1].bpm, add, swap,
     placementOrder:getPlacementChoices(track).map(p=>[p.index,p.unknownTempo]),swapReason:swapReason(track,0,swap)};
 });
 await importXML(page,'known.xml',initial,'update');
 const known=await read();
 await importXML(page,'gap.xml',initial.map((row,i)=>i===1?{...row,AverageBpm:136}:row),'update');
 const gap=await read();
 await importXML(page,'missing.xml',initial.map((row,i)=>i===1?{...row,AverageBpm:undefined}:row),'update');
 const missing=await read();
 assert.deepEqual(known.ids,['1','2','3']);
 assert.deepEqual(missing.ids,known.ids);
 assert.equal(missing.tempo,0);
 assert.match(missing.add.details,/BPM gaps: 0 \/ unknown/);
 assert.match(missing.swapReason,/BPM change unknown into next/);
 assert.equal(known.add.score-missing.add.score,0);
 assert.equal(known.swap.score-missing.swap.score,0);
 assert.equal(known.add.score-gap.add.score,72);
 assert.equal(known.swap.score-gap.swap.score,54);
 assert.deepEqual(gap.ids,known.ids);
 assert.deepEqual(missing.placementOrder.map(([,unknown])=>unknown),[0,0,1,1]);
 assert.ok(missing.placementOrder.some(([index])=>index===1),'uncertain placement remains available');
 await nav(page,'editor');
 await page.locator('#editorAdd').click();
 await page.locator('#findTrack').fill('Synthetic Alternative Four');
 await page.locator('[data-add-track="4"]').first().click();
 await page.locator('#addPosition').selectOption('1');
 const addText=await page.locator('#addPlacementReason').innerText();
 assert.match(addText,/BPM gaps: 0 \/ unknown/);
 await page.locator('#closeAdd').click();
 await close(page,'editorLibraryDialog');
 await page.locator('[data-studio-select="1"]').click();
 await page.locator('#editorSwap').click();
 const swapContext=await page.locator('#swapContext').innerText();
 assert.match(swapContext,/Unknown BPM/);
 const swapText=await page.locator('.swap-choice', {hasText:'Synthetic Alternative Four'}).locator('.swap-reason').innerText();
 assert.match(swapText,/BPM change unknown into next/);
 assert.deepEqual(await order(page),known.ids);
 await record('add-swap-tempo', {known,gap,missing,addText,swapContext,swapText}, context);
});
