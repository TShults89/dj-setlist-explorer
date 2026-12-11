import assert from 'node:assert/strict';
import test from 'node:test';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog, replacementCatalog} from '../helpers/synthetic.mjs';

test('WA-COUNT-01 preserves both bounds and refuses impossible protected capacities', () => {
 const app=makeAlpha(makeCatalog(180));
 assert.equal(app.run('JSON.stringify(generationTrackCounts({duration:1,interval:120}))'),'{"requested":0,"effective":7}');
 assert.equal(app.run('JSON.stringify(generationTrackCounts({duration:120,interval:.1}))'),'{"requested":1200,"effective":70}');
 assert.equal(app.run('generationTrackCounts().effective'),25);
 app.run(`cfg.duration=1;cfg.interval=120;cfg.mustPlay=library.slice(0,8).map(t=>({id:t.id,placement:'automatic',locked:false,slot:null}));`);
 assert.throws(()=>app.run('planGeneratedSet()'),/7 slots but 8 songs are protected.*shorten the configured interval/);
});

test('WA-ENERGY-01 floor is flat across all profiles and uses deterministic intended peak homes', () => {
 const app=makeAlpha(makeCatalog(50));
 const expected={two:.79,build:.92,late:.96,festival:.78,warmup:1,steady:.72,waves:.78,peak:.3,journey:.92,after:.24,closing:.18};
 for(const [profile,home] of Object.entries(expected)){
  app.context.profile=profile;
  app.run('cfg.profile=profile;cfg.energy=2.8;');
  assert.equal(app.run('mustPlayHome({placement:"peak"})'),home);
  assert.equal(app.run('Array.from({length:101},(_,i)=>desiredEnergy(i/100)).every(value=>value===2.8)'),true);
  app.run('cfg.energy=10;');
  assert.equal(app.run('Array.from({length:101},(_,i)=>desiredEnergy(i/100)).every(value=>value>=2.8&&value<=10)'),true);
 }
 app.run('cfg.energy=1;');
 assert.throws(()=>app.run('planGeneratedSet()'),/below 2.8/);
 assert.equal(app.run('cfg.energy'),1);
});

test('WA-INS-10 readback matches actual free entries and reserved family capacity',()=>{
 const app=makeAlpha(replacementCatalog(80));
 const result=JSON.parse(app.run(`
  cfg.preferredArtists=['Fictional Producer 18'];cfg.featureArtists=false;buildProfiles();
  notThisTime(library[8], 'next');
  cfg.locks=[{id:library[0].id,mode:'keep',slot:0,position:0}];
  stages=generationPoolStages();requests=protectedRequests();
  JSON.stringify({shown:generationPoolReadback(stages,requests),capacity:generationCapacity(stages.pool,100000).count,
   distinctUnfiltered:recordingCounts(stages.basic).size,exclusionPresent:stages.basic.length>stages.pool.length})
 `));
 assert.equal(result.shown.families,result.capacity);
 assert.equal(result.exclusionPresent,true);
 assert.equal(result.shown.protected,1);
 assert.ok(result.shown.reserved>=1);
 assert.ok(result.shown.candidates<result.shown.basic);
 assert.ok(result.shown.families<result.distinctUnfiltered);
});
