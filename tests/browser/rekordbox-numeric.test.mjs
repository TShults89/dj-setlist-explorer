import assert from 'node:assert/strict';
import test, { after, before } from 'node:test';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { chromium, firefox, webkit } from 'playwright';
import { build } from '../../scripts/build-offline.mjs';
import { makeCatalog, toXml } from '../helpers/synthetic.mjs';

const engine = process.env.DJ_C07A_ENGINE || 'chromium';
const engines = { chromium, firefox, webkit };
const network = /^https?:\/\//;
const hash = value => createHash('sha256').update(value).digest('hex');
const ready = page => page.waitForFunction(() => document.body.dataset.sessionReady === 'true' && document.body.dataset.recoveryReady === 'true');
let browser, url, artifactSha256, offline = true;

before(async () => {
  url = process.env.DJ_C07A_HTML ? pathToFileURL(process.env.DJ_C07A_HTML).href : (await build()).href;
  artifactSha256 = hash(await readFile(new URL(url)));
  browser = await engines[engine].launch({ headless: true, executablePath: engine === 'chromium' ? process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH : undefined });
  if (engine === 'webkit') {
    // Use the established native file fallback if WebKit blocks file: in offline mode.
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

async function upload(page, xml, mode = 'review') {
  if (!await page.locator('#homeImportDialog').evaluate(dialog => dialog.open)) {
    await page.locator('[data-home-task="homeImportDialog"]').click();
  }
  await page.locator('#xmlImportMode').selectOption(mode);
  await page.locator('#newXmlFile').setInputFiles({ name: 'Synthetic-C07a.xml', mimeType: 'application/xml', buffer: Buffer.from(xml) });
  await page.waitForFunction(() => !importBusy);
  return page.locator('#libraryImportMessage').textContent();
}

const snapshot = page => page.evaluate(() => JSON.stringify(payloadFromSession()));
const savedSnapshot = (page, id) => page.evaluate(async id => JSON.stringify(await readProject(id)), id);

for (const separator of ['.', ',']) {
  test(`C07a actual file input accepts 126${separator}5 with exact IDs and unknown BPM`, async t => {
    const { page } = await open(t);
    const tracks = makeCatalog(36);
    const ids = ['0001', '1', '9007199254740992', '9007199254740993'];
    ids.forEach((id, i) => { tracks[i].id = id; });
    tracks[0].bpm = `126${separator}5`;
    tracks[1].bpm = '';
    tracks[2].bpm = 'REMOVE_BPM';
    const xml = toXml(tracks).replace(' AverageBpm="REMOVE_BPM"', '').replace(' Entries="36"', '');
    const message = await upload(page, xml);
    assert.match(message, /^ACTIVE LIBRARY VERIFIED.*unknown BPM stays 0/);
    const actual = await page.evaluate(() => ({
      records: library.slice(0, 4).map(track => ({ id: track.id, bpm: track.bpm })),
      eligible: filterPool().map(track => track.id),
      families: library.slice(0, 4).map(recordingKey),
      credits: library.slice(0, 4).map(trackArtistParts),
      size: library.length,
      version: payloadFromSession().version,
    }));
    assert.deepEqual(actual.records, ids.map((id, i) => ({ id, bpm: [126.5, 0, 0, 123][i] })));
    assert.equal(actual.size, 36);
    assert.equal(actual.version, 1);
    assert.ok(actual.eligible.includes(ids[0]));
    assert.ok(!actual.eligible.includes(ids[1]) && !actual.eligible.includes(ids[2]));
    assert.equal(new Set(actual.families).size, 4);
    assert.deepEqual(actual.credits, tracks.slice(0, 4).map(track => [track.artist]));
    t.diagnostic(JSON.stringify({ engine, artifactSha256, offline, separator, records: actual.records, unknownExcludedFromPool: true }));
  });
}

test('C07a actual file input surfaces malformed counts and every track numeric field', async t => {
  const { page } = await open(t);
  const fixture = toXml(makeCatalog(3));
  for (const [field, original, invalid] of [
    ['Entries', '3', '0x3'], ['Entries', '3', ''], ['Entries', '3', '3.0'],
    ['AverageBpm', '120', '0x7e'], ['AverageBpm', '120', '126,5.0'], ['AverageBpm', '120', '1e999'],
    ['TotalTime', '360', '360.5'], ['PlayCount', '0', '0b11'], ['BitRate', '320', '0o500'], ['Year', '2000', '2001,0'],
  ]) {
    const message = await upload(page, fixture.replace(`${field}="${original}"`, `${field}="${invalid}"`));
    const label = field === 'Entries' ? 'COLLECTION Entries' : `${field} on TRACK 1`;
    assert.match(message, new RegExp(`^Import cancelled: Invalid ${label}.*previous library is unchanged`));
    assert.equal(await page.evaluate(() => library.length), 0);
    t.diagnostic(JSON.stringify({ engine, artifactSha256, field, invalid, message }));
  }
  assert.match(await upload(page, fixture.replace('Entries="3"', 'Entries="4"')), /specifies 4 entries but contains 3/);
  assert.match(await upload(page, fixture.replace('Entries="3"', 'Entries="+003"')), /^ACTIVE LIBRARY VERIFIED/);
});

test('C07a malformed file leaves latest protected edit, pending draft, durable named project and Undo exact', async t => {
  const { page, context } = await open(t);
  const priorTracks = makeCatalog(36);
  const priorXml = toXml(priorTracks);
  assert.match(await upload(page, priorXml), /^ACTIVE LIBRARY VERIFIED/);
  const id = await page.evaluate(async () => {
    changeMustPlay([{ id: '1', placement: 'automatic', locked: false, slot: null }]);
    setSongLock(playlist[0].id, 'position');
    setSongLock(playlist[1].id, 'keep');
    setTrackEnergy(playlist[1].id, '8');
    const draft = makeBuildDraft('edit');
    draft.settings.duration = 60;
    setBuildDraft(draft);
    return (await saveProjectAs('Synthetic C07a protected set')).id;
  });
  const beforeLatestEdit = await snapshot(page);
  await page.evaluate(() => moveTrack(6, 7));
  const inMemory = await snapshot(page);
  assert.notEqual(inMemory, beforeLatestEdit);
  assert.equal(await page.evaluate(() => flushAutoSave(true)), true);
  const durable = await savedSnapshot(page, id);
  const saved = JSON.parse(durable);
  const state = JSON.parse(inMemory);
  assert.equal(state.session.frame.cfg.buildDraft.settings.duration, 60);
  assert.deepEqual(state.session.frame.cfg.locks.map(lock => lock.mode), ['position', 'keep']);
  assert.deepEqual(state.session.frame.cfg.mustPlay.map(track => track.id), ['1']);
  assert.deepEqual(Object.values(state.session.frame.cfg.energyRatings), [8]);
  assert.ok(state.session.history.manualUndo.length);
  assert.deepEqual(saved.payload.session, state.session);
  assert.ok(saved.head.versions.length);
  const unrelated = toXml(makeCatalog(40).map(track => ({ ...track, title: `Synthetic Unrelated ${track.id}`, artist: 'Fictional Other' })));
  for (const [raw, mode, field] of [
    [unrelated.replace('AverageBpm="120"', 'AverageBpm="0x7e"'), 'new', 'AverageBpm'],
    [unrelated.replace('Entries="40"', 'Entries="0x28"'), 'new', 'COLLECTION Entries'],
    [priorXml.replace('PlayCount="0"', 'PlayCount="1,000"'), 'update', 'PlayCount'],
  ]) {
    assert.match(await upload(page, raw, mode), new RegExp(`^Import cancelled: Invalid ${field}.*previous library is unchanged`));
    assert.equal(await snapshot(page), inMemory);
    assert.equal(await savedSnapshot(page, id), durable);
  }
  await page.close();
  const reopened = await context.newPage();
  await reopened.goto(url);
  await ready(reopened);
  assert.equal(await reopened.evaluate(id => openSavedProject(id), id), true);
  assert.equal(await snapshot(reopened), inMemory);
  await reopened.evaluate(() => undoLatestEdit());
  assert.equal(await snapshot(reopened), beforeLatestEdit);
  t.diagnostic(JSON.stringify({
    engine, artifactSha256, offline, exactPriorPayload: hash(inMemory), exactDurableProject: hash(durable),
    exactAfterReopen: true, exactUndo: true, rejectedFiles: 3, savedVersions: saved.head.versions.length,
  }));
});
