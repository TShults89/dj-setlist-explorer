import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

export async function legacyProjection(checkout){
 const load=path=>import(pathToFileURL(resolve(checkout,path)));
 const {makeAlpha}=await load('tests/helpers/alpha-vm.mjs');
 const app=makeAlpha([]);
 // Retain the production leaf projector and numeric, media, recording,
 // credit and catalog validators verbatim in the comparator process.
 const source=await readFile(resolve(checkout,'src/import/rekordbox.js'),'utf8');
 const body=source.split('const tracks=nodes.map((node,i)=>{')[1]?.split('\n });')[0];
 assert.ok(body?.includes('classifyRekordboxLocation'));
 const projectTrack=app.run(`(attributes,ordinal)=>{
  const node={getAttribute:key=>attributes.get(key)??null,hasAttribute:key=>attributes.has(key)},i=ordinal-1;
  ${body}
 }`);
 const finish=app.run(`(tracks,declared)=>{
  const expected=readRekordboxNumber(declared,'Entries');
  if(expected!==null&&expected!==tracks.length)throw Error('Incomplete entries.');
  if(tracks.some(track=>!track.id))throw Error('Invalid ID.');
  return validateCatalog(tracks);
 }`);
 return {projectTrack,finish};
}
