import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAlpha } from '../helpers/alpha-vm.mjs';
import { makeCatalog } from '../helpers/synthetic.mjs';
function setup(count=180){const a=makeAlpha(makeCatalog(count));a.headlessRender();a.run('updateSelection()');return a;}
const session='JSON.stringify({cfg,playlist,manualUndo,lockUndo,swapUndo,autoSnapshot,lastFullRefresh,lastReflow})';
test('sparse matrix: every profile retains late kept identities, exact feasible fixed slots and unique membership',()=>{
 for(const count of [1,2,3,7,25]){
  const a=setup(count);a.context.count=count;
  for(const profile of a.run('Object.keys(shapes)')){
   a.context.profile=profile;
   a.run(`cfg.profile=profile;cfg.locks=[{id:String(count),mode:'keep',slot:69,position:1}];optimizeSoftPositions=true;result=planGeneratedSet();`);
   assert.equal(a.run('result.tracks.length'),count);assert.equal(a.run('new Set(result.tracks.map(t=>t.id)).size'),count);
   assert.ok(a.run('result.tracks.some(t=>t.id===String(count))'));
   a.run(`cfg.locks=[{id:String(count),mode:'position',slot:count-1,position:1}];result=planGeneratedSet();`);
   assert.equal(a.run('result.tracks[count-1].id'),String(count));
  }
 }
});
test('impossible fixed slots, slot collisions, missing identities, excessive protections and exact-copy locks reject explicitly',()=>{
 const a=setup(3);
 for(const locks of [
  `[{id:'3',mode:'position',slot:20,position:.8}]`,
  `[{id:'1',mode:'position',slot:0,position:0},{id:'2',mode:'position',slot:0,position:0}]`,
  `[{id:'missing',mode:'keep',position:0}]`,
  `[{id:'1',mode:'keep',position:0},{id:'1',mode:'position',slot:0,position:0}]`,
 ]){a.run(`cfg.locks=${locks}`);const before=a.run(session);assert.throws(()=>a.run('planGeneratedSet()'),/missing|locked|Conflicting/);assert.equal(a.run(session),before);}
 const b=setup();b.run(`cfg.duration=30;cfg.interval=5;cfg.locks=library.slice(0,8).map(t=>({id:t.id,mode:'keep',position:0}));`);assert.throws(()=>b.run('planGeneratedSet()'),/7 slots/);
 const c=setup(3);c.run(`library[1]={...library[0],id:'2'};cfg.locks=[{id:'1',mode:'keep',position:0},{id:'2',mode:'keep',position:1}];`);assert.throws(()=>c.run('planGeneratedSet()'),/same recording family/);
});
test('protected records outside filters stay present; soft relocation swaps without losing kept identities',()=>{
 const a=setup(7);a.run(`cfg.locks=[{id:'1',mode:'position',slot:0,position:0},{id:'2',mode:'keep',slot:1,position:1/6},{id:'3',mode:'keep',slot:2,position:2/6}];library[0].bpm=80;optimizeSoftPositions=true;movableSongSlotScore=(t,i)=>i;result=planGeneratedSet();`);
 assert.equal(a.run('result.tracks[0].id'),'1');assert.ok(a.run('result.tracks.findIndex(t=>t.id==="2")>1'));
 assert.ok(a.run('result.tracks.some(t=>t.id==="3")'));assert.equal(a.run('new Set(result.tracks.map(t=>t.id)).size'),7);
});
test('manual moves, insertions, removals and replacements cannot silently alter protected identity/slot',()=>{
 const a=setup();a.run(`protectedId=playlist[3].id;setSongLock(protectedId,'position');`);const before=a.run(session);
 a.run('moveTrack(3,5);removeTrack(3);manualChange([...playlist.map(t=>t.id),playlist[0].id],"duplicate")');assert.equal(a.run(session),before);
 a.run('setSongLock(protectedId,"keep");');const keep=a.run(session);a.run('removeTrack(playlist.findIndex(t=>t.id===protectedId))');assert.equal(a.run(session),keep);
 a.run('moveTrack(3,6)');assert.equal(a.run('playlist[6].id'),a.run('protectedId'));
 a.run('undoManualEdit()');assert.equal(a.run(session),keep);
});
test('failed render rolls back manual history as well as selected order',()=>{
 const a=setup(),before=a.run(session);a.run('render=()=>{throw Error("synthetic paint failure")};moveTrack(0,3)');assert.equal(a.run(session),before);
});
test('exact-copy dedup retains Unicode, full-length titles and version descriptors',()=>{
 const tracks=makeCatalog(7);tracks[0].title='Synthetic 夜';tracks[1].title='Synthetic 星';tracks[2].title='Synthetic Track (Original Mix)';tracks[3].title='Synthetic Track (Remix)';tracks[3].artist=tracks[2].artist;tracks[4].title='Synthetic '+ 'x'.repeat(80)+'A';tracks[5].title='Synthetic '+'x'.repeat(80)+'B';tracks[5].artist=tracks[4].artist;tracks[6]={...tracks[0],id:'7'};
 const a=makeAlpha(tracks);assert.equal(a.run('generate().length'),6);assert.ok(a.run('generate().some(t=>t.id==="2")'));assert.ok(a.run('normalize(library[2])!==normalize(library[3])'));assert.ok(a.run('normalize(library[4])!==normalize(library[5])'));
});
test('nonnumeric IDs have stable distinct jitter and reproducible profile orders',()=>{
 const tracks=makeCatalog(180).map((t,i)=>({...t,id:'synthetic-id-'+i}));const a=makeAlpha(tracks);
 assert.notEqual(a.run('hash("synthetic-id-1",4,2)'),a.run('hash("synthetic-id-2",4,2)'));
 const first=a.run('JSON.stringify(generate().map(t=>t.id))');assert.equal(a.run('JSON.stringify(generate().map(t=>t.id))'),first);
 a.run('cfg.variation++');assert.notEqual(a.run('JSON.stringify(generate().map(t=>t.id))'),first);
});
test('large synthetic catalog produces 70 unique tracks with exact late fixed slots',()=>{
 const a=makeAlpha(makeCatalog(10000));a.run(`cfg.duration=180;cfg.interval=2.5;cfg.locks=[{id:'9999',mode:'position',slot:69,position:1},{id:'10000',mode:'keep',slot:65,position:.9}];optimizeSoftPositions=true;result=planGeneratedSet();`);
 assert.equal(a.run('result.tracks.length'),70);assert.equal(a.run('result.tracks[69].id'),'9999');assert.ok(a.run('result.tracks.some(t=>t.id==="10000")'));assert.equal(a.run('new Set(result.tracks.map(t=>t.id)).size'),70);
});
