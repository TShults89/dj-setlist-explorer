import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';

function setup(){const a=makeAlpha(makeCatalog(180));a.headlessRender();a.run('updateSelection()');return a;}
const exact=a=>a.run('JSON.stringify(payloadFromSession())');
function reopen(a){const b=setup();b.context.saved=JSON.parse(exact(a));b.run('applyPortableSession(saved,true)');return b;}

test('U01 reopened manual tail cannot hide any prior numbered edit; repeated older Undo remains exact',()=>{
 const a=setup(),states=[exact(a)];
 for(const action of ['moveTrack(1,2)',"setSongLock(playlist[6].id,'keep')",'moveTrack(3,4)']){a.run(action);states.push(exact(a));}
 const b=reopen(a);assert.equal(b.run('editSequence'),0);
 b.run('moveTrack(2,3)');assert.equal(b.run('manualUndo.at(-1).editOrder'),4);
 for(const expected of [...states].reverse()){b.run('undoLatestEdit()');assert.equal(exact(b),expected);}
});

test('U01 order allocation checks every retained stack entry and nested refresh/rebuild history',()=>{
 const a=setup();
 a.run(`manualUndo=[{editOrder:90},{editOrder:2},{frame:{}}];swapUndo=[{editOrder:80},{editOrder:3}];
  lastFullRefresh={editOrder:4,history:{manualUndo:[{editOrder:120}],swapUndo:[],lastFullRefresh:{editOrder:110,history:{manualUndo:[],swapUndo:[{editOrder:150}]}}}};
  lastReflow={manualUndo:[{editOrder:200}],swapUndo:[],history:{manualUndo:[],swapUndo:[{editOrder:170}]}};`);
 const before=a.run('JSON.stringify(historyFrame())');assert.equal(a.run('nextEditOrder()'),201);
 assert.equal(a.run('JSON.stringify(historyFrame())'),before);
 a.run('manualUndo=[];swapUndo=[];lastFullRefresh=null;lastReflow=null');assert.equal(a.run('nextEditOrder()'),202);
});

test('U01 fresh hydration preserves exact mixed manual/swap/rebuild/refresh histories on new edit and Undo',async t=>{
 const actions=["setSongLock(playlist[0].id,'keep')",'moveTrack(3,5)',"changePin(2,rankedReplacementCandidates(2)[0].track.id)",'moveTrack(6,7)','reflowAroundMoved()','refreshEntireSet()'];
 for(let i=0;i<actions.length;i++)await t.test(actions[i],()=>{
  const a=setup();for(const action of actions.slice(0,i+1)){a.run(action);a.flushTimers();}const b=reopen(a),before=exact(b);
  b.run('moveTrack(8,9);undoLatestEdit()');const actual=exact(b);
  const prior=JSON.parse(before).session.history,after=JSON.parse(actual).session.history;
  const changed=Object.keys(prior).filter(key=>JSON.stringify(prior[key])!==JSON.stringify(after[key]));
  assert.ok(actual===before,'Exact history differs after '+actions[i]+': '+changed.join(', '));
 });
});

test('U01 history retired by a command still bounds the order through its rollback snapshot',()=>{
 const a=setup();a.run('moveTrack(1,2);manualUndo[0].editOrder=200;before=captureSession();manualUndo=[];lockUndo=[];editSequence=0');
 assert.equal(a.run('nextEditOrder(before)'),201);
 assert.equal(a.run('manualUndo.length'),0);
});

test('U01 legacy unnumbered entries are unchanged and retain specialist Undo after a fresh marked edit',()=>{
 const a=setup(),initial=a.run('JSON.stringify(selectionFrame())');a.run('moveTrack(1,2)');const moved=a.run('JSON.stringify(selectionFrame())');a.run('moveTrack(3,4)');
 const payload=JSON.parse(exact(a));for(const entry of payload.session.history.manualUndo){delete entry.editOrder;delete entry.editLabel;}
 const b=setup();b.context.saved=payload;b.run('applyPortableSession(saved,true)');const before=exact(b);
 b.run('moveTrack(5,6);undoLatestEdit()');assert.equal(exact(b),before);assert.equal(b.run('latestUndoAction()'),undefined);
 b.run('undoManualEdit()');assert.equal(b.run('JSON.stringify(selectionFrame())'),moved);b.run('undoManualEdit()');assert.equal(b.run('JSON.stringify(selectionFrame())'),initial);
});

test('U01 sequence overflow refuses the edit atomically without poisoning the high-water counter',()=>{
 const a=setup();a.run('moveTrack(1,2);manualUndo[0].editOrder=Number.MAX_SAFE_INTEGER;editSequence=7');const before=exact(a);
 assert.equal(a.run('moveTrack(3,4)'),undefined);assert.equal(exact(a),before);assert.equal(a.run('editSequence'),7);
 assert.match(a.elements.get('libraryImportMessage').textContent||a.elements.get('notify').textContent,/sequence is full/);
 a.run('manualUndo[0].editOrder=8');assert.equal(a.run('nextEditOrder()'),9);
});

test('U01 invalid action markers reject safely; old unmarked frames are not assigned invented chronology',()=>{
 const a=setup();
 for(const value of ['0','-1','1.5','Number.MAX_SAFE_INTEGER+1',"'99'",'NaN','Infinity']){
  a.run('manualUndo=[{editOrder:'+value+'}];swapUndo=[];lastFullRefresh=null;lastReflow=null;editSequence=3');
  assert.throws(()=>a.run('nextEditOrder()'),/Invalid edit sequence/);assert.equal(a.run('editSequence'),3);
 }
 a.run('manualUndo=[null,["1","2"],{frame:{}}];');assert.equal(a.run('nextEditOrder()'),4);
});

test('U01 persisted invalid markers stay rejected and failed commands retain all histories',()=>{
 const a=setup();a.run('moveTrack(1,2)');const before=exact(a);
 for(const order of [0,-1,1.2,Number.MAX_SAFE_INTEGER+1,'9']){
  a.context.bad=JSON.parse(before);a.context.bad.session.history.manualUndo[0].editOrder=order;
  assert.throws(()=>a.run('applySessionChange(()=>applyPortableSession(bad,true))'),/sequence/);assert.equal(exact(a),before);
 }
 a.run("runEditorCommand(()=>{pushManualUndo();cfg.setName='Synthetic failed edit';recordEditAction(captureSession(),null,null,'move');throw Error('Synthetic after allocation failure');})");assert.equal(exact(a),before);
});

test('U01 addendum transfers one specialist snapshot and restores its exact payload and function',()=>{
 const a=setup();a.run('moveTrack(3,5)');const moved=exact(a);a.run('reflowAroundMoved()');const rebuilt=exact(a),snapshot=a.run('JSON.stringify(lastReflow)');
 a.run('moveTrack(8,9)');assert.equal(a.run('lastReflow'),null);assert.equal(a.run('JSON.stringify(manualUndo.at(-1).editLastReflow)'),snapshot);
 assert.equal(a.run('manualUndo.filter(v=>Object.hasOwn(v,"editLastReflow")).length'),1);
 a.run('moveTrack(10,11)');assert.equal(a.run('Object.hasOwn(manualUndo.at(-1),"editLastReflow")'),false);
 a.run('undoLatestEdit();undoLatestEdit()');assert.equal(exact(a),rebuilt);
 assert.equal(a.run('restorePreReflow()'),true);assert.equal(exact(a),moved);
});

test('U01 addendum optional metadata round trips and chronology sees its hidden marker',()=>{
 const a=setup();a.run('moveTrack(3,5);reflowAroundMoved();moveTrack(8,9)');const before=exact(a),b=reopen(a);assert.equal(exact(b),before);
 b.run('manualUndo.at(-1).editLastReflow.editOrder=200;editSequence=0');assert.equal(b.run('nextEditOrder()'),201);
 assert.doesNotThrow(()=>b.run('parseSessionPayload(encodeSessionPayload(payloadFromSession()))'));
});

test('U01 addendum refuses malformed, cyclic and missing-track optional snapshots without changing work',()=>{
 const a=setup();a.run('moveTrack(3,5);reflowAroundMoved();moveTrack(8,9)');const before=exact(a);
 for(const invalid of [null,[],{},'not a snapshot']){
  a.context.bad=JSON.parse(before);a.context.bad.session.history.manualUndo.at(-1).editLastReflow=invalid;
  assert.throws(()=>a.run('applySessionChange(()=>applyPortableSession(bad,true))'),/prior rebuild/);assert.equal(exact(a),before);
 }
 for(const mutation of ["bad.session.history.manualUndo.at(-1).editLastReflow.editOrder=-1", "bad.session.history.manualUndo.at(-1).editLastReflow.frame.playlist[0]='MISSING-SYNTHETIC-ID'",'bad.session.history.manualUndo.at(-1).editLastReflow=bad.session.history.manualUndo.at(-1)']){
  a.context.bad=JSON.parse(before);a.run(mutation);assert.throws(()=>a.run('applySessionChange(()=>applyPortableSession(bad,true))'));assert.equal(exact(a),before);
 }
});

test('U01 addendum failed Undo keeps the exact transferred snapshot for retry',()=>{
 const a=setup();a.run('moveTrack(3,5);reflowAroundMoved()');const rebuilt=exact(a);a.run('moveTrack(8,9)');const before=exact(a);
 a.run("normalApply=applySelectionFrame;applySelectionFrame=()=>{throw Error('Synthetic specialist restore failure');}");
 assert.throws(()=>a.run('undoLatestEdit()'),/Synthetic specialist/);assert.equal(exact(a),before);
 a.run('applySelectionFrame=normalApply;undoLatestEdit()');assert.equal(exact(a),rebuilt);
});

test('U01 addendum unnumbered specialist records retain their existing restore behavior',()=>{
 const a=setup();a.run('moveTrack(3,5);delete manualUndo[0].editOrder;delete manualUndo[0].editLabel;delete manualUndo[0].editMoveAssist;editSequence=0');const moved=exact(a);
 a.run('reflowAroundMoved();delete lastReflow.editOrder;delete lastReflow.editLabel');const rebuilt=exact(a);
 a.run('moveTrack(8,9);undoLatestEdit()');assert.equal(exact(a),rebuilt);assert.equal(a.run('lastReflow.editOrder'),undefined);
 assert.equal(a.run('restorePreReflow()'),true);assert.equal(exact(a),moved);
});

test('U01 addendum repeated Move/Undo has stable snapshot size; deep new history refuses atomically',t=>{
 const a=setup();a.run('moveTrack(3,5);reflowAroundMoved()');const before=exact(a);
 for(let i=0;i<12;i++){a.run('moveTrack(8,9);undoLatestEdit()');assert.equal(exact(a),before);}
 let refused=false,success=0;
 for(let i=0;i<12;i++){
  const prior=exact(a);a.run('free=playlist.findIndex((t,i)=>i>0&&i<playlist.length-1&&!selectedLock(t.id)&&!selectedLock(playlist[i+1].id));moveTrack(free,free+1)');
  if(exact(a)===prior){refused=true;assert.match(a.elements.get('libraryImportMessage').textContent,/too complex|45 MB/);break;}
  const moved=exact(a);a.run('reflowAroundMoved()');
  if(exact(a)===moved){refused=true;assert.match(a.elements.get('libraryImportMessage').textContent,/too complex|45 MB/);assert.doesNotThrow(()=>a.run('encodeSessionPayload(payloadFromSession())'));break;}success++;
 }
 assert.ok(refused,'Bounded history limit must refuse rather than silently drop snapshots');assert.ok(success>=1);
 t.diagnostic(JSON.stringify({stableMoveUndoCycles:12,successfulAdditionalRebuilds:success,retainedBytes:a.run('encodeSessionPayload(payloadFromSession()).length'),notice:a.elements.get('libraryImportMessage').textContent}));
});

test('U01 addendum real 45 MB boundary rejects a new snapshot-bearing edit with exact rollback',()=>{
 const a=setup();a.run(`moveTrack(3,5);reflowAroundMoved();sizeBeforePadding=encodeSessionPayload(payloadFromSession()).length;
  lastReflow.syntheticPadding='x'.repeat(45000000-sizeBeforePadding-300);protectedText=encodeSessionPayload(payloadFromSession());`);
 assert.ok(a.run('protectedText.length<45000000'));
 a.run('moveTrack(8,9)');assert.equal(a.run('JSON.stringify(payloadFromSession())===protectedText'),true);
 assert.match(a.elements.get('libraryImportMessage').textContent,/45 MB/);
});

test('U01 addendum metadata name remains usable as a TrackID and manual rating key',()=>{
 const tracks=makeCatalog(180);tracks[0].id='editLastReflow';const a=makeAlpha(tracks);a.headlessRender();a.run("updateSelection();setTrackEnergy('editLastReflow','8');moveTrack(3,5);reflowAroundMoved();moveTrack(8,9)");
 assert.doesNotThrow(()=>a.run('encodeSessionPayload(payloadFromSession())'));assert.equal(a.run('cfg.energyRatings.editLastReflow'),8);
});
