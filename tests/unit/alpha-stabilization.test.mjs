import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog,alphaCatalog} from '../helpers/synthetic.mjs';
const plain=x=>JSON.parse(JSON.stringify(x));
function setup(tracks=makeCatalog()){const a=makeAlpha(tracks);a.headlessRender();a.run('render=()=>{};updateSelection()');return a;}
function refresh(a){a.run('refreshEntireSet()');a.flushTimers();}
const state='JSON.stringify({frame:selectionFrame(),history:historyFrame()})';

test('recording families ignore duration/format and common edition metadata, retain credited remixes and Unicode',()=>{
 const a=makeAlpha(alphaCatalog());
 for(const [left,right] of [[0,1],[0,2],[0,3],[0,4],[5,6],[10,11]])assert.equal(a.run(`recordingKey(library[${left}])`),a.run(`recordingKey(library[${right}])`));
 for(const i of [5,7,8,9])assert.notEqual(a.run('recordingKey(library[0])'),a.run(`recordingKey(library[${i}])`));
 for(const [title,other] of [['Synthetic किताब','Synthetic कतब'],['Synthetic 夜','Synthetic 星'],['Synthetic Signal (Dub)','Synthetic Signal'],['Synthetic Signal (Live)','Synthetic Signal'],['Synthetic Signal (Acapella)','Synthetic Signal'],['Synthetic Signal (Mystery Version)','Synthetic Signal'],['Synthetic '+ 'x'.repeat(100)+'a','Synthetic '+ 'x'.repeat(100)+'b']]){
  a.context.input=[title,other];assert.ok(a.run('recordingKey({title:input[0],artist:"Fictional 音"})!==recordingKey({title:input[1],artist:"Fictional 音"})'));
 }
 for(const edition of ['Clean','Dirty','DJ Intro','DJ Outro','Remastered 2024','2024 Remaster','Radio Version','Extended Edit']){a.context.edition=edition;assert.ok(a.run('recordingKey({title:"Synthetic Signal ("+edition+")",artist:"Fictional One"})===recordingKey({title:"Synthetic Signal",artist:"Fictional One"})'));}
 assert.ok(a.run('recordingKey({id:"a",title:"Untitled",artist:""})!==recordingKey({id:"b",title:"Untitled",artist:""})'));
 // Cache does not retain stale metadata when a catalog is updated.
 a.run('oldKey=recordingKey(library[0]);library[0].title="Synthetic Other"');assert.notEqual(a.run('recordingKey(library[0])'),a.run('oldKey'));
});

test('sparse duplicate catalog selects one representative per family, keeps protected representative, reports shortage',()=>{
 const tracks=alphaCatalog().slice(0,12),a=setup(tracks);
 assert.equal(a.run('playlist.length'),6);assert.equal(a.run('new Set(playlist.map(recordingKey)).size'),6);
 a.run('cfg.locks=[{id:"4",mode:"keep",position:0}];updateSelection()');assert.ok(a.run('playlist.some(t=>t.id==="4")'));
 assert.match(a.run('selectionDiagnostics.join(" ")'),/Short set/);
 a.run('cfg.locks.push({id:"1",mode:"keep",position:1});');const before=a.run(state);refresh(a);assert.equal(a.run(state),before);assert.match(a.elements.get('refreshResult').textContent,/same recording family/);
 a.run('cfg.locks=[{id:"4",mode:"position",position:1,slot:24}]');assert.throws(()=>a.run('planGeneratedSet()'),/only 6 distinct/);
});

test('refresh reuses better fits instead of forcing a distant fresh pool, and restores history exactly',()=>{
 const a=setup(makeCatalog(75));a.run('first=playlist.map(t=>t.id)');refresh(a);a.run('second=playlist.map(t=>t.id);library.forEach(t=>{if(!first.includes(t.id)&&!second.includes(t.id))Object.assign(t,{bpm:109,key:"3A",genre:"",bitrate:128,seconds:101});})');
 const before=a.run(state);refresh(a);
 assert.equal(a.run('playlist.filter(t=>!first.includes(t.id)&&!second.includes(t.id)).length'),0);
 assert.match(a.elements.get('refreshResult').textContent,/25 recent recordings reused.*musical fit/);
 a.run('restoreLastFullSet()');assert.equal(a.run(state),before);
});

test('when musical fit is equal, fallback uses fresh then oldest families and preserves fixed choices',()=>{
 const a=setup(makeCatalog(55).map(t=>({...t,bpm:126,key:'8A',genre:'Tech House',artist:'Fictional One'})));
 a.run('hash=()=>0;updateSelection();first=playlist.map(t=>t.id)');refresh(a);a.run('second=playlist.map(t=>t.id)');refresh(a);
 assert.equal(a.run('playlist.filter(t=>!first.includes(t.id)&&!second.includes(t.id)).length'),5);
 assert.equal(a.run('playlist.filter(t=>first.includes(t.id)).length'),20);
 assert.equal(a.run('playlist.filter(t=>second.includes(t.id)).length'),0);
 assert.match(a.elements.get('refreshResult').textContent,/20 recent recordings reused/);
 const tiny=setup(makeCatalog(3));tiny.run('cfg.locks=[{id:playlist[2].id,mode:"position",slot:2,position:1}]');refresh(tiny);
 assert.equal(tiny.run('playlist.length'),3);assert.equal(tiny.run('new Set(playlist.map(recordingKey)).size'),3);
 assert.match(tiny.elements.get('refreshResult').textContent,/Short set|recent recordings reused/);
});

test('history rotation follows alternate IDs in a family and honors discovery windows',()=>{
 const a=setup(alphaCatalog());
 a.run('cfg.refreshHistory=[["1"]];cfg.refreshAvoid=[];ranks=recordingRecency()');
 assert.ok(a.run('library.slice(0,5).every(t=>ranks.has(recordingKey(t)))'));assert.ok(a.run('!ranks.has(recordingKey(library[5]))'));
 a.run('cfg.refreshHistory=[["90"],["91"],["1"]];cfg.discovery="balanced"');assert.ok(a.run('!recordingRecency().has(recordingKey(library[0]))'));
 a.run('cfg.discovery="fresh"');assert.ok(a.run('recordingRecency().has(recordingKey(library[0]))'));
});

test('manual add, swap and commands reject new equivalents; older saved equivalent selections reopen exactly',()=>{
 const a=setup(alphaCatalog());
 a.run('cfg.manualOrder=["1","6","8","9","10"];updateSelection()');
 assert.equal(a.run('addEligibility(library[3])'),'Already in set');assert.equal(a.run('swapEligibility(library[3],1)'),'Already in the running order');
 const before=a.run(state);a.run('manualChange(["1","4","6","8","9","10"],"duplicate")');assert.equal(a.run(state),before);
 // Older snapshots may already contain common edits. Do not silently deduplicate.
 a.run('legacyFrame={cfg:{...cfg,manualOrder:null},playlist:["1","4","6"]};applySelectionFrame(legacyFrame)');
 assert.deepEqual(plain(a.run('playlist.map(t=>t.id)')),['1','4','6']);assert.match(a.run('selectionDiagnostics.join(" ")'),/equivalent recordings/);
 a.run('moveTrack(0,2);undoManualEdit()');assert.deepEqual(plain(a.run('playlist.map(t=>t.id)')),['1','4','6']);
 a.run('cfg.locks=[];cfg.pins=[]');refresh(a);assert.equal(a.run('playlist.length'),25);assert.equal(a.run('new Set(playlist.map(recordingKey)).size'),25);
});

test('all 11 profiles x 60/90/120 minutes retain protections, discovery and musical scoring',()=>{
 const a=setup(makeCatalog(180).map(t=>({...t,bpm:126,key:'8A',genre:'Tech House',artist:'Fictional One'})));
 for(const profile of a.run('Object.keys(shapes)'))for(const duration of [60,90,120]){
  a.context.parameters={profile,duration};
  a.run('cfg={...DEFAULT_SETTINGS,...parameters};lastFullRefresh=null;manualUndo=[];lockUndo=[];swapUndo=[];lastReflow=null;moveAssist=null;cfg.preferredArtists=["Fictional Producer 01"];updateSelection();fixed=playlist[3].id;kept=playlist[7].id;pinned=playlist[10].id;cfg.locks=[{id:fixed,mode:"position",slot:3,position:0},{id:kept,mode:"keep",slot:7,position:.3}];cfg.pins=[{id:pinned,slot:10,position:.4}];seenKeys=new Set(playlist.map(recordingKey))');
  for(let round=0;round<1;round++){
   refresh(a);assert.equal(a.run('playlist.length'),Math.round(duration/3.6));
   assert.ok(a.run('playlist[3].id===fixed&&playlist[10].id===pinned&&playlist.some(t=>t.id===kept)'));
   assert.ok(a.run('playlist.filter(t=>![fixed,kept,pinned].includes(t.id)).every(t=>!seenKeys.has(recordingKey(t)))'));
   assert.ok(a.run('playlist.every(t=>filterPool().includes(t)&&Number.isFinite(quality(t))&&Number.isFinite(preferenceImpact(t)))'));
   a.run('playlist.forEach(t=>seenKeys.add(recordingKey(t)))');
  }
 }
});

test('10000-track family-heavy catalog generates 70 unique families deterministically',()=>{
 const tracks=makeCatalog(10000).map((t,i)=>({...t,title:`Synthetic Family ${Math.floor(i/4)}`+(i%4?' (Extended Mix)':''),artist:`Fictional Producer ${Math.floor(i/4)%18}`,seconds:360+i%4}));
 const a=setup(tracks);a.run('cfg.duration=180;cfg.interval=2.5;result=planGeneratedSet();expected=result.tracks.map(t=>t.id)');
 assert.equal(a.run('result.tracks.length'),70);assert.equal(a.run('new Set(result.tracks.map(recordingKey)).size'),70);assert.deepEqual(plain(a.run('planGeneratedSet().tracks.map(t=>t.id)')),plain(a.run('expected')));
});

test('within a recency tier, existing BPM/key transition scoring still chooses compatible neighbors',()=>{
 const tracks=makeCatalog(3).map(t=>({...t,bpm:126,key:'8A',genre:'Tech House',artist:'Fictional One'}));tracks[2].key='1B';
 const a=makeAlpha(tracks);a.run('cfg.locks=[{id:"1",mode:"position",slot:0,position:0}];hash=()=>0;smoothUnprotectedOrder=()=>{};result=planGeneratedSet()');
 assert.equal(a.run('result.tracks[1].id'),'2');
});
