const test=require('node:test');
const assert=require('node:assert/strict');
const logic=require('../src/logic.js');
const fits=logic.Fit;

function inputs() {
  const samples=[],labels={},reviews={},rows=[];
  for (let i=0;i<12;i++) {
    const caseId='id'+i, missing=i<2;
    const category=fits[i%3];
    const energy=2+i%8;
    samples.push({caseId,version:{state:'verified',method:'synthetic fixture',evidence:'original pilot tones'},
      inputs:{energy:!missing,fit:!missing}});
    labels[caseId]={energy,fit:category,energyConfidence:'medium',fitConfidence:'medium',completed:true};
    reviews[caseId]={energyUse:4,fitUse:4,certainty:'clear',completed:true};
    rows.push({caseId,energy:{value:missing?null:energy,source:missing?'unknown':'metadata estimate',
      wording:'Metadata energy evidence',qualified:missing},
      fit:{value:missing?null:category,wording:'Fit evidence',source:'metadata',qualified:missing},
      independentWording:'clear',wordingEvidence:'Provenance reviewed'});
  }
  return {samples,labels,reviews,bundle:{rows,ratingControls:[{caseId:'id2',passed:true},{caseId:'id3',passed:true}]}};
}
function score(fixture) {
  return logic.score(fixture.samples,fixture.labels,fixture.reviews,fixture.bundle).aggregate;
}
test('all proposed Rev2 gates pass on a controlled complete example',()=>{
  const x=score(inputs());
  assert.equal(x.outcome,'pass');
  assert.equal(x.fit.n,10);
  assert.equal(x.fit.exact,10);
  assert.equal(x.fit.alwaysPlausible,3);
  assert.equal(x.energy.meanAbsoluteError,0);
  assert.equal(x.limitationCount,4);
  assert.equal(x.handledLimits,4);
});
test('the constant plausible comparator fails even with full adjacent agreement',()=>{
  const p=inputs();
  p.bundle.rows.slice(2).forEach(row=>row.fit.value='plausible');
  const x=score(p);
  assert.equal(x.fit.adjacent,10);
  assert.equal(x.gates.fitAdjacent,'pass');
  assert.equal(x.gates.fitComparison,'fail');
  assert.equal(x.gates.fitPerCategory,'fail');
  assert.equal(x.outcome,'fail');
});
test('abstentions count as misses, and absent readbacks are incomplete',()=>{
  const p=inputs();
  p.bundle.rows[2].energy.value=null;p.bundle.rows[2].energy.source='unknown';
  p.bundle.rows[2].fit.value=null;
  const x=score(p);
  assert.equal(x.fit.scoredAbstained,1);
  assert.equal(x.fit.n,10);
  assert.equal(x.fit.exact,9);
  assert.equal(x.energy.withinTwo,9);
  assert.equal(x.energy.scoredAbstained,1);
  delete p.reviews.id2;
  assert.equal(score(p).outcome,'incomplete');
});
test('one strong/weak reversal blocks acceptance while headline accuracy stays high',()=>{
  const p=inputs();
  p.bundle.rows[2].fit.value='strong';
  const x=score(p);
  assert.equal(x.fit.reversals,1);
  assert.equal(x.gates.fitExact,'pass');
  assert.equal(x.gates.fitReversals,'fail');
  assert.equal(x.outcome,'fail');
});
test('owner uncertainty, false confidence, and unsupported energy evidence are distinct',()=>{
  const p=inputs();
  for (const label of Object.values(p.labels)) label.fit='unknown';
  assert.equal(score(p).outcome,'insufficient evidence');
  const q=inputs();
  q.bundle.rows[2].energy.source='personal rating';
  assert.equal(score(q).gates.falseConfidence,'fail');
  q.bundle.rows[2].energy.source='metadata estimate';
  q.bundle.rows[2].independentWording='unreviewed';
  assert.equal(score(q).gates.falseConfidence,'incomplete');
});
test('family and path controls preserve conservative mix grouping and exact TrackIDs',()=>{
  assert.equal(logic.familyKey('Track (Radio Edit)'),logic.familyKey('Track (Extended Mix)'));
  assert.equal(logic.localLocation('https://example.invalid/Music/a.wav'),null);
  assert.equal(logic.localLocation('file://localhost/Music/a%2Fb.wav'),null);
  assert.equal(logic.localLocation('file://localhost/Music/Side%20A/a.wav'),'Music/Side A/a.wav');
  const file={name:'a.wav',webkitRelativePath:'Music/Side A/a.wav'};
  const row={TrackID:'000090000000000000001',Name:'Fictional',Location:'file://localhost/Music/Side%20A/a.wav'};
  assert.equal(logic.matchTrack(row,logic.indexedFiles([file])).id,row.TrackID);
  assert.equal(logic.matchTrack(row,logic.indexedFiles([file,file])).reason,'ambiguous local path');
});
test('same seed yields same preparation order and excludes unassessable tempo from varied cases',()=>{
  const seed='frozen-input';
  const a=[{id:'1',bpm:126},{id:'2',bpm:122},{id:'3',bpm:null}].map(x=>({...x,genre:'Tech House',artist:'Alias'}));
  const match=logic.selectionQueues(a,'Alias',seed);
  const reversed=logic.selectionQueues([...a].reverse(),'Alias',seed);
  assert.deepEqual(match,reversed);
  assert.deepEqual(match.missing.map(x=>x.id),['3']);
  assert.ok(match.varied.every(x=>x.id!=='3'));
});
test('both missing certainty and an omitted completion marker prevent acceptance',()=>{
  const p=inputs();
  p.reviews.id3={energyUse:4,fitUse:4};
  assert.equal(score(p).outcome,'incomplete');
  p.reviews.id3.certainty='clear';
  assert.equal(score(p).outcome,'incomplete');
  p.reviews.id3.completed=true;
  assert.equal(score(p).outcome,'pass');
});
test('explicit unverified or conflicting versions leave agreement and usefulness denominators',()=>{
  const p=inputs();
  p.samples.push({...p.samples[4],caseId:'replacement'});
  p.labels.replacement={...p.labels.id4};
  p.reviews.replacement={...p.reviews.id4};
  p.bundle.rows.push({...p.bundle.rows[4],caseId:'replacement'});
  p.samples[2].version={state:'unverified',reason:'no release corroboration'};
  const r=score(p);
  assert.equal(r.fit.n,10);
  assert.equal(r.excluded.energy['unverified version'],1);
  assert.equal(r.usefulness.fit.count,12);
  p.samples[2].version={state:'conflicting',reason:'release ID conflicts'};
  assert.equal(score(p).excluded.fit['conflicting version'],1);
  const h='a'.repeat(64);
  assert.equal(logic.versionState(h,null,false).state,'unverified');
  assert.equal(logic.versionState(h,{sourceSha256:'b'.repeat(64),state:'verified'},false).state,'conflicting');
  const state=logic.versionState(h,{sourceSha256:h,state:'verified',method:'rights-cleared release asset',
    recordingId:'fictional-release-ID',evidence:'Reviewed rights-cleared edition and exact recorded file'},false);
  assert.equal(state.state,'verified');
});
test('known false-confidence failures survive inadequate owner coverage',()=>{
  const p=inputs();
  Object.values(p.labels).forEach(label=>label.fit='unknown');
  p.bundle.rows[4].independentWording='misleading';
  const r=score(p);
  assert.equal(r.gates.coverage,'insufficient evidence');
  assert.equal(r.gates.falseConfidence,'fail');
  assert.equal(r.outcome,'fail');
});
test('matching supplied hashes cannot authorize hand-filled readbacks',()=>{
  const p=inputs();
  p.bundle.buildSha256='a'.repeat(64);
  p.bundle.manifestSha256='b'.repeat(64);
  assert.throws(()=>logic.validateBundle(p.bundle,{digest:p.bundle.manifestSha256},
    {buildSha256:p.bundle.buildSha256}),/capture provenance/);
});
