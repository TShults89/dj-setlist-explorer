import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';

for(const size of [3206,10000])test('Swap '+size+' tracks changes only the selected automatic or manual slot and Undo restores it',()=>{
 const a=makeAlpha(makeCatalog(size));a.headlessRender();a.run('updateSelection()');
 for(const manual of [false,true]){
  a.context.manual=manual;
  a.run("if(manual)moveTrack(3,4);before=selectionFrame();candidate=rankedReplacementCandidates(0)[0].track.id;changePin(0,candidate);");
  const original=Array.from(a.run('before.playlist')),actual=Array.from(a.run('playlist.map(track=>track.id)'));
  const expected=[...original];expected[0]=a.run('candidate');
  assert.deepEqual(actual,expected);
  assert.equal(a.run('pinSnapshot().find(pin=>pin.id===candidate).slot'),0);
  assert.equal(a.run('Array.isArray(cfg.manualOrder)'),manual);
  a.run('undoSwapEdit()');
  assert.deepEqual(Array.from(a.run('playlist.map(track=>track.id)')),original);
 }
});
