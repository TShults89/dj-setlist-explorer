import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {makeAlpha} from '../helpers/alpha-vm.mjs';
import {replacementCatalog} from '../helpers/synthetic.mjs';

const cases=JSON.parse(readFileSync(new URL('../fixtures/c12/genre-cases.json',import.meta.url)));
const asJSON=value=>JSON.parse(JSON.stringify(value));

function setup(tags=cases) {
 const controls=replacementCatalog().slice(0,3).map((t,index)=>({...t,title:'Synthetic in-set '+index}));
 const tracks=tags.map(({id,genre})=>({
  ...controls[0],id,genre,title:'Synthetic genre case '+id,artist:'Fictional genre fixture',bpm:126,
 }));
 const app=makeAlpha([...controls,...tracks]);
 app.headlessRender();
 app.run('cfg.manualOrder=["1","2","3"]; cfg.style="explore"; cfg.allGenres=true; updateSelection(); swapSlot=1; swapTab="suggested";');
 return app;
}

function options(app) {
 app.run('showSwapOptions()');
 return [...app.elements.get('swapResults').innerHTML.matchAll(/data-use-track="([^"]+)"/g)].map(m=>m[1]);
}

test('Explore Suggested Swap exposes explicit supported-tempo electronic tags',()=>{
 const a=setup(cases.filter(c=>['10','11','12','13','14','17'].includes(c.id)));
 const snapshot=a.run('JSON.stringify(payloadFromSession())');
 const ids=options(a);
 assert.deepEqual([...ids].sort(),['10','11','12','13','14']);
 assert.equal(a.run('JSON.stringify(payloadFromSession())'),snapshot);
});

test('House remains narrow, DJ-led follows electronic eligibility and the saved narrow filter remains effective',()=>{
 const a=setup(cases.filter(c=>['10','11','12','13','14','17'].includes(c.id)));
 for(const [settings,expected] of [
  ['cfg.style="blend"',['10']],
  ['cfg.style="auto"',['10','11','12','13','14']],
  ['cfg.style="explore";cfg.allGenres=false',['10']],
 ]){
  a.run(settings);
  assert.deepEqual([...options(a)].sort(),expected);
 }
});

test('Canonical eligibility rejects explicit outside and ambiguous tags while keeping both scoring projections',()=>{
 const a=setup();
 assert.deepEqual(asJSON(a.run('library.slice(3).map(t=>[t.id,tagType(t),genreFamily(t)])')),
  cases.map(c=>[c.id,c.legacy,c.family]));
 const eligible=asJSON(a.run('filterPool().map(t=>t.id)'));
 assert.ok(!eligible.includes('15'),'explicit Country cannot enter via the unknown fallback');
 assert.ok(!eligible.includes('16'),'known outside control');
 assert.ok(!eligible.includes('17'),'ambiguous hybrid remains outside automatic suggestions');
});

test('Explore suggestions retain exclusions, dedupe, protected slots and manual lookup',()=>{
 const a=setup(cases.filter(c=>['10','11','12','13'].includes(c.id)));
 a.run(`library.push({...library.find(t=>t.id==="11"),id:"110"});
        library.find(t=>t.id==="12").stream=true;
        library.find(t=>t.id==="13").sample=true;`);
 const ids=options(a);
 assert.equal(ids.filter(id=>id==='11'||id==='110').length,1);
 assert.equal(ids.includes('12')||ids.includes('13'),false);
 a.run('notThisTime(library.find(t=>t.id==="11"),"swap")');
 assert.ok(options(a).every(id=>id!=='11'&&id!=='110'));
 a.run('swapTab="manual"');
 a.elements.get('swapSearch').value='Synthetic genre case 11';
 assert.ok(options(a).includes('11'));
 a.run('swapTab="suggested"; cfg.locks=[{id:"2",mode:"keep",slot:1,position:.5}]');
 assert.deepEqual(options(a),[]);
});
