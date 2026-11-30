import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../../src/import/rekordbox.js', import.meta.url), 'utf8');
const readNumber = runInNewContext(`${source}\nreadRekordboxNumber`);
const integers = { Entries: 2147483647, TotalTime: 86400, PlayCount: 1e9, BitRate: 1e6, Year: 9999 };
const badTokens = [
  '0x7e', '0b11', '0o3', 'NaN', 'Infinity', '1 2', '1\t2', '1\u00a02',
  '-1', '-0', '++1', '+ 1', '１２６', '126x', '1,234.5', '1.234,5', '1,234,567', '1.234.567',
];

for (const [field, max] of Object.entries(integers)) {
  test(`C07a ${field}: only whole base-ten values within the existing import bounds`, () => {
    assert.equal(readNumber(' \t+0003\r ', field, 7), 3);
    assert.equal(readNumber(String(max), field, 7), max);
    assert.equal(readNumber('0', field, 7), 0);
    for (const raw of [...badTokens, '3.0', '3,0', '1e1', String(max + 1), '9'.repeat(64), '0'.repeat(65)]) {
      assert.throws(() => readNumber(raw, field, 7), new RegExp(`Invalid .*${field}`), JSON.stringify(raw));
    }
  });
}

test('C07a missing Entries is unspecified, blank Entries is invalid, and absent or blank track metadata is unknown', () => {
  assert.equal(readNumber(null, 'Entries'), null);
  for (const blank of ['', ' \t\r\n ']) assert.throws(() => readNumber(blank, 'Entries'), /Invalid COLLECTION Entries/);
  for (const field of [...Object.keys(integers).filter(name => name !== 'Entries'), 'AverageBpm']) {
    for (const unknown of [null, '', ' \t\r\n ']) assert.equal(readNumber(unknown, field, 1), 0);
    assert.throws(() => readNumber(' '.repeat(65), field, 1), /exceeds 64 characters/);
  }
});

test('C07a AverageBpm: decimal dot/comma, leading fractions and complete scientific notation', () => {
  const accepted = [
    ['126', 126], ['126.5', 126.5], ['126,5', 126.5], ['126,500', 126.5], ['1,234', 1.234],
    ['.5', 0.5], [',5', 0.5], [' +00126.50 ', 126.5], ['1.265e2', 126.5], ['1,265E+2', 126.5],
    ['4e2', 400], ['1e-2', 0.01], ['0,0e-999', 0], ['400', 400], ['0', 0], ['0'.repeat(64), 0],
  ];
  for (const [raw, expected] of accepted) assert.equal(readNumber(raw, 'AverageBpm', 7), expected, raw);
});

test('C07a AverageBpm: invalid lexemes, out-of-range values, overflow and nonzero underflow fail', () => {
  for (const raw of [...badTokens, '.', ',', '126.', '126,', '4e', '1e+', '0x7E', '401', '400,01', '1e309', '1e-999', '0'.repeat(65)]) {
    assert.throws(() => readNumber(raw, 'AverageBpm', 7), /Invalid AverageBpm on TRACK 7/, JSON.stringify(raw));
  }
  assert.throws(() => readNumber('1e-999', 'AverageBpm', 1), /too small to represent/);
});
