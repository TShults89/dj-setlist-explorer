import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { makeCatalog } from '../tests/helpers/synthetic.mjs';
// Deliberately a copy/fixture packaging foundation, not a module extraction.
// Snapshot marker compatibility and application logic remain unchanged.
export function buildHtml(source, { demo = false } = {}) {
  const library = source.match(/\/\*__LIBRARY_START__\*\/\s*let library=(.*);\s*\/\*__LIBRARY_END__\*\//);
  if (!library || library[1] !== '[]') throw new Error('Source must contain an empty catalog');
  for (const name of ['PREFS', 'CONTROLS']) {
    if (!source.includes(`const EMBEDDED_${name}=null;`)) throw new Error(`Nonempty embedded ${name}`);
  }
  if (!demo) return source;
  const encode = value => JSON.stringify(value).replace(/</g, '\\u003c');
  return source
    .replace(/\/\*__LIBRARY_START__\*\/[\s\S]*?\/\*__LIBRARY_END__\*\//,
      () => `/*__LIBRARY_START__*/\nlet library=${encode(makeCatalog())};\n/*__LIBRARY_END__*/`)
    .replace(/const EMBEDDED_LIBRARY_INFO=[^\n]*;/,
      () => 'const EMBEDDED_LIBRARY_INFO={"name":"SYNTHETIC DEMO — 180 fictional tracks","importedAt":null,"filteredSnapshot":true};')
    .replace('No library is bundled. Import your Rekordbox XML to begin;', 'SYNTHETIC DEMO: fictional tracks only. Import your Rekordbox XML to replace them;');
}
export async function build({ demo = false } = {}) {
  const source = await readFile(new URL('../src/alpha.html', import.meta.url), 'utf8');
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
