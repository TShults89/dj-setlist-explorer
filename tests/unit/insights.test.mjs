import test from 'node:test';
import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {alphaCatalog} from '../helpers/synthetic.mjs';
const setup=()=>{const a=makeAlpha(alphaCatalog());a.headlessRender();a.run('updateSelection()');return a;};
test('insights preserve every original progression threshold and message',()=>{
 const a=setup();
 a.run(`cfg.manualOrder=playlist.map(t=>String(t.id));cfg.energyRatings={[playlist[3].id]:1};updateSelection();
 expected=[...selectionDiagnostics];for(let i=0;i<playlist.length;i++){
 const t=playlist[i],p=i/Math.max(1,playlist.length-1),target=desiredEnergy(p),actual=energyGuess(t);
 if(Math.abs(actual-target)>2)expected.push('Track '+(i+1)+': energy '+actual.toFixed(1)+' vs planned '+target.toFixed(1));
 if(i){const prev=playlist[i-1],jump=Math.abs(t.bpm-prev.bpm),shift=actual-energyGuess(prev),expectedShift=target-desiredEnergy((i-1)/Math.max(1,playlist.length-1));
 if(jump>2.6)expected.push('Tracks '+i+'→'+(i+1)+': '+jump.toFixed(1)+' BPM jump');
 if(Math.abs(shift)>1.9)expected.push('Tracks '+i+'→'+(i+1)+': energy '+(shift>0?'+':'')+shift.toFixed(1));
 if(expectedShift>.2&&shift<-.7||expectedShift<-.2&&shift>.7)expected.push('Tracks '+i+'→'+(i+1)+': moves against planned energy');}}
 actual=setInsightData();`);
 assert.equal(a.run('JSON.stringify(actual.warnings.map(w=>w.message))'),a.run('JSON.stringify(expected)'));
 assert.ok(a.run('actual.warnings.filter(w=>w.id).every(w=>playlist.some(t=>String(t.id)===w.id))'));
 assert.equal(a.run('actual.rated'),1);
});
test('all eleven profiles expose exact existing energy, tempo, keys and artist fit without session writes',()=>{
 const a=setup();
 a.run('cfg.preferredArtists=["Fictional Producer 01"];cfg.influence=0;buildProfiles()');
 for(const profile of ['two','build','late','festival','warmup','steady','waves','peak','journey','after','closing']){
  a.context.profile=profile;a.run('cfg.profile=profile;updateSelection();before=JSON.stringify(payloadFromSession());data=setInsightData()');
  assert.ok(a.run('data.rows.every(r=>r.energy===energyGuess(r.track)&&r.target===desiredEnergy(r.position)&&r.targetBpm===desiredBpm(r.position)&&r.transition===keyDescription(r.previous,r.track)&&r.fitInfo.qualified===true)'));
  assert.equal(a.run('JSON.stringify(payloadFromSession())'),a.run('before'));
 }
});
test('selection diagnostics stay global and empty sets have no fabricated track data',()=>{
 const a=setup();a.run('playlist=[];selectionDiagnostics=["Short set: synthetic sparse catalog"];data=setInsightData()');
 assert.equal(a.run('data.rows.length'),0);assert.equal(a.run('data.rated'),0);
 assert.equal(a.run('JSON.stringify(data.warnings)'),JSON.stringify([{message:'Short set: synthetic sparse catalog',id:null,kind:'selection',severity:'warning'}]));
});
test('unknown keys and Unicode metadata use existing guidance unchanged',()=>{
 const a=setup();a.run('playlist=library.slice(0,3);playlist[0].key="";playlist[1].title="Synthetic 夜 <星> & \\"mix\\"";data=setInsightData()');
 assert.match(a.run('data.rows[1].transition'),/Unknown key/);
 assert.equal(a.run('data.rows[1].track.title'),a.run('playlist[1].title'));
});

test('planned durations disclose short or missing metadata without implying cue-level play time',()=>{
 const a=setup();
 assert.match(a.run('plannedDurationNote([{seconds:120},{seconds:60}],60)'),/evenly spaced planning estimates.*3:00 at original speed.*60 min plan/);
 assert.match(a.run('plannedDurationNote([{seconds:0}],60)'),/durations are missing/);
 assert.doesNotMatch(a.run('plannedDurationNote([{seconds:4000}],60)'),/selected files total/);
 assert.equal(a.run('plannedDurationNote([],60)'),'');
});

test('C11 known key pairs exclude blank and invalid keys without altering established relations',()=>{
 const a=setup();
 a.context.keys=['8A','8B','2B','not a key','9A','8A',''];
 a.run(`playlist=keys.map((key,index)=>({...library[index],key}));data=setInsightData()`);
 assert.deepEqual(JSON.parse(a.run('JSON.stringify(data.rows.map(r=>r.keyState))')),
  ['opening','compatible','incompatible','unknown','unknown','compatible','unknown']);
 assert.deepEqual(JSON.parse(a.run('JSON.stringify(data.keys)')),{compatible:2,incompatible:1,unknown:3,known:3});
 assert.match(a.run('keyEvidenceLabel(data.keys,"adjacent")'),/^2\/3 compatible adjacent keys · 3 unknown$/);
 assert.match(a.run('keyEvidenceLabel(keyEvidence(["opening"]),"adjacent")'),/^No adjacent key transitions$/);
 assert.match(a.run('keyEvidenceLabel(keyEvidence(["opening","unknown"]),"adjacent")'),/^No known adjacent key pairs/);
});

test('C11 preserves positive and actionable messages with explicit severity',()=>{
 const a=setup();
 a.run(`playlist=[];selectionDiagnostics=[
  'Discovery: 4 selections outside recent history.','Recommendation exclusions filtered 2 eligible track(s).',
  'Short set: library is small.','Could not include a distinct eligible track for Fictional Producer.',
  'Starter set cancelled: constraint failure'
 ];data=setInsightData()`);
 assert.deepEqual(JSON.parse(a.run('JSON.stringify(data.information.map(x=>x.severity))')),['info','info']);
 assert.deepEqual(JSON.parse(a.run('JSON.stringify(data.warnings.map(x=>x.severity))')),['warning','warning','error']);
 assert.equal(a.run('data.rows.length'),0);
});

test('C11 missing tempo breaks the observed pair and energy estimates while a personal rating stays usable',()=>{
 const a=setup();
 a.run(`playlist=library.slice(0,3).map((track,index)=>({...track,genre:'Tech House',key:'8A',bpm:[124,0,135][index]}));data=setInsightData()`);
 assert.equal(a.run('data.rows[1].energy'),null);
 assert.equal(a.run('data.rows[1].energyInfo.source'),'unknown');
 assert.equal(a.run('data.warnings.filter(w=>w.kind==="tempo").length'),0);
 assert.match(a.run('data.rows[2].transition'),/BPM change unknown/);
 a.run('cfg.energyRatings[playlist[1].id]=7;data=setInsightData()');
 assert.equal(a.run('data.rows[1].energy'),7);
 assert.equal(a.run('data.rows[1].energyInfo.source'),'personal rating');
 assert.equal(a.run('data.warnings.filter(w=>w.kind==="tempo").length'),0);
 a.run('playlist[1].bpm=128;data=setInsightData()');
 assert.deepEqual(JSON.parse(a.run('JSON.stringify(data.warnings.filter(w=>w.kind==="tempo").map(w=>w.message))')),
  ['Tracks 1→2: 4.0 BPM jump','Tracks 2→3: 7.0 BPM jump']);
});

test('C11 Add and Swap describe only known key and BPM pairs while returning the same ranking metrics',()=>{
 const a=setup();
 a.run(`playlist=library.slice(0,3).map((track,index)=>({...track,key:['','8B','8A'][index],bpm:[0,126,129][index]}));
 t={...library[5],key:'8A',bpm:126};placement=placeAnalysis(t,1);swap=swapMetric(t,1);reason=swapReason(t,1,swap)`);
 assert.match(a.run('placement.details'),/1\/1 compatible neighboring keys · 1 unknown.*BPM gaps: unknown \/ 0/);
 assert.match(a.run('reason'),/1\/1 compatible adjacent keys · 1 unknown.*BPM change unknown vs prior.*\+3 into next/);
 assert.equal(a.run('placement.known'),1);
 assert.equal(a.run('swap.total'),2);
});
