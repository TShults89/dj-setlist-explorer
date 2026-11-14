import test from 'node:test';import assert from 'node:assert/strict';
import {makeAlpha} from '../helpers/alpha-vm.mjs';import {alphaCatalog,makeCatalog} from '../helpers/synthetic.mjs';
const plain=value=>JSON.parse(JSON.stringify(value));
function setup(tracks){const a=makeAlpha(tracks);a.headlessRender();a.run('updateSelection()');return a;}
test('discovery browses the whole 3206-entry catalog independently of generation eligibility',()=>{
 const a=setup(alphaCatalog());assert.equal(a.run('discoveryMatches().tracks.length'),3206);
 const before=a.run('JSON.stringify({cfg,playlist})');a.run('discoveryView.availability="eligible"');assert.equal(a.run('discoveryMatches().tracks.length'),2758);
 a.run('discoveryView.availability="excluded"');assert.equal(a.run('discoveryMatches().tracks.length'),448);assert.equal(a.run('JSON.stringify({cfg,playlist})'),before);
});
test('search, combined browse filters and stable numeric sorting do not mutate library or recommendations',()=>{
 const a=setup(makeCatalog(10000));const before=a.run('JSON.stringify({cfg,playlist,library})');
 a.run('document.getElementById("findTrack").value="10000"');assert.equal(a.run('discoveryMatches().tracks[0].id'),'10000');
 a.run('document.getElementById("findTrack").value="";discoveryView={...discoveryView,genre:"Tech House",min:"124",max:"128",sort:"bpm"};result=discoveryMatches().tracks');
 assert.ok(a.run('result.length>0&&result.every(t=>t.genre==="Tech House"&&t.bpm>=124&&t.bpm<=128)'));
 assert.ok(a.run('result.every((t,i)=>!i||t.bpm>=result[i-1].bpm)'));
 a.run('discoveryView.reverse=true;result=discoveryMatches().tracks');assert.ok(a.run('result.every((t,i)=>!i||t.bpm<=result[i-1].bpm)'));
 assert.equal(a.run('JSON.stringify({cfg,playlist,library})'),before);
});
test('addable filtering uses actual recording-family and manual eligibility rules',()=>{
 const a=setup(alphaCatalog());a.run('discoveryView.availability="addable";matches=discoveryMatches().tracks');
 assert.ok(a.run('matches.every(t=>!addEligibility(t))'));assert.ok(a.run('matches.every(t=>!playlist.some(p=>recordingKey(p)===recordingKey(t)))'));
});
test('invalid BPM bounds and empty searches fail visibly without touching the current set',()=>{
 const a=setup(makeCatalog(30)),before=a.run('JSON.stringify({cfg,playlist})');
 for(const min of ['300','-1','Infinity']){a.context.minimum=min;a.run('discoveryView.min=minimum;discoveryView.max="130"');assert.ok(a.run('discoveryMatches().error'));assert.equal(a.run('discoveryMatches().tracks.length'),0);}
 a.run('discoveryView.min="";document.getElementById("findTrack").value="not-in-fictional-catalog"');assert.deepEqual(plain(a.run('discoveryMatches().tracks')),[]);assert.equal(a.run('JSON.stringify({cfg,playlist})'),before);
});
test('automatic eligibility excludes preferred credits when direct inclusion is off',()=>{
 const a=setup(makeCatalog(36));
 a.run("cfg.preferredArtists=['Fictional Producer 01'];cfg.featureArtists=false;updateSelection();");
 assert.equal(a.run('lastPool.length'),36);
 assert.equal(a.run('discoveryView.availability="eligible";discoveryMatches().tracks.length'),34);
 assert.deepEqual(plain(a.run('discoveryView.availability="excluded";discoveryMatches().tracks.map(t=>t.id)')),['1','19']);
 assert.equal(a.run('discoveryView.availability="all";discoveryMatches().tracks.length'),36);
});
