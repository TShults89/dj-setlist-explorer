import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {createFacts} from './facts.mjs';

const repo=resolve(process.argv[2]||'.');
const load=path=>import(pathToFileURL(resolve(repo,path)));
const {makeAlpha}=await load('tests/helpers/alpha-vm.mjs');
const {makeCatalog}=await load('tests/helpers/synthetic.mjs');
const goldens=JSON.parse(await readFile(resolve(repo,'tests/fixtures/synthetic/generation-golden.json'),'utf8'));
const plain=value=>JSON.parse(JSON.stringify(value));
const app=makeAlpha(makeCatalog(180));
const run=app.run;
const policy=run(`({
 order:()=>playlist, family:recordingKey, recordingVersion, credits:trackArtistParts,
 rating:t=>energyIsRated(t)?Number(cfg.energyRatings[t.id]):null,
 energyGuess, camel, match, classification:genreClassification, tag:tagType, legacyFamily:genreFamily,
 targets:position=>({bpm:desiredBpm(position),energy:desiredEnergy(position),profile:cfg.profile}),
 timing:()=>({targetMinutes:cfg.duration,configuredInterval:cfg.interval,impliedSpacing:planningRowSpacing(),...generationTrackCounts()}),
 capacity:()=>generationPoolReadback(generationPoolStages(),protectedRequests()),
 constraints:()=>currentArtistInclusionIssues(playlist,generationPoolStages().pool,protectedRequests()),
 diagnostics:()=>selectionDiagnostics.map(message=>typeof selectionDiagnostic==='function'?selectionDiagnostic(message):
  {message,severity:message.startsWith('Discovery: ')||message.startsWith('Recommendation exclusions filtered ')?'info':
   message.startsWith('Starter set cancelled: ')?'error':'warning'}),
 generationProjection:()=>{const stages=generationPoolStages();return {basicIds:stages.basic.map(t=>t.id),eligibleIds:stages.pool.map(t=>t.id),
  protectedIds:protectedRequests().map(request=>request.id)};},
 add:(t,index)=>({analysis:placeAnalysis(t,index),refusal:addEligibility(t)}),
 swap:(t,index)=>{const metric=swapMetric(t,index);return {metric,explanation:swapReason(t,index,metric),
  refusal:swapEligibility(t,index),suggestedIds:rankedReplacementCandidates(index).map(item=>item.track.id)};}
})`);
const facts=createFacts(policy);
const orderChecks=[];
for(const [profile,golden] of Object.entries(goldens)){
 app.context.profile=profile;
 run('cfg.profile=profile;playlist=generate();');
 const before=run('JSON.stringify(payloadFromSession())'), csv=run('csv()');
 const generation=facts.generation();
 assert.deepEqual(generation.currentOrder.map(row=>row.track.identity.trackId),golden,profile);
 assert.deepEqual(generation.capacity,plain(run('generationPoolReadback(generationPoolStages(),protectedRequests())')));
 assert.deepEqual(generation.projection.eligibleIds,plain(run('generationPoolStages().pool.map(t=>t.id)')));
 assert.equal(generation.timing.effective,25);
 assert.equal(run('JSON.stringify(payloadFromSession())'),before);
 assert.equal(run('csv()'),csv);
 assert.deepEqual(plain(run('generate().map(t=>t.id)')),golden);
 orderChecks.push(profile);
}
run(`library[0]={...library[0],id:'007',bpm:0,key:'',genre:'House / Rock',title:'Synthetic Écho (Fictional Marais Remix)',versionEvidence:{version:1,source:'rekordbox-xml',remixer:'Fictional Marais',mix:null}};
 library[1]={...library[1],bpm:126,key:'8A'};
 library[2]={...library[2],bpm:128,key:'8B'};
 library[3]={...library[3],bpm:130,key:'2B'};
 rebuildArtistIndexes();
 cfg.manualOrder=['007',library[1].id,library[2].id,library[3].id];
 cfg.energyRatings={[library[1].id]:8};
 cfg.locks=[{id:'007',mode:'position',slot:0,position:0}];
 cfg.preferredArtists=['Fictional Unknown'];
 updateSelection();
 selectionDiagnostics=['Discovery: synthetic info','Starter set cancelled: synthetic error','Synthetic warning'];`);
const snap=run('JSON.stringify(payloadFromSession())'), beforeCsv=run('csv()'), storage=JSON.stringify([...app.storage]);
const result=facts.insights(), track=run('library[9]');
const integrated=run("typeof setInsightData==='function' && typeof keyEvidence==='function'");
if(integrated)assert.deepEqual(plain(run("setInsightData().keys")),{compatible:1,incompatible:1,known:2,unknown:1});
assert.deepEqual(result.keys,{compatible:1,denominator:2,unknown:1});
assert.deepEqual(result.rows.map(row=>row.track.identity.trackId),['007','2','3','4']);
assert.deepEqual(result.rows[0].track.tempo,{bpm:null,source:'unknown'});
assert.deepEqual(result.rows[0].track.energy,{value:null,source:'unknown'});
assert.deepEqual(result.rows[1].track.energy,{value:8,source:'personal-rating'});
assert.equal(result.rows[0].track.recording.raw.remixer,'Fictional Marais');
assert.equal(result.rows[0].track.recording.version.status,'credited');
assert.equal(result.rows[0].track.genre.classification.state,'ambiguous');
assert.equal(result.rows[1].transition.tempoDelta,null);
assert.equal(result.rows[2].transition.tempoDelta,2);
assert.match(result.currentConstraints.join(' '),/Fictional Unknown/);
assert.deepEqual(result.diagnostics.map(item=>item.severity),['info','error','warning']);
assert.equal(result.capacity.protected,1);
for(const slot of [0,1,2,3]){
 const add=facts.add(track,slot), swap=facts.swap(track,slot);
 assert.deepEqual(add.legacy,plain(policy.add(track,slot)));
 assert.deepEqual(swap.legacy,plain(policy.swap(track,slot)));
 assert.equal(add.target.profile,'closing');
 assert.equal(swap.target.profile,'closing');
}
assert.deepEqual(facts.insights(),result);
assert.throws(()=>{result.rows[0].track.identity.trackId='7';},TypeError);
assert.equal(run('JSON.stringify(payloadFromSession())'),snap);
assert.equal(run('csv()'),beforeCsv);
assert.equal(JSON.stringify([...app.storage]),storage);
console.log(JSON.stringify({schema:1,integratedC11AKeyReadback:integrated,orderChecks,fullPayloadAndCsvParity:true,storageUnchanged:true,
 currentOrder:result.rows.map(row=>row.track.identity.trackId),keys:result.keys,operations:['Generation','Add','Swap','Insights'],
 nativeMissingTempoGate:'outstanding',classification:result.rows[0].track.genre.classification},null,2));
