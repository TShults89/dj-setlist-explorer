import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAlpha } from '../helpers/alpha-vm.mjs';
import { makeCatalog } from '../helpers/synthetic.mjs';
// Historical audit regressions. Every case here is now an ordinary passing test.
test('A03: failed import should leave active catalog unchanged', () => {
  const a = makeAlpha();
  assert.ok(a.run(`(()=>{const old=library;render=()=>{throw Error('synthetic failure')};try{applyLibrary([{...old[0],id:'replacement'}],{name:'Synthetic'})}catch{}return library===old})()`));
});
test('A04: sparse late Keep Song is retained; impossible fixed slot is explicitly rejected',()=>{
 const a=makeAlpha(makeCatalog(3));
 assert.ok(a.run("cfg.locks=[{id:'3',mode:'keep',slot:20,position:.8}];generate().some(t=>t.id==='3')"));
 assert.throws(()=>a.run("cfg.locks=[{id:'3',mode:'position',slot:20,position:.8}];generate()"),/locked slot/);
});
test('A08: distinct Unicode tracks must not share duplicate identity', () => {
  const a = makeAlpha();
  assert.notEqual(a.run("normalize({title:'夜',artist:'音'})"), a.run("normalize({title:'星',artist:'曲'})"));
});
test('A14: metadata revision must change when BPM/key/artist changes', () => {
  const a = makeAlpha();
  assert.notEqual(a.run('catalogFingerprint(library)'), a.run('catalogFingerprint(library.map(t=>({...t,bpm:t.bpm+1,key:"2B",artist:"Fictional Other"})))'));
});
test('A16: zero influence must survive preference JSON normalization', () => {
  const a = makeAlpha();
  // Exercise the actual FileReader handler, not a duplicate of its expression.
  a.context.FileReader = class { readAsText() { this.result = '{"preferredArtists":[],"influence":0}'; this.onload(); } };
  a.headlessRender(); a.run('loadPreferenceFile({})');
  assert.equal(a.run('cfg.influence'), 0);
});
test('A17: distinct string IDs should have distinct variation jitter', () => {
  const a = makeAlpha();assert.notEqual(a.run("hash('alpha-id',1,2)"), a.run("hash('beta-id',1,2)"));
});
