import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
const root=resolve(process.argv[2]||'.');
const load=path=>import(pathToFileURL(resolve(root,path)));
const {makeAlpha}=await load('tests/helpers/alpha-vm.mjs');
const {makeCatalog}=await load('tests/helpers/synthetic.mjs');
const sample=makeCatalog(25);
const names=['Fictional Marais','Fictional Neon'];
for(let index=0;index<2;index++){
 const remixer=names[index];
 Object.assign(sample[index],{id:index===0?'007':'0007',title:'Synthetic Écho ('+remixer+' Remix)',artist:'Fictional Artist',
  bpm:126,key:'8A',versionEvidence:{version:1,source:'rekordbox-xml',remixer,mix:'Remix'}});
}
const app=makeAlpha(sample);
app.headlessRender();
app.run('cfg.duration=90;cfg.interval=3.6;updateSelection();');
const generated=JSON.parse(app.run('JSON.stringify(playlist.map(t=>t.id))'));
assert.equal(generated.length,25);
assert.ok(generated.includes('007')&&generated.includes('0007'));
app.run('moveTrack(0,4);');
const final=JSON.parse(app.run('JSON.stringify(playlist.map(t=>t.id))'));
assert.deepEqual(final,[...generated.slice(1,5),generated[0],...generated.slice(5)]);
assert.equal(app.run('JSON.stringify(cfg.manualOrder)'),JSON.stringify(final));
const frameSha256=createHash('sha256').update(app.run('JSON.stringify(payloadFromSession())')).digest('hex');
console.log(JSON.stringify({synthetic:true,generated,final,frameSha256,tracks:sample},null,2));
