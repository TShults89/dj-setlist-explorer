import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {makeCatalog} from '../helpers/synthetic.mjs';

const cases=JSON.parse(readFileSync(new URL('../fixtures/c12/classification-v1.json',import.meta.url)));
const tracks=cases.map(([genre,, , ,raw,title],i)=>({
 ...makeCatalog(1)[0],id:String(i+100),bpm:126,genre,title:title||'Synthetic Classification '+i,
 ...(raw?{versionEvidence:{version:1,source:'rekordbox-xml',...raw}}:{})
}));

test('C12 lexical v1 classes and both direction policies agree with independent expected labels',()=>{
 const app=makeAlpha(tracks);
 app.run('cfg.style="explore"; exploreIds=filterPool().map(t=>t.id); cfg.style="blend"; blendIds=filterPool().map(t=>t.id);');
 cases.forEach(([genre,state,family,blend],i)=>{
  const actual=app.run(`genreClassification(library[${i}])`);
  assert.deepEqual(JSON.parse(JSON.stringify([actual.version,actual.state,actual.family])),[1,state,family],genre+' row '+i);
  assert.equal(app.run(`exploreIds.includes("${i+100}")`),['electronic','unknown'].includes(state),genre+' Explore row '+i);
  assert.equal(app.run(`blendIds.includes("${i+100}")`),blend,genre+' House row '+i);
 });
});

test('C12 preserves physical, recommendation and manual command boundaries',()=>{
 const app=makeAlpha(tracks);
 app.run(`cfg.style="explore"; cfg.allGenres=true; playlist=[library[0]];
  outside=library.find(t=>t.genre==="Country");
  restricted=library.find(t=>t.genre==="Drum & Bass");
  restricted.bpm=174;`);
 assert.equal(app.run('filterPool().includes(restricted)'),false);
 assert.equal(app.run('swapEligibility(outside,0)'),'');
 assert.equal(app.run('rankedReplacementCandidates(0,()=>true,100).some(x=>x.track===outside)'),false);
 assert.equal(app.run('rankedReplacementCandidates(0,()=>true,100,"neighbor").some(x=>x.track===outside)'),false);
 app.run('notThisTime(library[1],"swap");');
 assert.equal(app.run('rankedReplacementCandidates(0,()=>true,100).some(x=>x.track===library[1])'),false);
 app.run('cfg.locks=[{id:library[0].id,slot:0,position:0,mode:"keep"}]');
 assert.equal(app.run('rankedReplacementCandidates(0).length'),0);
});
