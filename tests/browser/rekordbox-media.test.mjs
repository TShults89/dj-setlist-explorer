import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { build } from '../../scripts/build-offline.mjs';
import { makeCatalog } from '../helpers/synthetic.mjs';
import { versionXml } from '../helpers/version-evidence.mjs';

const engine = process.env.DJ_C07B_ENGINE || 'chromium';
const engines = { chromium, firefox, webkit };
const network = /^https?:\/\//;
const hash = value => createHash('sha256').update(value).digest('hex');
const ready = page => page.waitForFunction(() => document.body.dataset.sessionReady === 'true' && document.body.dataset.recoveryReady === 'true');
let browser, url, artifactSha256, offline = true;

before(async () => {
  url = process.env.DJ_C07B_HTML ? pathToFileURL(process.env.DJ_C07B_HTML).href : (await build()).href;
  artifactSha256 = hash(await readFile(new URL(url)));
  browser = await engines[engine].launch({ headless: true, executablePath: engine === 'chromium' ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined });
  if (engine === 'webkit') {
    const probe = await browser.newContext({ offline: true });
    await probe.route(network, route => route.abort());
    try { await (await probe.newPage()).goto(url); } catch { offline = false; }
    finally { await probe.close(); }
  }
});
after(() => browser?.close());

async function open(t) {
  const context = await browser.newContext({ offline, viewport: { width: 1050, height: 800 } });
  const requests = [], errors = [];
  await context.route(network, route => { requests.push(route.request().url()); return route.abort(); });
  context.on('page', page => {
    page.on('pageerror', error => errors.push(error.message));
    page.on('dialog', dialog => dialog.accept());
  });
  t.after(async () => {
    await context.close();
    assert.deepEqual(requests, [], 'offline import must make no outbound request');
    assert.deepEqual(errors, [], 'offline import must raise no page error');
  });
  const page = await context.newPage();
  await page.goto(url);
  await ready(page);
  return { page, context };
}

const go = (page, screen) => page.locator(`.application-nav [data-application-screen="${screen}"]`).click();
const closeImport = page => page.locator('#homeImportDialog [data-editor-close]').click();
const snapshot = (page, undo = true) => page.evaluate(undo => JSON.stringify(payloadFromSession(null, undo)), undo);
const savedSnapshot = (page, id) => page.evaluate(async id => JSON.stringify(await readProject(id)), id);

async function upload(page, xml, mode) {
  if (!await page.locator('#homeImportDialog').evaluate(dialog => dialog.open)) {
    await go(page, 'home');
    await page.locator('[data-home-task="homeImportDialog"]').click();
  }
  await page.locator('#xmlImportMode').selectOption(mode);
  await page.locator('#newXmlFile').setInputFiles({ name: 'Synthetic-C07b.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
  await page.waitForFunction(() => !importBusy);
  return page.locator('#libraryImportMessage').textContent();
}

const trace = (t, detail) => t.diagnostic(JSON.stringify({ engine, artifactSha256, offline, ...detail }));

async function holdOlderProjectSave(page, failLatest = false) {
  await page.evaluate(async fail => {
    if (autoSaving) await autoSaving;
    const realSave = saveActiveProjectRevision;
    let release, captured;
    const gate = new Promise(resolve => { release = resolve; });
    const entered = new Promise(resolve => { captured = resolve; });
    const state = globalThis.c07bSaveGate = { release, writes: 0, restore: () => { saveActiveProjectRevision = realSave; } };
    saveActiveProjectRevision = async (payload, kind) => {
      state.writes++;
      if (state.writes === 1) {
        captured(JSON.stringify(payload));
        await gate;
      } else if (state.writes === 2 && fail) {
        throw new DOMException('Synthetic quota refusal', 'QuotaExceededError');
      }
      return realSave(payload, kind);
    };
    autoDirty = true;
    state.older = flushAutoSave();
    state.captured = await entered;
  }, failLatest);
}

test('C07b failed latest save keeps the exact working copy when leaving is declined', async t => {
  const { page } = await open(t);
  assert.match(await upload(page, versionXml(makeCatalog(36)), 'new'), /^ACTIVE LIBRARY VERIFIED/);
  const { id, destination } = await page.evaluate(async () => ({
    destination: (await saveProjectAs('Synthetic other project')).id,
    id: (await saveProjectAs('Synthetic guarded project')).id,
  }));
  await holdOlderProjectSave(page, true);
  const result = await page.evaluate(async ({ id, destination }) => {
    const gate = globalThis.c07bSaveGate;
    const confirmOriginally = window.confirm;
    let prompt;
    window.confirm = message => { prompt = message; return false; };
    try {
      moveTrack(6, 7);
      const latest = JSON.stringify(payloadFromSession());
      const permit = openSavedProject(destination);
      gate.release();
      const permitted = await permit;
      const { payload: saved } = await readProject(id);
      return {
        permitted, latest, prompt, snapshot: JSON.stringify(payloadFromSession()), saved,
        activeId: activeProject.id, olderSaved: await gate.older,
        older: gate.captured, writes: gate.writes,
        dirty: autoDirty, failed: autoStorageFailure, inFlight: !!autoSaving,
      };
    } finally {
      window.confirm = confirmOriginally;
      gate.restore();
    }
  }, { id, destination });
  trace(t, { blockedNavigation: !result.permitted, workingHash: hash(result.latest), durableHash: hash(JSON.stringify(result.saved)), inFlight: result.inFlight, writes: result.writes });
  assert.equal(result.olderSaved, true);
  assert.equal(result.permitted, false);
  assert.equal(result.activeId, id);
  assert.match(result.prompt, /current set could not be saved/);
  assert.equal(result.snapshot, result.latest);
  assert.notEqual(result.latest, result.older);
  assert.deepEqual(result.saved, JSON.parse(result.older));
  assert.equal(result.dirty && result.failed && !result.inFlight, true);
  assert.equal(result.writes, 2);
});


test('C07b actual XML input excludes only true Apple schemes, retaining local and unknown evidence', async t => {
  const { page } = await open(t);
  const tracks = makeCatalog(36);
  for (const [i, attributes] of [
    [0, { Location: 'FiLe://synthetic-host/synthetic/1.mp3', Size: undefined }],
    [1, { Location: 'file://localhost/synthetic/apple-music:reference.mp3', Size: 0 }],
    [2, { Location: 'Apple-Music://synthetic/3', Size: 1000000 }],
    [3, { Location: undefined, Size: undefined }],
    [4, { Location: 'synthetic/apple-music:relative.mp3', Size: 0 }],
    [5, { Location: 'file://localhost/synthetic/6.mp3', Size: 1000000 }],
    [6, { Location: 'apple-music:7', Size: undefined }],
  ]) tracks[i].xml = { ...attributes, Kind: 'Unknown Format' };
  const xml = versionXml(tracks);
  const parserFlags = await page.evaluate(xml => extractRekordboxXML(xml).slice(0, 7).map(track => track.stream), xml);
  assert.deepEqual(parserFlags, [false, false, true, false, false, false, true]);
  const message = await upload(page, xml, 'new');
  assert.match(message, /^ACTIVE LIBRARY VERIFIED.*34 tracks indexed.*0 of 2 source Apple Music references indexed.*Excluded 2 Apple Music entries/);
  assert.deepEqual(await page.evaluate(() => library.slice(0, 5).map(track => track.id)), ['1', '2', '4', '5', '6']);
  assert.equal(await page.evaluate(() => libraryInfo.xmlEntries), 36);
  assert.equal(await page.evaluate(() => libraryInfo.excludedAppleMusic), 2);
  assert.match(await page.locator('#libraryAuditNumbers').textContent(), /34 other references.*0 Apple Music references/);
  await closeImport(page);
  await page.locator('#appBrowseMusic').click();
  await page.locator('#findTrack').fill(tracks[3].title);
  const row = page.locator('#catalogue [data-discovery-id="4"]');
  assert.match(await row.innerText(), /Library reference/);
  assert.doesNotMatch(await row.innerText(), /Apple Music|Local reference/);
  trace(t, { parserFlags, message, unknownRetained: true });
});

test('C07b actual XML input normalizes unreserved Sampler folders and preserves independent exclusions', async t => {
  const { page } = await open(t);
  const tracks = makeCatalog(10);
  const paths = [
    'file:/synthetic/Sampler/track', 'FiLe:///synthetic/%53ampler/track', 'file:/夜/S%41mpler/Track%20Title',
    'file:/synthetic/%2FSampler/track', 'file:/synthetic/Sampler%5Ctrack', 'file:/track?/Sampler/elsewhere',
    'file://Sampler/track', 'file:/synthetic/SampleRate/track', 'file:/synthetic/ordinary/short', 'file:/synthetic/ordinary/loop',
  ];
  tracks.forEach((track, i) => { track.xml = { Location: paths[i] }; });
  tracks[8].seconds = 45;
  tracks[9].genre = 'Loop Samples';
  assert.match(await upload(page, versionXml(tracks), 'new'), /10 tracks indexed/);
  const flags = await page.evaluate(() => library.map(track => track.sample));
  assert.deepEqual(flags, [true, true, true, false, false, false, false, false, true, true]);
  const eligible = await page.evaluate(() => filterPool().map(track => track.id));
  for (const id of ['1', '2', '3', '9', '10']) assert.ok(!eligible.includes(id), id);
  assert.ok(eligible.includes('5'));
  trace(t, { flags, eligible });
});

test('C07b an all-Apple XML file with retention off reports the source count and keeps the prior set', async t => {
  const { page } = await open(t);
  assert.match(await upload(page, versionXml(makeCatalog(36)), 'new'), /^ACTIVE LIBRARY VERIFIED/);
  const before = await snapshot(page);
  const onlyApple = makeCatalog(3).map(track => ({ ...track, xml: { Location: `APPLE-MUSIC:${track.id}` } }));
  const message = await upload(page, versionXml(onlyApple), 'new');
  assert.match(message, /^Import cancelled: All 3 source entries are Apple Music references.*reimport the original XML/);
  assert.equal(await snapshot(page), before);
  trace(t, { message, exactRollback: hash(before) });
});

test('C07b a first all-Apple import can use the existing committed setting and explicitly retry', async t => {
  const { page } = await open(t);
  const tracks = makeCatalog(8).map(track => ({ ...track, xml: { Location: `APPLE-MUSIC:${track.id}` } }));
  const xml = versionXml(tracks);
  const notice = await upload(page, xml, 'new');
  assert.match(notice, /All 8 source entries.*Temporary Compatibility view.*reimport the original XML/);
  assert.deepEqual(await page.evaluate(() => [library.length, cfg.allowStreams]), [0, false]);
  await closeImport(page);
  await page.locator('#appCompatibility').click();
  await page.locator('.studio-nav a[href="#studioDirection"]').click();
  await page.locator('#studioDiscoverySettings > summary').click();
  await page.locator('.advanced-library > summary').click();
  await page.locator('#allowStreams').check();
  assert.deepEqual(await page.evaluate(() => [library.length, cfg.allowStreams]), [0, true]);
  await page.locator('#applicationCompatNotice [data-application-screen="editor"]').click();
  const message = await upload(page, xml, 'new');
  assert.match(message, /^ACTIVE LIBRARY VERIFIED.*8 tracks indexed.*8 of 8 source Apple Music references indexed/);
  assert.equal(await page.evaluate(() => library.every(track => track.stream)), true);
  trace(t, { firstImportRetry: true, indexedAppleReferences: 8 });
});

for (const size of [3206, 10000]) {
  test(`C07b ${size}: committed enablement, explicit reimport, exact protected state, durable reopen and Undo`, { timeout: 180000 }, async t => {
    const { page, context } = await open(t);
    const appleId = String(size);
    const tracks = makeCatalog(size);
    const credits = 'Fictional Aster; Fictional Guest';
    Object.assign(tracks[0], { id: '0001', artist: credits, bpm: '126,5', xml: { Remixer: 'Fictional Cobalt', Mix: 'Extended Remix' } });
    Object.assign(tracks.at(-1), { title: 'Synthetic Apple Source', bpm: 126, genre: 'Tech House', xml: { Location: `apple-music:${appleId}` } });
    const xml = versionXml(tracks);
    assert.match(await upload(page, xml, 'new'), /0 of 1 source Apple Music references indexed/);
    await closeImport(page);
    await go(page, 'editor');
    await page.locator('#studioConfigure').click();
    await page.locator('[data-build-open="buildAdvanced"]').click();
    await page.locator('[data-build-field="allowStreams"]').check();
    assert.match(await page.locator('#buildAppleImportStatus').textContent(), /off.*pending until Apply & rebuild/);
    assert.match(await page.locator('#buildAppleReimport').textContent(), /Home \/ My Music.*reimport the original XML/);
    await page.locator('#buildAdvanced [data-build-close]').click();

    assert.match(await upload(page, xml, 'update'), /0 of 1 source Apple Music references indexed/);
    assert.deepEqual(await page.evaluate(() => [cfg.allowStreams, cfg.buildDraft.settings.allowStreams]), [false, true]);
    await closeImport(page);
    await go(page, 'build');
    await page.locator('#buildGenerate').click();
    assert.equal(await page.locator('#buildError').textContent(), '');
    assert.deepEqual(await page.evaluate(id => [cfg.allowStreams, library.some(track => track.id === id)], appleId), [true, false]);
    await page.locator('#studioConfigure').click();
    await page.locator('[data-build-open="buildAdvanced"]').click();
    assert.match(await page.locator('#buildAppleImportStatus').textContent(), /retention on XML import is on/);
    await page.locator('#buildAdvanced [data-build-close]').click();
    await go(page, 'editor');

    const id = await page.evaluate(async () => {
      changeMustPlay([{ id: '0001', placement: 'automatic', locked: false, slot: null }]);
      setSongLock(playlist[0].id, 'position');
      setSongLock(playlist[1].id, 'keep');
      setTrackEnergy(playlist[1].id, '8');
      const draft = makeBuildDraft('edit');
      draft.settings.duration = 60;
      setBuildDraft(draft);
      return (await saveProjectAs('Synthetic C07b protected set')).id;
    });
    const beforeEdit = await snapshot(page, false);
    if (size === 10000) await holdOlderProjectSave(page);
    await page.evaluate(() => moveTrack(6, 7));
    const prior = await snapshot(page), priorWithoutImportUndo = await snapshot(page, false);
    assert.notEqual(priorWithoutImportUndo, beforeEdit);
    const revision = await page.evaluate(async id => {
      const gate = globalThis.c07bSaveGate;
      const before = { revision: autoRevision, dirty: autoDirty, inFlight: !!autoSaving };
      const force = flushAutoSave(true);
      if (gate) gate.release();
      try {
        const saved = await force;
        const now = { revision: autoRevision, dirty: autoDirty, inFlight: !!autoSaving };
        return { saved, before, now, durable: JSON.stringify(await readProject(id)), older: gate?.captured, writes: gate?.writes };
      } finally {
        gate?.restore();
      }
    }, id);
    assert.equal(revision.saved, true);
    const durable = revision.durable;
    if (size === 10000) {
      trace(t, { size, forcedSave: { before: revision.before, after: revision.now, writes: revision.writes },
        workingHash: hash(prior), olderHash: hash(revision.older), durableHash: hash(durable) });
      assert.equal(revision.before.inFlight, true);
      assert.notEqual(revision.older, prior);
    }
    const priorState = JSON.parse(prior);
    assert.ok(priorState.importUndo, 'prior Import Undo must survive a rejected import');
    assert.deepEqual(priorState.session.frame.cfg.locks.map(lock => lock.mode), ['position', 'keep']);
    assert.deepEqual(priorState.session.frame.cfg.mustPlay.map(track => track.id), ['0001']);
    assert.deepEqual(Object.values(priorState.session.frame.cfg.energyRatings), [8]);
    assert.equal(priorState.session.frame.cfg.buildDraft.settings.duration, 60);
    assert.deepEqual(JSON.parse(durable).payload.session, priorState.session);
    assert.deepEqual(JSON.parse(durable).payload, priorState);
    if (size === 10000) assert.equal(revision.writes, 2);

    for (const [badLocation, err] of [['https://synthetic/track', /Unsupported media location scheme/], ['file:/synthetic/%5/track', /Malformed media location/]]) {
      const bad = xml.replace(`apple-music:${appleId}`, badLocation);
      assert.match(await upload(page, bad, 'update'), err);
      assert.equal(await snapshot(page), prior);
      assert.equal(await savedSnapshot(page, id), durable);
    }
    const unrelated = versionXml(makeCatalog(36).map(track => ({ ...track, title: `Synthetic Unrelated ${track.id}` })));
    assert.match(await upload(page, unrelated, 'new'), /Start a new set before importing a different collection/);
    assert.equal(await snapshot(page), prior);
    assert.equal(await savedSnapshot(page, id), durable);

    const message = await upload(page, xml, 'update');
    assert.match(message, /^ACTIVE LIBRARY VERIFIED.*1 of 1 source Apple Music references indexed.*exact prior set retained/);
    const installed = JSON.parse(await snapshot(page));
    assert.equal(installed.library.length, size);
    assert.equal(installed.info.collectionId, priorState.info.collectionId);
    assert.equal(installed.info.excludedAppleMusic, 0);
    assert.equal(installed.version, 2);
    assert.deepEqual(installed.session, priorState.session);
    const streaming = installed.library.find(track => track.id === appleId);
    assert.equal(streaming.stream, true);
    assert.equal(streaming.sourceId, appleId);
    assert.equal(installed.library[0].id, '0001');
    assert.equal(installed.library[0].bpm, 126.5);
    assert.equal(installed.library[0].artist, credits);
    assert.equal(installed.library[0].versionEvidence.remixer, 'Fictional Cobalt');
    assert.ok(await page.evaluate(id => filterPool().some(track => track.id === id), appleId));
    await closeImport(page);
    await page.locator('#appBrowseMusic').click();
    await page.locator('#findTrack').fill('Synthetic Apple Source');
    assert.match(await page.locator(`#catalogue [data-discovery-id="${appleId}"]`).innerText(), /Apple Music reference/);
    assert.equal(await page.evaluate(() => flushAutoSave(true)), true);
    const savedImport = await snapshot(page);
    await page.close();

    const reopened = await context.newPage();
    await reopened.goto(url);
    await ready(reopened);
    assert.equal(await reopened.evaluate(id => openSavedProject(id), id), true);
    assert.equal(await snapshot(reopened), savedImport);
    await go(reopened, 'home');
    await reopened.locator('[data-home-task="homeImportDialog"]').click();
    await reopened.locator('#undoXmlImport').click();
    assert.equal(await snapshot(reopened), priorWithoutImportUndo);
    await closeImport(reopened);
    await reopened.evaluate(() => undoLatestEdit());
    assert.equal(await snapshot(reopened, false), beforeEdit);
    trace(t, { size, indexed: installed.library.length, rollbackHash: hash(prior), durableHash: hash(durable), exactReopen: true, exactImportUndo: true, exactEditUndo: true });
  });
}
