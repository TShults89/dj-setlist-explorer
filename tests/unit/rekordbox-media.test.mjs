import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../src/import/rekordbox.js', import.meta.url), 'utf8');
const classify = runInNewContext(`${source}\nclassifyRekordboxLocation`);

test('C07b recognizes source schemes case-insensitively from the leading token only', () => {
  for (const [raw, expected] of [
    ['  FiLe://synthetic-host/synthetic/apple-music:reference.mp3 ', 'file'],
    ['file:/synthetic/track.mp3', 'file'], ['file:relative.mp3', 'file'],
    ['apple-music:123', 'apple-music'], ['APPLE-MUSIC://synthetic/1', 'apple-music'],
    ['synthetic/apple-music:reference.mp3', 'unknown'], ['apple-music%3A123', 'unknown'],
    ['/synthetic/track.mp3', 'unknown'], ['', 'unknown'], ['  ', 'unknown'],
  ]) assert.equal(classify(raw).source, expected, JSON.stringify(raw));
});

test('C07b rejects unsupported source schemes before processing the reference', () => {
  for (const raw of ['https://synthetic/track', ' HTTP://synthetic/track', 'ftp:track', 'javascript:example', 'filex:/track', 'C:\\Synthetic\\track']) {
    assert.throws(() => classify(raw), /Unsupported media location scheme/, raw);
  }
});

test('C07b rejects ambiguous or malformed location syntax', () => {
  for (const raw of ['//synthetic/track', 'ht tp://synthetic/track', 'apple-music:', 'apple-music:#fragment', 'file://', 'file://?query',
    'file:/Sampler/track%', 'file:/Sampler/track%5', 'relative/track%ZZ', 'file:/a\nb']) {
    assert.throws(() => classify(raw), /Malformed media location/, JSON.stringify(raw));
  }
});

test('C07b normalizes unreserved escapes within the path for Sampler folder matching', () => {
  for (const raw of [
    'file:/synthetic/Sampler/track', 'FiLe://synthetic-host/synthetic/%53ampler/track',
    'file:/synthetic/sa%4Dpler/track', 'file:/夜/%73%61mpler/é',
    'file:/%E5%A4%9C/%53ampler/Song%20Title', '/synthetic/%53%61%6D%70%6C%65%72/track',
  ]) assert.equal(classify(raw).sampler, true, raw);
});

test('C07b excludes reserved escapes, host, query, fragment and lookalike segments from Sampler matching', () => {
  for (const raw of [
    'file:/synthetic/x%2FSampler/track', 'file:/synthetic/Sampler%2Ftrack', 'file:/synthetic/Sampler%5Ctrack',
    'file:/synthetic/%2553ampler/track', 'file:/synthetic/Sampler%3F/track', 'file:/synthetic/Sampler%23/track',
    'file:/synthetic/Sampler%E2%80%8B/track', 'file:/synthetic/Sampler', 'file:/synthetic/MySampler/track',
    'file:/synthetic/SampleRate/track', 'file://Sampler/track', 'file:/track?/Sampler/other', 'file:/track#/Sampler/other',
    'file:/synthetic/Track Sampler.mp3', 'file:/synthetic/Sampler\\track',
  ]) assert.equal(classify(raw).sampler, false, raw);
});
