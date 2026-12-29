import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { maskeraIdnummer } from '../src/utils/personnummer.ts';

test('personnummer maskeras, även som organisationsnummer för enskild firma', () => {
  assert.equal(maskeraIdnummer('191212121212'), '19121212-XXXX');
  assert.equal(maskeraIdnummer('19121212-1212'), '19121212-XXXX');
  assert.equal(maskeraIdnummer('121212-1212'), '121212-XXXX');
  assert.equal(maskeraIdnummer('121272-1212'), '121272-XXXX');
});

test('organisationsnummer visas', () => {
  assert.equal(maskeraIdnummer('556000-0000'), '556000-0000');
  assert.equal(maskeraIdnummer('165560000000'), '165560000000');
  assert.equal(maskeraIdnummer(undefined), '');
});

test('id-nummer i dokumenten går alltid genom maskeringen', () => {
  for (const [fil, antal] of [['tillstand', 3], ['tillsyn', 1]] as const) {
    const kod = readFileSync(new URL(`../src/controllers/${fil}.controller.ts`, import.meta.url), 'utf8');
    const rader = kod.split('\n').filter(r => /^\s*(sokande|adressat): .*(externalId|idnr)/.test(r));
    assert.equal(rader.length, antal);
    for (const rad of rader) assert.match(rad, /maskeraIdnummer\(/);
  }
});
