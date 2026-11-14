import test from 'node:test';
import assert from 'node:assert/strict';
import { makeAlpha } from '../helpers/alpha-vm.mjs';

function setup(){const a=makeAlpha();a.headlessRender();a.run(`render();cfg.manualOrder=playlist.map(t=>t.id);cfg.locks=[{id:playlist[0].id,mode:'keep',position:0,slot:0}];cfg.energyRatings={[playlist[0].id]:8};manualUndo=[null];cfg.refreshHistory=[playlist.map(t=>t.id)];`);return a;}
const state=`JSON.stringify({library,cfg,playlist,manualUndo,lockUndo,swapUndo,lastFullRefresh,autoSnapshot,autoSnapshotFingerprint,libraryInfo})`;
test('overlapping IDs in new collections cannot inherit constraints or ratings; full undo restores session',()=>{
 const a=setup(),before=a.run(state);
 a.run(`originalScope=collectionScope();applyLibrary(library.map(t=>({...t,title:'Synthetic Other '+t.id})),{name:'Synthetic B'});`);
 assert.notEqual(a.run('collectionScope()'),a.run('originalScope'));
 assert.equal(a.run('cfg.locks.length'),0);assert.equal(a.run('Object.keys(cfg.energyRatings).length'),0);
 assert.equal(a.run('manualUndo.length'),0);
 a.run('undoLibraryImport()');assert.equal(a.run(state),before);
});
test('confirmed collection update keeps namespace and exact set, while metadata revision changes',()=>{
 const a=setup();a.run(`scopeBefore=collectionScope();idsBefore=playlist.map(t=>t.id);revisionBefore=catalogFingerprint(library);applyLibrary(library.map(t=>({...t,bpm:t.bpm+1})),{name:'Synthetic update'},true,true);`);
 assert.equal(a.run('collectionScope()'),a.run('scopeBefore'));
 assert.equal(a.run('JSON.stringify(playlist.map(t=>t.id))'),a.run('JSON.stringify(idsBefore)'));
 assert.notEqual(a.run('catalogFingerprint(library)'),a.run('revisionBefore'));
 assert.equal(a.run('manualUndo.length'),1);
});
test('confirmed update reports incompatible edit history and Import Undo restores it',()=>{
 const a=makeAlpha();a.headlessRender();
 const result=a.run(`(()=>{
  updateSelection();const removed=playlist[0].id;removeTrack(0);
  const old=JSON.stringify(historyFrame());let warned=false;
  applyLibrary(library.filter(t=>t.id!==removed),{name:'Synthetic update'},true,true,{onHistoryReset:()=>{warned=true;}});
  const cleared=manualUndo.length===0&&!library.some(t=>t.id===removed);
  undoLibraryImport();
  return cleared&&warned&&JSON.stringify(historyFrame())===old&&library.some(t=>t.id===removed);
 })()`);
 assert.ok(result);
});
for(const mode of ['removed','changed','reassigned'])test(`unresolved ${mode} source IDs cancel confirmed update without mutation`,()=>{
 const a=setup(),before=a.run(state);a.context.mode=mode;
 assert.throws(()=>a.run(`applyLibrary(library.filter(t=>mode!=='removed'||t.id!==cfg.locks[0].id).map(t=>({...t,...(t.id===cfg.locks[0].id?(mode==='reassigned'?{title:'Synthetic Different'}:{id:'changed-id'}):{})})),{name:'Synthetic update'},true,true)`),/Unresolved/);
 assert.equal(a.run(state),before);
});
test('render failure rolls back all memory and existing undo snapshot',()=>{
 const a=setup();a.run(`applyLibrary(library.map(t=>({...t})),{name:'Synthetic initial'});`);const before=a.run(state);
 a.run(`previousUndo=undoState;render=()=>{cfg.variation=999;playlist=[];throw Error('render failure')};`);
 assert.throws(()=>a.run(`applyLibrary(library.map(t=>({...t})),{name:'Synthetic failure'})`),/render failure/);
 assert.equal(a.run(state),before);assert.ok(a.run('undoState===previousUndo'));
});
test('catalog validation rejects duplicate, missing, unsafe IDs and nonfinite numeric fields',()=>{
 const a=setup();for(const mutation of [`[library[0],library[0]]`,`[{...library[0],id:''}]`,`[{...library[0],id:'__proto__'}]`,`[{...library[0],bpm:Infinity}]`,`[{...library[0],seconds:-1}]`,`[{...library[0],plays:'1'}]`]){
  const before=a.run(state);assert.throws(()=>a.run(`applyLibrary(${mutation},{name:'Synthetic invalid'})`));assert.equal(a.run(state),before);
 }
});
test('track storage is scoped; colliding IDs cannot load prior collection annotations',()=>{
 const a=setup();a.run(`saveSongLocks();oldKey=scopedStorageKey(SONG_LOCK_STORAGE);applyLibrary(library.map(t=>({...t})),{name:'Synthetic B'});loadSongLocks();`);
 assert.equal(a.run('cfg.locks.length'),0);assert.notEqual(a.run('scopedStorageKey(SONG_LOCK_STORAGE)'),a.run('oldKey'));
});
test('saved state rejects malformed controls and uncertain legacy references',()=>{
 const a=setup();for(const input of [`{profile:'bad'}`,`{duration:Infinity}`,`{locks:[{id:'1',position:2}]}`,`{savedPlaylist:['1','1']}`,`{energyRatings:{'1':'8'}}`,`{refreshHistory:{}}`])assert.throws(()=>a.run(`validateSavedControls(${input})`));
 assert.throws(()=>a.run(`reconcileReferences(library.map(t=>({...t,title:'Synthetic Unrelated'})),library,{savedPlaylist:['1']})`),/Unresolved/);
});
