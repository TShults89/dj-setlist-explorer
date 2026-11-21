import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';

function setup(){
 const a=makeAlpha(makeCatalog(180));a.headlessRender();a.run('updateSelection()');return a;
}
const exact=a=>a.run('JSON.stringify(payloadFromSession())');
function swap(a){
 a.run("candidate=rankedReplacementCandidates(2)[0].track.id;changePin(2,candidate);");
}

test('primary Undo reverses move, swap and refresh in exact reverse order',()=>{
 const a=setup(),original=exact(a);
 a.run('moveTrack(3,5)');const moved=exact(a);
 assert.equal(a.run('latestUndoAction().entry.editLabel'),'move');
 swap(a);const swapped=exact(a);
 assert.equal(a.run('latestUndoAction().entry.editLabel'),'swap');
 a.run('refreshEntireSet()');a.flushTimers();
 assert.equal(a.run('latestUndoAction().entry.editLabel'),'refresh');
 assert.equal(a.run('undoLatestEdit()'),true);assert.equal(exact(a),swapped);
 assert.equal(a.run('undoLatestEdit()'),true);assert.equal(exact(a),moved);
 assert.equal(a.run('undoLatestEdit()'),true);assert.equal(exact(a),original);
});

test('unified Undo metadata survives exact saved-session round trip, locks and ratings',()=>{
 const a=setup(),initial=exact(a);
 a.run("setSongLock(playlist[0].id,'keep');");const locked=exact(a);
 a.run("setTrackEnergy(playlist[1].id,'9');saved=JSON.parse(encodeSessionPayload(payloadFromSession()));applyPortableSession(saved,true);");
 a.run('undoLatestEdit()');assert.equal(exact(a),locked);
 a.run('undoLatestEdit()');assert.equal(exact(a),initial);
});

test('failed and no-op commands consume no Undo; capped stacks still mark their latest push',()=>{
 const a=setup();
 a.run('moveTrack(1,2);');const before=exact(a);
 a.run("runEditorCommand(()=>{pushManualUndo();throw Error('Synthetic failed edit');});moveTrack(2,2);");
 assert.equal(exact(a),before);
 a.run("for(let i=0;i<65;i++)moveTrack(1,2);");
 assert.equal(a.run('manualUndo.length'),60);
 const order=a.run('latestUndoAction().entry.editOrder');
 a.run('moveTrack(1,2)');
 assert.ok(a.run('latestUndoAction().entry.editOrder')>order);
 assert.equal(a.run('manualUndo.length'),60);
});

test('specialist Undo retires later actions instead of resurrecting a stale future',()=>{
 const a=setup();a.run('moveTrack(3,5)');const moved=exact(a);
 swap(a);a.run('moveTrack(7,8);undoSwapEdit();');
 assert.equal(exact(a),moved);
 assert.equal(a.run('latestUndoAction().entry.editLabel'),'move');
});

test('anchored rebuild is one Undo event and failed restores keep the latest history',()=>{
 const a=setup();a.run('moveTrack(3,5);');const moved=exact(a);
 a.run('reflowAroundMoved()');
 assert.equal(a.run('latestUndoAction().kind'),'rebuild');
 a.run("normalApply=applySelectionFrame;applySelectionFrame=()=>{throw Error('Synthetic restore paint');};");
 const before=exact(a);
 assert.equal(a.run('undoLatestEdit()'),false);assert.equal(exact(a),before);
 a.run('applySelectionFrame=normalApply;undoLatestEdit();');assert.equal(exact(a),moved);
 assert.equal(a.run('latestUndoAction().entry.editLabel'),'move');
});

test('older unmarked histories retain specialist access and invalid ordering metadata is rejected',()=>{
 const a=setup();a.run('moveTrack(1,2);payload=payloadFromSession();');
 a.run('delete payload.session.history.manualUndo[0].editOrder;delete payload.session.history.manualUndo[0].editLabel;applyPortableSession(payload,true);renderUndoAction();');
 assert.equal(a.elements.get('undoOrder').textContent,'Choose older Undo…');
 assert.equal(a.run('latestUndoAction()'),undefined);
 swap(a);a.run('undoManualEdit();');assert.equal(a.run('swapUndo.length'),0);
 a.run("moveTrack(1,2);bad=payloadFromSession();bad.session.history.manualUndo[0].editOrder=-1");
 assert.throws(()=>a.run('validateSessionPayload(bad)'),/sequence/);
});

test('already-fixed rebuild which changes no frame does not hide older edit',()=>{
 const a=setup();
 a.run("moveTrack(3,5);for(const t of playlist)setSongLock(t.id,'position');");
 const frame=a.run('JSON.stringify(selectionFrame())'),history=exact(a),order=a.run('latestUndoAction().entry.editOrder');
 a.run('reflowAroundMoved()');
 assert.equal(a.run('JSON.stringify(selectionFrame())'),frame);
 assert.equal(a.run('latestUndoAction().entry.editOrder'),order);
 assert.equal(exact(a),history);
});

test('valid legacy frame-only histories retain valid aligned storage after marked Undo',()=>{
 const a=setup();
 a.run("moveTrack(3,5);old=payloadFromSession();delete old.session.history.manualUndo[0].editOrder;delete old.session.history.manualUndo[0].editLabel;old.session.history.lockUndo=[];applyPortableSession(old,true);");
 a.run('moveTrack(5,6);undoLatestEdit();');
 assert.doesNotThrow(()=>a.run('encodeSessionPayload(payloadFromSession())'));
});

test('chronological validation does not treat nonnumeric TrackIDs as metadata fields',()=>{
 const tracks=makeCatalog(180);tracks[0].id='editOrder';tracks[1].id='editLabel';
 const a=setup(tracks);
 a.run("setTrackEnergy('editOrder','9');setTrackEnergy('editLabel','8');moveTrack(3,5);");
 assert.doesNotThrow(()=>a.run('encodeSessionPayload(payloadFromSession())'));
});

test('several restored sparse legacy frames retain usable repeated Undo',()=>{
 const a=setup(),initial=a.run('JSON.stringify(selectionFrame())');
 a.run('moveTrack(3,5);');const moved=a.run('JSON.stringify(selectionFrame())');
 a.run("moveTrack(7,8);old=payloadFromSession();for(const h of old.session.history.manualUndo){delete h.editOrder;delete h.editLabel;}old.session.history.lockUndo=[];applyPortableSession(old,true);");
 a.run('moveTrack(5,6);undoLatestEdit();encodeSessionPayload(payloadFromSession());undoManualEdit();encodeSessionPayload(payloadFromSession());');
 assert.equal(a.run('JSON.stringify(selectionFrame())'),moved);
 a.run('undoManualEdit();encodeSessionPayload(payloadFromSession());');
 assert.equal(a.run('JSON.stringify(selectionFrame())'),initial);
});
