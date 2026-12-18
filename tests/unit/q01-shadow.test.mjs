import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import test from 'node:test';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';
const plain=value=>JSON.parse(JSON.stringify(value));
const goldens=JSON.parse(await readFile(new URL('../fixtures/synthetic/generation-golden.json',import.meta.url)));

function verifyGeneration(app){
 return plain(app.run(`(()=>{
  const legacyScores=[],shadowScores=[];
  const pack=result=>({ids:result.tracks.map(t=>t.id),base:result.pool.map(t=>t.id),pins:[...result.pins.keys()],diagnostics:result.diagnostics});
  const legacy=pack(planGeneratedSet({observeCandidate:(slot,id,score)=>legacyScores.push([slot,id,score])}));
  const shadow=pack(q01GenerationShadow((slot,id,score)=>shadowScores.push([slot,id,score])));
  return {legacy,shadow,scoreCount:legacyScores.length,
   scoresAgree:legacyScores.length===shadowScores.length&&legacyScores.every(([slot,id,score],index)=>{
    const item=shadowScores[index];
    return item[0]===slot&&item[1]===id&&Object.is(item[2],score);
   })};
 })()`));
}

test('Q01 shadow matches exact legacy generation candidates and frozen orders for all profiles',()=>{
 const app=makeAlpha(makeCatalog(180));
 for(const [profile,golden] of Object.entries(goldens)){
  app.context.profile=profile;
  app.run('cfg.profile=profile;');
  const r=verifyGeneration(app);
  assert.deepEqual(r.legacy,r.shadow,profile);
  assert.deepEqual(r.shadow.ids,golden,profile);
  assert.ok(r.scoreCount>0&&r.scoresAgree,profile);
 }
 console.log(JSON.stringify({profiles:Object.keys(goldens),exactCandidateOrderAndScores:true}));
});

test('Q01 operation adapters compare 3206 and 10000 track inputs without committing decisions',()=>{
 for(const count of [3206,10000]){
  const tracks=makeCatalog(count);
  tracks[0]={...tracks[0],id:'0007',bpm:0,key:'',artist:'Fictional Pair & Other',genre:'House / Rock'};
  tracks[1]={...tracks[1],id:'9007199254740993',bpm:126,key:'8A'};
  tracks[2]={...tracks[2],id:'9007199254740994',bpm:128,key:'8B'};
  const app=makeAlpha(tracks);
  app.headlessRender();
  app.run(`cfg.manualOrder=['0007','9007199254740993','9007199254740994','4'];
   cfg.locks=[{id:'0007',mode:'position',slot:0,position:0}];cfg.energyRatings={'0007':8};
   cfg.preferredArtists=['Fictional Missing Artist'];updateSelection();`);
  const before=app.run('JSON.stringify(payloadFromSession())'),csv=app.run('csv()'),storage=JSON.stringify([...app.storage]);
  const generation=verifyGeneration(app);
  assert.deepEqual(generation.legacy,generation.shadow);
  assert.ok(generation.scoreCount>0&&generation.scoresAgree);
  assert.equal(generation.shadow.ids[0],'0007');
  const candidates=plain(app.run(`(()=>{
   const candidate=library[9],adds=q01AddShadow(candidate),swaps=q01SwapShadow(1);
   const pack=({index,score,compatible,known})=>({index,score,compatible,known});
   return {legacyAdd:getPlacementChoices(candidate).map(pack),shadowAdd:adds.map(pack),
    refusalAtOpening:adds.find(row=>row.index===0).refusal,
    legacySwap:rankedReplacementCandidates(1).map(({track,metric})=>[track.id,metric.score,metric.hits,metric.total]),
    shadowSwap:swaps.map(row=>[row.id,row.score,row.hits,row.total]),
    blockedSwap:q01SwapShadow(0),edges:swaps[0].edges,
    expectedOutgoing:playlist[2].bpm-library.find(row=>row.id===swaps[0].id).bpm,
    outgoingAdd:adds.find(row=>row.index===1).edges[1].tempoDelta,
    expectedAdd:playlist[1].bpm-candidate.bpm,zeroLimit:q01SwapShadow(1,0)};
  })()`));
  assert.deepEqual(candidates.shadowAdd,candidates.legacyAdd);
  assert.deepEqual(candidates.shadowSwap,candidates.legacySwap);
  assert.match(candidates.refusalAtOpening,/locked slot/);
  assert.deepEqual(candidates.blockedSwap,[]);
  assert.equal(candidates.edges[0].harmonic,'unknown');
  assert.equal(candidates.edges[0].tempoDelta,null);
  assert.equal(candidates.edges[1].tempoDelta,candidates.expectedOutgoing);
  assert.equal(candidates.outgoingAdd,candidates.expectedAdd);
  assert.deepEqual(candidates.zeroLimit,[]);
  assert.equal(app.run('JSON.stringify(payloadFromSession())'),before);
  assert.equal(app.run('csv()'),csv);
  assert.equal(JSON.stringify([...app.storage]),storage);
  assert.equal(app.run("manualChange(['4','0007','9007199254740993','9007199254740994'],'synthetic refused')"),false);
  assert.equal(app.run('JSON.stringify(payloadFromSession())'),before);
  console.log(JSON.stringify({count,generationScores:generation.scoreCount,addPositions:candidates.shadowAdd.length,
   swapRanked:candidates.shadowSwap.length,protectedRollbackExact:true,unchangedPayloadAndCsv:true}));
 }
});
