import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { buildHtml } from '../../scripts/build-offline.mjs';
import { auditHtml, auditFile } from '../../scripts/privacy-check.mjs';
import { source } from '../helpers/alpha-vm.mjs';
import { toXml, makeCatalog, fixtureFiles } from '../helpers/synthetic.mjs';
const manifest = JSON.parse(readFileSync(new URL('../fixtures/synthetic/baseline-manifest.json', import.meta.url)));
test('original sanitized baseline checksum remains recorded', () => {
  assert.equal(manifest.sanitizedSha256, '8b65109fd7066eecff03501ca76e855160150adbf047b19b97703c85ca2c5916');
});
test('clean offline packaging is byte-identical to sanitized source; demo is synthetic', () => {
  assert.equal(buildHtml(source), source);
  auditHtml(buildHtml(source)); auditHtml(buildHtml(source, { demo: true }), { demo: true });
  assert.equal(buildHtml(source, { demo: true }), buildHtml(source, { demo: true }));
});
test('build refuses a preloaded source catalog or saved preferences', () => {
  assert.throws(() => buildHtml(source.replace('let library=[];', `let library=${JSON.stringify(makeCatalog(1))};`)));
  assert.throws(() => buildHtml(source.replace('const EMBEDDED_PREFS=null;', 'const EMBEDDED_PREFS={};')));
});
test('privacy guard rejects saved HTML, non-synthetic XML, prefs and external assets', () => {
  assert.throws(() => auditFile('saved.html', source));
  assert.throws(() => auditFile('catalog.json', JSON.stringify([{title:'Unapproved track',artist:'Unapproved artist'}])));
  assert.throws(() => auditFile('tests/fixtures/synthetic/local.xml', toXml([{ ...makeCatalog(1)[0], title: 'Unapproved track' }])));
  assert.throws(() => auditHtml(source.replace('let library=[];', 'let library=[{"id":"1","title":"Unapproved"}];')));
  assert.throws(() => auditHtml(source.replace('const EMBEDDED_PREFS=null;', 'const EMBEDDED_PREFS={};')));
  assert.throws(() => auditHtml(source.replace('</head>', '<script src="https://invalid.test/a.js"></script></head>')));
  for (const [name, text] of Object.entries(fixtureFiles())) auditFile(`tests/fixtures/synthetic/${name}`, text);
});
