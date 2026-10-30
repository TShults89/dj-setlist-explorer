import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAlpha } from '../helpers/alpha-vm.mjs';
import { makeCatalog } from '../helpers/synthetic.mjs';
// Desired behaviors are executable TODOs, not passing assertions of bad behavior.
// Node reports these failures as TODO, so new unexpected regressions still fail CI.
test('A02: snapshot replacement must not resurrect previous catalog', { todo: 'Deferred serializer repair; algorithm/UI unchanged in baseline' }, () => {
  const a = makeAlpha();
  a.context.Blob = Blob; a.context.URL = { createObjectURL: () => 'blob:synthetic', revokeObjectURL() {} };
  a.run(`testSavedCode={textContent:'/*__LIBRARY_START__*/let library=[{"title":"OLD_SYNTHETIC"}];/*__LIBRARY_END__*/\\n/*__SNAPSHOT_STATE_START__*/const EMBEDDED_PREFS=null;/*__SNAPSHOT_STATE_END__*/'};
    document.documentElement={cloneNode:()=>({querySelector:()=>testSavedCode,outerHTML:'synthetic'})};
    document.createElement=()=>({click(){},remove(){}});document.body.appendChild=()=>{};
    library=[{...library[0],title:'$&'}];downloadUpdatedHtml();`);
  const output = a.run('testSavedCode.textContent');
  assert.equal(output.includes('OLD_SYNTHETIC'), false);
});
test('A03: failed import should leave active catalog unchanged', { todo: 'Atomic import is a later milestone' }, () => {
  const a = makeAlpha();
  assert.ok(a.run(`(()=>{const old=library;render=()=>{throw Error('synthetic failure')};try{applyLibrary([{...old[0],id:'replacement'}],{name:'Synthetic'})}catch{}return library===old})()`));
});
for (const mode of ['position','keep']) test(`A04: sparse pool must retain late ${mode} lock`, { todo: 'Protected-song capacity repair is deferred' }, () => {
  const a = makeAlpha(makeCatalog(3));a.context.modeUnderTest = mode;
  assert.ok(a.run("cfg.locks=[{id:'3',mode:modeUnderTest,slot:20,position:.8}];generate().some(t=>t.id==='3')"));
});
test('A08: distinct Unicode tracks must not share duplicate identity', { todo: 'Unicode/version identity repair deferred' }, () => {
  const a = makeAlpha();
  assert.notEqual(a.run("normalize({title:'夜',artist:'音'})"), a.run("normalize({title:'星',artist:'曲'})"));
});
test('A14: metadata revision must change when BPM/key/artist changes', { todo: 'Catalog revision model deferred' }, () => {
  const a = makeAlpha();
  assert.notEqual(a.run('catalogFingerprint(library)'), a.run('catalogFingerprint(library.map(t=>({...t,bpm:t.bpm+1,key:"2B",artist:"Fictional Other"})))'));
});
test('A16: zero influence must survive preference JSON normalization', { todo: 'Preference import repair deferred' }, () => {
  const a = makeAlpha();
  // Exercise the actual FileReader handler, not a duplicate of its expression.
  a.context.FileReader = class { readAsText() { this.result = '{"preferredArtists":[],"influence":0}'; this.onload(); } };
  a.headlessRender(); a.run('loadPreferenceFile({})');
  assert.equal(a.run('cfg.influence'), 0);
});
test('A17: distinct string IDs should have distinct variation jitter', { todo: 'Seed/hash behavior preserved pending musical review' }, () => {
  const a = makeAlpha();assert.notEqual(a.run("hash('alpha-id',1,2)"), a.run("hash('beta-id',1,2)"));
});
