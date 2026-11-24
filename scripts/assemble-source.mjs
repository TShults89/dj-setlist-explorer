import { readFileSync, readdirSync, lstatSync } from 'node:fs';
import { resolve, relative, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));
export const sourceManifest = JSON.parse(readFileSync(resolve(sourceRoot, 'source-manifest.json'), 'utf8'));

// Source sections deliberately share the classic script's lexical scope. Preserve
// declaration/event order and snapshot markers until state isolation is reviewed.
// No eval, runtime loader, rewriting, minification or external build dependency.
export function readSourceParts(root = sourceRoot, manifest = sourceManifest) {
  if (Object.keys(manifest).sort().join(',') !== 'scripts,styles,template') throw new Error('Invalid source manifest');
  if (!Array.isArray(manifest.styles) || !manifest.styles.length || !Array.isArray(manifest.scripts) || !manifest.scripts.length) throw new Error('Empty source manifest');
  const names = [manifest.template, ...manifest.styles, ...manifest.scripts];
  if (new Set(names).size !== names.length) throw new Error('Duplicate source path');
  const read = (name, extension) => {
    if (typeof name !== 'string' || !/^[a-z0-9/-]+\.[a-z]+$/.test(name) || extname(name) !== extension) throw new Error('Invalid source path');
    const full = resolve(root, name);
    if (relative(root, full).startsWith('..')) throw new Error('Source path escapes root');
    for (let path = full; path !== resolve(root); path = resolve(path, '..')) {
      if (lstatSync(path).isSymbolicLink()) throw new Error('Source symlink forbidden');
    }
    return readFileSync(full, 'utf8');
  };
  const parts = {
    template: read(manifest.template, '.html'),
    styles: manifest.styles.map(name => read(name, '.css')),
    scripts: manifest.scripts.map(name => read(name, '.js')),
  };
  const expected = new Set(['source-manifest.json', ...names]);
  const walk = dir => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = resolve(dir, entry.name);
      if (entry.isSymbolicLink()) throw new Error('Source symlink forbidden');
      if (entry.isDirectory()) walk(full);
      else if (!expected.delete(relative(root, full))) throw new Error('Unlisted source file');
    }
  };
  walk(root);
  if (expected.size) throw new Error('Missing source file');
  return parts;
}

export function assembleHtml(parts) {
  let html = parts.template;
  for (const token of ['{{STYLES}}', '{{SCRIPT}}']) {
    if (html.split(token).length !== 2) throw new Error(`Expected one ${token} slot`);
  }
  // Portable exports use this build-time shell, never the live application's
  // cached views. It contains neither a catalog nor executable source/data.
  const shell = html.replace('{{STYLES}}', () => parts.styles.join('')).replace('{{SCRIPT}}', '');
  const marker = '/*__PORTABLE_HTML_SHELL__*/null';
  const scripts = parts.scripts.join('');
  if (scripts.split(marker).length !== 2) throw new Error('Expected one portable HTML shell slot');
  const program = scripts.replace(marker, () => JSON.stringify(shell).replace(/</g, '\\u003c'));
  for (const [token, content] of [['{{STYLES}}', parts.styles.join('')], ['{{SCRIPT}}', program]]) {
    // Callback replacement preserves literal dollar tokens in source text.
    html = html.replace(token, () => content);
  }
  if (/\{\{(?:STYLES|SCRIPT)\}\}/.test(html)) throw new Error('Unresolved source slot');
  return html;
}

export function assembleSource() {
  return assembleHtml(readSourceParts());
}
