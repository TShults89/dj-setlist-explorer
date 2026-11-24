import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { readFileSync, mkdtempSync, cpSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { assembleSource, assembleHtml, readSourceParts, sourceManifest, sourceRoot } from '../../scripts/assemble-source.mjs';
import { buildHtml } from '../../scripts/build-offline.mjs';
import { auditHtml } from '../../scripts/privacy-check.mjs';
const manifest = JSON.parse(readFileSync(new URL('../fixtures/synthetic/baseline-manifest.json', import.meta.url)));

test('separated source assembles deterministically with import transaction support', () => {
  const html = assembleSource();
  assert.ok(html.includes('function sessionTransaction('));
  assert.equal(assembleSource(), html);
  auditHtml(html);
  auditHtml(buildHtml(html, { demo: true }), { demo: true });
});
test('every JavaScript responsibility file is syntactically complete', () => {
  const parts = readSourceParts();
  parts.scripts.forEach((script, i) => assert.doesNotThrow(() => new vm.Script(script, { filename: sourceManifest.scripts[i] })));
});
test('portable shell is immutable build input with empty data and executable slots', () => {
  const html = assembleSource();
  const literal = html.match(/const PORTABLE_HTML_SHELL=("(?:\\.|[^"\\])*");/)[1];
  const shell = JSON.parse(literal);
  assert.ok(shell.includes('<script id="sessionData" type="application/json">null</script>'));
  assert.match(shell, /<script id="appLogic">\s*<\/script>/);
  assert.equal(shell.includes('function downloadUpdatedHtml'), false);
  assert.equal(shell.includes('data-project-runtime'), false);
  for (const copies of [0, 2]) {
    const parts = readSourceParts();
    parts.scripts = parts.scripts.map(s => s.replace('/*__PORTABLE_HTML_SHELL__*/null', 'null'));
    parts.scripts.push('/*__PORTABLE_HTML_SHELL__*/null'.repeat(copies));
    assert.throws(() => assembleHtml(parts), /portable HTML shell slot/);
  }
});
test('source assembly preserves dollar replacement tokens literally', () => {
  const parts = readSourceParts();
  const literal = '/* synthetic $& $$ $` $\' */';
  parts.scripts.push(literal);
  assert.ok(assembleHtml(parts).includes(literal));
});
test('assembly rejects missing or repeated template slots', () => {
  for (const token of ['{{STYLES}}', '{{SCRIPT}}']) {
    const parts = readSourceParts();
    assert.throws(() => assembleHtml({ ...parts, template: parts.template.replace(token, '') }));
    assert.throws(() => assembleHtml({ ...parts, template: parts.template + token }));
  }
});
test('manifest rejects duplicate, missing, traversal and wrong-type inputs', () => {
  const copy = () => structuredClone(sourceManifest);
  let m = copy();m.scripts.push(m.scripts[0]);assert.throws(() => readSourceParts(sourceRoot, m));
  m = copy();m.scripts[0] = '../outside.js';assert.throws(() => readSourceParts(sourceRoot, m));
  m = copy();m.scripts[0] = 'missing.js';assert.throws(() => readSourceParts(sourceRoot, m));
  m = copy();m.styles = [];assert.throws(() => readSourceParts(sourceRoot, m));
  m = copy();m.scripts[0] = m.styles[0];assert.throws(() => readSourceParts(sourceRoot, m));
});
test('unlisted source files and symlinks cannot silently enter or escape the build', t => {
  const root = mkdtempSync(join(tmpdir(), 'dj-source-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  cpSync(sourceRoot, root, { recursive: true });
  writeFileSync(join(root, 'extra.js'), '// synthetic extra');
  assert.throws(() => readSourceParts(root), /Unlisted/);
  rmSync(join(root, 'extra.js'));
  const target = join(root, sourceManifest.scripts[0]);
  rmSync(target);symlinkSync(join(sourceRoot, sourceManifest.scripts[0]), target);
  assert.throws(() => readSourceParts(root), /symlink/);
});
test('privacy checks validate composed source after embedded-state or runtime resource edits', () => {
  for (const edit of [
    s => s.replace('let library=[];', 'let library=[{"id":"unexpected"}];'),
    s => s.replace('const EMBEDDED_CONTROLS=null;', 'const EMBEDDED_CONTROLS={};'),
    s => s.replace('const EMBEDDED_PREFS=null;', 'const EMBEDDED_PREFS={};'),
    s => s + '\nfetch("https://invalid.test/")',
  ]) {
    const parts = readSourceParts();parts.scripts[0] = edit(parts.scripts[0]);
    assert.throws(() => auditHtml(assembleHtml(parts)));
  }
});
