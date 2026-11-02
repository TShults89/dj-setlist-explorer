import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {replacementCatalog} from '../helpers/synthetic.mjs';
const plain=value=>JSON.parse(JSON.stringify(value));
const frame='JSON.stringify({frame:selectionFrame(),history:historyFrame()})';
function setup(tracks=replacementCatalog()){
 const app=makeAlpha(tracks);app.headlessRender();app.run('cfg.manualOrder=["1","2","3"];updateSelection()');return app;
}
test('suggested alternatives fill 12 distinct families with the highest-scoring eligible copy',()=>{
 const a=setup(),before=a.run(frame);a.run('result=rankedReplacementCandidates(1);swapSlot=1;swapTab="suggested";showSwapOptions()');
 assert.equal(a.run('result.length'),12);assert.equal(a.run('new Set(result.map(r=>recordingKey(r.track))).size'),12);
 assert.ok(a.run('result.some(r=>r.track.id==="22")&&!result.some(r=>Number(r.track.id)>=7&&Number(r.track.id)<22)'));
 assert.ok(a.run('result.every(r=>recordingKey(r.track)!==recordingKey(playlist[1]))'));
 assert.ok(a.run('result.every((r,i)=>!i||r.metric.score<=result[i-1].metric.score)'));
 assert.equal([...a.elements.get('swapResults').innerHTML.matchAll(/data-use-track=/g)].length,12);
 assert.equal(a.run(frame),before);assert.equal(a.run('library.length'),80);
});
test('current-family copies are rejected at command time without changing pins or undo',()=>{
 const a=setup(),before=a.run(frame);
 assert.equal(a.run('swapEligibility(library[1],1)'),'Already at this position');
 for(const index of [3,4,5]){
  assert.equal(a.run(`swapEligibility(library[${index}],1)`),'Equivalent recording already at this position');
  a.run(`changePin(1,library[${index}].id)`);assert.equal(a.run(frame),before);
 }
 assert.equal(a.run('swapEligibility(library[32],1)'),'Already in the running order');
 assert.equal(a.run('swapEligibility(library[32],0)'),'Equivalent recording already at this position');
});
test('ineligible highest copy is skipped and equal-score ties retain original pool order',()=>{
 const a=setup();a.run('library[21].stream=true;result=rankedReplacementCandidates(1)');
 assert.ok(a.run('!result.some(r=>r.track.id==="22")&&result.some(r=>r.track.id==="7")'));
 a.run('library[6].sample=true;result=rankedReplacementCandidates(1)');
 assert.ok(a.run('!result.some(r=>r.track.id==="7")&&result.some(r=>r.track.id==="8")'));
});
test('matching is unchanged: equivalent editions group while credited versions and uncertain records remain distinct',()=>{
 const a=setup();a.run('result=rankedReplacementCandidates(1,()=>true,100);chosenIds=new Set(result.map(r=>r.track.id))');
 assert.equal(a.run('recordingKey(library[22])'),a.run('recordingKey(library[23])'));
 assert.ok(a.run('chosenIds.has("23")&&!chosenIds.has("24")'));
 for(const id of ['25','26','27','28','29','30','31','32','35','36'])assert.ok(a.run(`chosenIds.has("${id}")`),id);
 a.run('library.push({...library[1],id:"current:distinct",title:"Synthetic Current Signal (Cobalt Remix)"})');
 assert.equal(a.run('swapEligibility(library.at(-1),1)'),'');
 const before=a.run(frame);a.run('changePin(1,"current:distinct");undoSwapEdit()');assert.equal(a.run(frame),before);
});
test('neighbor lists deduplicate per target, preserve direct-artist rules and recheck after a choice',()=>{
 const a=setup();
 for(const slot of [0,2]){
  a.run(`result=neighborCandidates(${slot})`);assert.equal(a.run('result.length'),3);assert.equal(a.run('new Set(result.map(r=>recordingKey(r.track))).size'),3);
  assert.ok(a.run(`result.every(r=>recordingKey(r.track)!==recordingKey(playlist[${slot}]))`));
 }
 assert.deepEqual(plain(a.run('neighborCandidates(-1)')),[]);assert.deepEqual(plain(a.run('neighborCandidates(3)')),[]);
 a.run('changePin(0,"22");result=neighborCandidates(2)');assert.ok(a.run('result.every(r=>recordingKey(r.track)!==recordingKey(library[21]))'));
 const before=a.run(frame);a.run('changePin(2,"7")');assert.equal(a.run(frame),before);
 a.run('undoSwapEdit();cfg.preferredArtists=["Fictional Twin"];cfg.featureArtists=false;buildProfiles();result=neighborCandidates(0)');assert.ok(a.run('result.every(r=>r.track.artist!=="Fictional Twin")'));
});
test('sparse families return only real alternatives and protected targets return none',()=>{
 const a=setup(replacementCatalog().slice(0,22));a.run('result=rankedReplacementCandidates(1)');assert.equal(a.run('result.length'),1);assert.equal(a.run('result[0].track.id'),'22');
 a.run('cfg.locks=[{id:"2",mode:"keep",slot:1,position:.5}];result=rankedReplacementCandidates(1)');assert.equal(a.run('result.length'),0);assert.equal(a.run('neighborCandidates(1).length'),0);
});
test('10000-entry duplicate-heavy pools keep stable unique recommendations without altering the library',()=>{
 const a=setup(replacementCatalog(10000));a.run('library.forEach((t,i)=>{if(i>=40){t.title="Synthetic Large Family "+Math.floor(i/5)+(i%5?" (Extended Mix)":"");t.artist="Fictional Large";}});before=JSON.stringify(library);result=rankedReplacementCandidates(1);expected=result.map(r=>r.track.id)');
 assert.equal(a.run('result.length'),12);assert.equal(a.run('new Set(result.map(r=>recordingKey(r.track))).size'),12);
 assert.deepEqual(plain(a.run('rankedReplacementCandidates(1).map(r=>r.track.id)')),plain(a.run('expected')));
 // Duplicate ID entries cannot be presented twice even in a synthetic repeated pool.
 a.run('originalPool=filterPool;filterPool=()=>{const tracks=originalPool();return [...tracks,...tracks]};result=rankedReplacementCandidates(1)');
 assert.equal(a.run('new Set(result.map(r=>String(r.track.id))).size'),12);assert.equal(a.run('JSON.stringify(library)'),a.run('before'));
});
