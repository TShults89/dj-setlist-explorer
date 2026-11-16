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
 for(const artist of names)assert.ok(app.run("result.diagnostics.join(' ')").includes(artist+' (available placements would make too large a tempo jump)'));
 assert.ok(app.run('result.tracks.slice(1).every((track,i)=>Math.abs(track.bpm-result.tracks[i].bpm)<=3)'));
});

test('inclusion retains fixed and kept tracks, and discloses filtered or unavailable artists',()=>{
 const app=setup();
 app.run("cfg.preferredArtists=[...cfg.preferredArtists,'Fictional Absent'];cfg.mustPlay=[{id:'30',placement:'opening',locked:true,slot:null},{id:'31',placement:'closing',locked:true,slot:null},{id:'33',placement:'middle',locked:false,slot:null}];cfg.locks=[{id:'32',mode:'keep',slot:5,position:.2}];globalThis.result=planGeneratedSet()");
 assert.deepEqual(ids(app,'[result.tracks[0].id,result.tracks.at(-1).id]'),['30','31']);
 assert.equal(app.run("['32','33'].every(id=>result.tracks.some(t=>t.id===id))"),true);
 assert.match(app.run("result.diagnostics.join(' ')"),/Fictional Absent \(no matching artist credit in this collection\)/);
 assert.equal(app.run("result.tracks.some(t=>['4','5','6','7','8','9'].includes(t.id))"),false);
});

test('rotation reuses compatible preferred collaborations instead of selecting the fresh poor fits',()=>{
 const app=setup();
 app.run("cfg.style='auto';cfg.refreshAvoid=['4','5','6'];globalThis.result=planGeneratedSet()");
 assert.deepEqual(ids(app,'result.tracks.filter(t=>preferredDirectIds.has(t.id)).map(t=>t.id).sort()'),['4','5','6']);
 assert.equal(app.run('result.tracks.slice(1).filter((track,index)=>match(track.key,result.tracks[index].key)).length'),24);
 assert.match(app.run("result.diagnostics.join(' ')"),/3 recent recordings reused/);
 assert.equal(app.run("result.diagnostics.some(text=>text.includes('Could not include'))"),false);
});

test('sound influence changes the scoring without enabling direct inclusion',()=>{
 const tracks=preferredArtistCatalog(180).map(track=>({...track,bpm:126,key:'8A'}));
 for(const track of tracks.slice(0,9))track.label='Fictional Reference Label';
 for(const track of tracks.slice(9))if(Number(track.id)%2===0)track.label='Fictional Reference Label';
 const app=makeAlpha(tracks);
 app.context.artistNamesUnderTest=names;
 app.run("Object.assign(cfg,{preferredArtists:artistNamesUnderTest,style:'blend',featureArtists:false,influence:0});globalThis.neutral=planGeneratedSet().tracks;cfg.influence=100;globalThis.guided=planGeneratedSet().tracks");
 assert.ok(app.run('guided.reduce((sum,track)=>sum+artistSimilarity(track).score,0)>neutral.reduce((sum,track)=>sum+artistSimilarity(track).score,0)'));
 assert.equal(app.run('guided.some(track=>preferredDirectIds.has(track.id))'),false);
});

test('compound credits cover both artists, and BPM-less or filtered credits are explained',()=>{
 const tracks=preferredArtistCatalog(180);
 Object.assign(tracks[0],{artist:'Fictional Aster / Fictional Béacon (UK)',bpm:128,key:'8A'});
 tracks[1].bpm=0;
 tracks[2].genre='Drum & Bass';
 const app=makeAlpha(tracks);
 app.context.artistNamesUnderTest=names;
 app.run("Object.assign(cfg,{preferredArtists:artistNamesUnderTest,style:'blend',influence:77});globalThis.result=planGeneratedSet()");
 assert.deepEqual(ids(app,'result.tracks.filter(t=>preferredDirectIds.has(t.id)).map(t=>t.id)'),['1']);
 assert.match(app.run("result.diagnostics.join(' ')"),/Fictional Cinder \(no credited recordings pass the current generation filters\)/);
 assert.equal(app.run("result.diagnostics.some(text=>text.includes('Fictional Beacon'))"),false);
});

test('groovy and dance reference proxies guide their actual genre families without enabling direct inclusion',()=>{
 const a=setup();
 a.run("cfg.preferredArtists=['Synthetic absent artist'];cfg.featureArtists=false;cfg.influence=0;cfg.style='auto';cfg.manualStyles={'synthetic absent artist':'groovy'};buildProfiles()");
 assert.ok(a.run("artistGenreAffinity({genre:'Deep House'})>artistGenreAffinity({genre:'Tech House'})"));
 assert.ok(a.run("artistGenreAffinity({genre:'Afro House'})>artistGenreAffinity({genre:'UK Garage'})"));
 assert.equal(a.run("preferenceImpact(library[10])"),0);
 a.run("cfg.manualStyles={'synthetic absent artist':'dance'};buildProfiles()");
 assert.ok(a.run("artistGenreAffinity({genre:'Electro House'})>artistGenreAffinity({genre:'Tech House'})"));
});
