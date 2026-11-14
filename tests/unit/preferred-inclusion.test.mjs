import assert from 'node:assert/strict';
import test from 'node:test';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {preferredArtistCatalog} from '../helpers/synthetic.mjs';

const names=['Fictional Aster','Fictional Beacon','Fictional Cinder'];
const setup=()=>{
 const app=makeAlpha(preferredArtistCatalog(180));
 app.context.artistNamesUnderTest=names;
 app.run("Object.assign(cfg,{preferredArtists:artistNamesUnderTest,style:'blend',influence:77})");
 return app;
};
const ids=(app,code)=>JSON.parse(app.run('JSON.stringify('+code+')'));

test('direct inclusion covers eligible artists independently of sound influence, with no duplicate families',()=>{
 const app=setup();
 for(const [influence,duration] of [[0,60],[50,90],[77,90],[100,120]]){
  app.run(`cfg.influence=${influence};cfg.duration=${duration};globalThis.result=planGeneratedSet();`);
  assert.equal(app.run('result.tracks.length'),Math.round(duration/3.6));
  assert.deepEqual(ids(app,'result.tracks.filter(t=>preferredDirectIds.has(t.id)).map(t=>t.id).sort()'),['1','2','3']);
  assert.equal(app.run('new Set(result.tracks.map(recordingKey)).size'),app.run('result.tracks.length'));
 }
 assert.equal(app.run('cfg.featureArtists=false;planGeneratedSet().tracks.some(t=>preferredDirectIds.has(t.id))'),false);
});

test('direct inclusion reports missing coverage when each eligible credit would create a large tempo jump',()=>{
 const app=setup();
 app.run("library.slice(0,3).forEach(track=>track.bpm=142);cfg.influence=100;globalThis.result=planGeneratedSet()");
 assert.equal(app.run('result.tracks.some(t=>preferredDirectIds.has(t.id))'),false);
 assert.match(app.run("result.diagnostics.join(' ')"),/Fictional Aster, Fictional Beacon, Fictional Cinder/);
 assert.ok(app.run('result.tracks.slice(1).every((track,i)=>Math.abs(track.bpm-result.tracks[i].bpm)<=3)'));
});

test('inclusion retains fixed and kept tracks, and discloses filtered or unavailable artists',()=>{
 const app=setup();
 app.run("cfg.preferredArtists=[...cfg.preferredArtists,'Fictional Absent'];cfg.mustPlay=[{id:'30',placement:'opening',locked:true,slot:null},{id:'31',placement:'closing',locked:true,slot:null},{id:'33',placement:'middle',locked:false,slot:null}];cfg.locks=[{id:'32',mode:'keep',slot:5,position:.2}];globalThis.result=planGeneratedSet()");
 assert.deepEqual(ids(app,'[result.tracks[0].id,result.tracks.at(-1).id]'),['30','31']);
 assert.equal(app.run("['32','33'].every(id=>result.tracks.some(t=>t.id===id))"),true);
 assert.match(app.run("result.diagnostics.join(' ')"),/Could not include.*Fictional Absent/);
 assert.equal(app.run("result.tracks.some(t=>['4','5','6','7','8','9'].includes(t.id))"),false);
});

test('refresh selects fresher direct recordings when available and reports unavailable coverage',()=>{
 const app=setup();
 app.run("cfg.style='auto';cfg.refreshAvoid=['4','5','6'];globalThis.result=planGeneratedSet()");
 assert.deepEqual(ids(app,'result.tracks.filter(t=>preferredDirectIds.has(t.id)).map(t=>t.id).sort()'),['1','2','3']);
 assert.equal(app.run("result.diagnostics.some(text=>text.includes('Could not include'))"),false);
});
