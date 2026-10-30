import { execFileSync } from 'node:child_process';
import { readFileSync, existsSync, readdirSync, lstatSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { makeCatalog, fixtureFiles } from '../tests/helpers/synthetic.mjs';
import { assembleSource } from './assemble-source.mjs';
const root = fileURLToPath(new URL('../', import.meta.url));
const fixturePrefix = 'tests/fixtures/synthetic/';
const encode = value => JSON.stringify(value);
export function auditHtml(content, { demo = false } = {}) {
  const m = content.match(/\/\*__LIBRARY_START__\*\/\s*let library=([^\n]*);\s*\/\*__LIBRARY_END__\*\//);
  if (!m || encode(JSON.parse(m[1])) !== encode([])) throw new Error('Unexpected embedded catalog');
  const payloads=[...content.matchAll(/<script id="sessionData" type="application\/json">([\s\S]*?)<\/script>/g)];
  if(payloads.length!==1)throw new Error('Missing/ambiguous session data');
  const data=JSON.parse(payloads[0][1]);
  const expected=demo?{format:'dj-setlist-explorer',version:1,bootstrap:true,library:makeCatalog(),info:{name:'SYNTHETIC DEMO — 180 fictional tracks',importedAt:null,filteredSnapshot:true},session:null,importUndo:null}:null;
  if(encode(data)!==encode(expected))throw new Error('Unexpected session payload');
  for (const key of ['PREFS', 'CONTROLS']) if (!content.includes(`const EMBEDDED_${key}=null;`)) throw new Error(`Embedded ${key} must be null`);
  if ((content.match(/<script\b/gi) || []).length !== 2 || /<script[^>]*\bsrc\s*=|<link[^>]*\bhref\s*=/i.test(content)) throw new Error('Unexpected external runtime resource');
  if (/https?:\/\/|(?:src|href)=[\"']\/\//i.test(content.replace(/http:\/\/www\.w3\.org\/2000\/svg/g, ''))) throw new Error('Unexpected runtime URL');
  if (/\b(?:fetch|XMLHttpRequest|WebSocket|sendBeacon)\s*\(/.test(content)) throw new Error('Unexpected network API');
}
export function auditFile(path, content) {
  if (/\.(?:mp3|wav|aiff?|flac|m4a|aac|ogg|opus|m3u8?|pls|csv)$/i.test(path)) throw new Error(`Private media/export type: ${path}`);
  if (/(?:^|\/)(?:private|user-data|local-library|private-reference|upload)(?:\/|$)/.test(path)) throw new Error(`Private directory: ${path}`);
  if (/\.(?:html|xml)$/i.test(path) && path !== 'src/template.html' && !Object.hasOwn(fixtureFiles(), path.slice(fixturePrefix.length))) throw new Error(`Unapproved HTML/XML: ${path}`);
  if (/\.xml$/i.test(path)) {
    if (!path.startsWith(fixturePrefix) || fixtureFiles()[path.slice(fixturePrefix.length)] !== content) throw new Error(`XML is not an exact synthetic fixture: ${path}`);
  }
  // The only allowed audio locations belong to generated fictional fixtures.
  const scrubbed = content.replaceAll('file://localhost/synthetic/', 'SYNTHETIC/');
  if (/file:\/\/localhost\/|\/(?:Users|home)\/[A-Za-z0-9_.-]+|[A-Z]:\\Users\\/i.test(scrubbed)) throw new Error(`Private filesystem reference: ${path}`);
  if (/\.json$/i.test(path)) {
    const inspect = value => {
      if (!value || typeof value !== 'object') return;
      if (Object.hasOwn(value, 'title') && Object.hasOwn(value, 'artist') &&
          (!String(value.title).startsWith('Synthetic ') || !String(value.artist).startsWith('Fictional '))) throw new Error(`Non-synthetic JSON track metadata: ${path}`);
      for (const child of Object.values(value)) inspect(child);
    };
    inspect(JSON.parse(content));
  }
}
export function checkRepository() {
  // Validate the complete executable source even if dist is missing or stale.
  auditHtml(assembleSource());
  const paths = [...new Set(execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard', '-z'], { cwd: root, encoding: 'utf8' }).split('\0').filter(Boolean))];
  for (const path of paths) {
    const full = resolve(root, path);
    if (!existsSync(full)) continue;
    if (lstatSync(full).isSymbolicLink()) throw new Error(`Unexpected symlink: ${path}`);
    auditFile(path, readFileSync(full, 'utf8'));
  }
  const dist = resolve(root, 'dist');
  if (existsSync(dist)) for (const name of readdirSync(dist)) {
    if (!['dj-setlist-explorer.html', 'dj-setlist-explorer-demo.html'].includes(name)) throw new Error(`Unexpected distribution file: ${name}`);
    auditHtml(readFileSync(resolve(dist, name), 'utf8'), { demo: name.endsWith('-demo.html') });
  }
  console.log(`Privacy checks passed for ${paths.length} repository files and generated offline HTML.`);
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkRepository();
