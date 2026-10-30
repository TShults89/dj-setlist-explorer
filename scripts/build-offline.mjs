import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeCatalog } from '../tests/helpers/synthetic.mjs';
import { assembleSource } from './assemble-source.mjs';
export function buildHtml(source, { demo = false } = {}) {
  const library = source.match(/\/\*__LIBRARY_START__\*\/\s*let library=(.*);\s*\/\*__LIBRARY_END__\*\//);
  if (!library || library[1] !== '[]') throw new Error('Source must contain an empty catalog');
  for (const name of ['PREFS', 'CONTROLS']) {
    if (!source.includes(`const EMBEDDED_${name}=null;`)) throw new Error(`Nonempty embedded ${name}`);
  }
  if (!demo) return source;
  const payload={format:'dj-setlist-explorer',version:1,bootstrap:true,library:makeCatalog(),info:{name:'SYNTHETIC DEMO — 180 fictional tracks',importedAt:null,filteredSnapshot:true},session:null,importUndo:null};
  return source.replace('<script id="sessionData" type="application/json">null</script>',()=>'<script id="sessionData" type="application/json">'+JSON.stringify(payload).replace(/</g,'\\u003c')+'</script>');
}
export async function build({ demo = false } = {}) {
  const source = assembleSource();
  const html = buildHtml(source, { demo });
  const dir = new URL('../dist/', import.meta.url);
  await mkdir(dir, { recursive: true });
  const target = new URL(demo ? 'dj-setlist-explorer-demo.html' : 'dj-setlist-explorer.html', dir);
  await writeFile(target, html);
  return target;
}
if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  console.log(`Built ${(await build({ demo: process.argv.includes('--demo') })).pathname}`);
}
