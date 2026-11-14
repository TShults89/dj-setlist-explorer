import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAlpha } from '../helpers/alpha-vm.mjs';
import { makeCatalog, mixedCatalog, fixtureFiles } from '../helpers/synthetic.mjs';
import { readFileSync } from 'node:fs';
const plain = value => JSON.parse(JSON.stringify(value));
const golden = JSON.parse(readFileSync(new URL('../fixtures/synthetic/generation-golden.json', import.meta.url)));

test('clean baseline embeds no catalog or personal preferences', () => {
  const a = makeAlpha([]);
  assert.equal(a.run('library.length'), 0);
  assert.equal(a.run('EMBEDDED_PREFS'), null);
  assert.equal(a.run('EMBEDDED_CONTROLS'), null);
  assert.deepEqual(plain(a.run('cfg.preferredArtists')), []);
  assert.deepEqual(plain(a.run('generate()')), []);
});
for (const count of [0, 3, 25, 180, 3200, 10000]) {
  test(`synthetic catalog size ${count}: deterministic, unique, bounded output`, () => {
    const a = makeAlpha(makeCatalog(count));
    const first = plain(a.run('generate().map(t=>t.id)'));
    assert.deepEqual(plain(a.run('generate().map(t=>t.id)')), first);
    assert.equal(new Set(first).size, first.length);
    assert.ok(first.length <= Math.min(count, 25));
    if (count >= 25) assert.equal(first.length, 25);
  });
}
test('all eleven profiles match frozen synthetic track-order baseline', () => {
  const a = makeAlpha();
  assert.equal(a.run('Object.keys(shapes).length'), 11);
  for (const [profile, expected] of Object.entries(golden)) {
    a.context.profileUnderTest = profile;
    const actual = a.run('cfg.profile=profileUnderTest;generate().map(t=>t.id)');
    assert.deepEqual(plain(actual), expected, profile);
    assert.ok(a.run('[0,.25,.5,.75,1].every(p=>Number.isFinite(desiredEnergy(p))&&desiredEnergy(p)>=1&&desiredEnergy(p)<=10)'));
  }
});
test('Camelot, note spelling, wraparound, relative keys, and unknowns', () => {
  const a = makeAlpha();
  assert.deepEqual(plain(a.run("['Cm','C#','Db','Emin','12a','bogus',''].map(camel)")), ['5A','3B','3B','9A','12A','','']);
  assert.ok(a.run("match('12A','1A')&&match('8A','8B')&&match('Am','8A')&&!match('8A','10A')&&!match('','8A')"));
  assert.match(a.run("keyDescription({key:'',bpm:120},{key:'8A',bpm:122})"), /Unknown key/);
});
test('all 24 named keys map to unique Camelot slots, including enharmonic and Unicode accidentals',()=>{
 const a=makeAlpha();
 const notes=['C','C#','D','Eb','E','F','F#','G','Ab','A','Bb','B'];
 a.context.notes=notes;
 const major=plain(a.run("notes.map(note=>camel(note+' major'))"));
 const minor=plain(a.run("notes.map(note=>camel(note+' minor'))"));
 assert.deepEqual(major,['8B','3B','10B','5B','12B','7B','2B','9B','4B','11B','6B','1B']);
 assert.deepEqual(minor,['5A','12A','7A','2A','9A','4A','11A','6A','1A','8A','3A','10A']);
 assert.ok(a.run("camel('G♭ major')==='2B'&&camel('F♯ minor')==='11A'&&match('F♯ major','D♯ minor')&&!match('F♯ major','G major')"));
});
test('manual energy ratings override estimates and auto removes override', () => {
  const a = makeAlpha(); a.headlessRender();
  a.run("setTrackEnergy('1','10')");
  assert.equal(a.run('energyGuess(library[0])'), 10);
  assert.ok(a.storage.has(a.run("scopedStorageKey('dj_energy_ratings_v1')")));
  a.run("setTrackEnergy('1','auto')");
  assert.equal(a.run('energyIsRated(library[0])'), false);
});
test('artist search ranks exact and prefix names and recognizes Unicode and multi-artist XML credits',()=>{
 const tracks=makeCatalog(6);
 const names=['Fictional Écho; Fictional Second','Fictional Écho Music','Fictional Écho Music','Synthetic Fictional Echo','夜 / 音','AC/DC'];
 tracks.forEach((track,index)=>track.artist=names[index]);
 const a=makeAlpha(tracks);
 assert.deepEqual(plain(a.run("searchArtists(artistNorm('Fictional Echo'),[],8).map(v=>v.name)")),['Fictional Écho','Fictional Écho Music','Synthetic Fictional Echo']);
 assert.deepEqual(plain(a.run("cfg.preferredArtists=['夜','Fictional Écho'];buildProfiles();[...preferredDirectIds]")),['5','1']);
 assert.deepEqual(plain(a.run("artistParts('AC/DC')")),['AC/DC']);
 assert.deepEqual(plain(a.run("searchArtists(artistNorm('夜'),[],8).map(v=>v.name)")),['夜']);
});
test('artist guidance, absent artist genre proxy, preference storage and directions', () => {
  const a = makeAlpha();
  a.run("cfg.preferredArtists=['Fictional Producer 01'];buildProfiles()");
  assert.ok(a.run('soundProfiles[0].directCount>0'));
  assert.ok(a.run('artistSimilarity(library[0]).direct'));
  a.run("cfg.influence=0;savePrefs()");
  assert.equal(JSON.parse(a.storage.get('offline_dj_set_preferred_artists_v1')).influence, 0);
  a.run("cfg.preferredArtists=['Fictional Missing'];cfg.manualStyles={'fictional missing':'tech'};buildProfiles()");
  assert.equal(a.run('soundProfiles[0].manual'), 'tech');
  for (const style of ['auto','blend','explore']) {
    a.context.styleUnderTest = style;
    assert.equal(a.run('cfg.style=styleUnderTest;generate().length'), 25);
  }
});
test('pool filters streaming, samples, missing BPM and tempo; flags allow reference tracks', () => {
  const a = makeAlpha(mixedCatalog());
  const ids = plain(a.run('filterPool().map(t=>t.id)'));
  for (const id of ['2','3','4','7']) assert.ok(!ids.includes(id));
  assert.ok(a.run("cfg.allowStreams=true;filterPool().some(t=>t.id==='2')"));
  assert.ok(a.run("cfg.allowSamples=true;filterPool().some(t=>t.id==='3')"));
});
test('fixed slot and movable Keep Song survive refresh in a feasible catalog', () => {
  const a = makeAlpha(); a.headlessRender();
  a.run(`playlist=generate();cfg.locks=[{id:playlist[3].id,mode:'position',slot:3,position:.125},{id:playlist[7].id,mode:'keep',slot:7,position:.292}];
    testBefore=playlist.map(t=>t.id);testFixed=playlist[3].id;testKept=playlist[7].id;refreshEntireSet();`);
  a.flushTimers();
  assert.ok(a.run('playlist[3].id===testFixed&&playlist.some(t=>t.id===testKept)'));
  assert.ok(a.run('playlist.some(t=>!testBefore.includes(t.id))'));
  a.run('restoreLastFullSet()');
  // Actual snapshot render is verified in browser tests, not this stubbed renderer.
  assert.deepEqual(plain(a.run('autoSnapshot')), plain(a.run('testBefore')));
});
test('all-protected refresh changes nothing', () => {
  const a = makeAlpha(); a.headlessRender();
  a.run("playlist=generate();cfg.locks=playlist.map((t,i)=>({id:t.id,mode:'position',slot:i,position:i/24}));testBefore=JSON.stringify(playlist);refreshEntireSet()");
  a.flushTimers(); assert.ok(a.run('JSON.stringify(playlist)===testBefore'));
});
test('manual move preserves membership, controls keep manual order, removal retains undo', () => {
  const a = makeAlpha(); a.headlessRender();
  a.run('playlist=generate();testBefore=playlist.map(t=>t.id);moveTrack(0,4)');
  assert.equal(a.run('cfg.manualOrder[4]'), a.run('testBefore[0]'));
  assert.equal(a.run('playlist.length'), 25);
  a.run('cfg.duration=120;cfg.variation++;render()');
  assert.deepEqual(plain(a.run('playlist.map(t=>t.id)')), plain(a.run('cfg.manualOrder')));
  a.run('removeTrack(4)');
  assert.equal(a.run('playlist.length'), 24);
  assert.equal(a.run('manualUndo.length'), 2);
});
test('swap eligibility, both-neighbor scoring and pin creation', () => {
  const a = makeAlpha(); a.headlessRender();
  a.run('playlist=generate();testReplacement=filterPool().find(t=>!swapEligibility(t,3))');
  assert.ok(a.run('testReplacement&&Number.isFinite(swapMetric(testReplacement,3).score)'));
  assert.equal(a.run('swapMetric(testReplacement,3).total'), 2);
  a.run('changePin(3,testReplacement.id)');
  assert.equal(a.run('playlist[3].id'), a.run('testReplacement.id'));
  assert.equal(a.run('cfg.pins.length'), 1);
});
test('placement analysis considers both adjacent keys and endpoints', () => {
  const a = makeAlpha(); a.run('playlist=generate();testAddition=library.find(t=>!addEligibility(t))');
  assert.equal(a.run('getPlacementChoices(testAddition).length'), 26);
  assert.ok(a.run('placeAnalysis(testAddition,4).known===2&&placeAnalysis(testAddition,0).known===1'));
});
test('CSV safely quotes commas, double quotes, newlines and Unicode', () => {
  const a = makeAlpha();
  a.run(`playlist=[{...library[0],title:'Synthetic "quote", 夜\\nline'}];`);
  const csv = a.run('csv()');
  assert.ok(csv.includes('"Synthetic ""quote"", 夜\nline"'));
  assert.ok(csv.includes('Song lock'));
});
test('CSV exports formula-like metadata as text while retaining normal fields and numeric values',()=>{
 const a=makeAlpha();
 assert.deepEqual(plain(a.run(`['=1+1',' @synthetic','-intro','+fictional','Normal, "title"',120].map(csvCell)`)),[
  `"'=1+1"`,`"' @synthetic"`,`"'-intro"`,`"'+fictional"`,'"Normal, ""title"""','"120"'
 ]);
});
test('fixture XMLs are reproducible and include rejection cases', () => {
  const files = fixtureFiles();
  assert.match(files['local.xml'], /Entries="36"/);
  assert.match(files['mixed.xml'], /apple-music:\/\/synthetic\//);
  assert.match(files['count-mismatch.xml'], /Entries="3"/);
});
