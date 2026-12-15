import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';

export async function workerProgram(checkout){
 const read=path=>readFile(resolve(checkout,path),'utf8');
 const prototype=name=>readFile(new URL(name,import.meta.url),'utf8');
 const [tokenizer,grammar,runtime,xml,recordings,identity]=await Promise.all([
  prototype('tokenizer.mjs'),prototype('playlist-grammar.mjs'),prototype('worker-runtime.js'),
  read('src/import/rekordbox.js'),read('src/planning/recordings.js'),read('src/state/identity.js')
 ]);
 const leaf=xml.split('const tracks=nodes.map((node,i)=>{')[1]?.split('\n });')[0];
 assert.ok(leaf?.includes('classifyRekordboxLocation'));
 const projector=`
  function projectTrack(attributes,ordinal){
   const node={getAttribute:key=>attributes.get(key)??null,hasAttribute:key=>attributes.has(key)},i=ordinal-1;
   ${leaf}
  }
  function finish(tracks,declared){
   const expected=readRekordboxNumber(declared,'Entries');
   if(expected!==null&&expected!==tracks.length)throw Error('Incomplete entries.');
   return validateCatalog(tracks);
  }`;
 return [tokenizer.replace(/^export /gm,''),grammar,xml,recordings,identity,projector,runtime].join('\n');
}
