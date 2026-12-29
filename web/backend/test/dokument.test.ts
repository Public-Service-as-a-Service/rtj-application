import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';

const las = (fil: string) => readFileSync(new URL(fil, import.meta.url), 'utf8');
const MALLAR = '../../../rtj-management/src/main/resources/documents/';
const tjanst = las('../src/services/dokument.service.ts');

test('mallen visar alla uppgifter som webben kan skicka', () => {
  const typ = tjanst.slice(tjanst.indexOf('export type DokumentUppgifter'), tjanst.indexOf('>;', tjanst.indexOf('export type DokumentUppgifter')));
  const skickas = ['rubrik', 'diarienummer', ...[...typ.matchAll(/'(\w+)'/g)].map(m => m[1])];
  const mall = las(`${MALLAR}raddningstjansten-tillstand-beslut.html`);
  const visas = [...mall.matchAll(/(?:\{\{ |, )(\w+)\)? \}\}/g)].map(m => m[1]);

  assert.ok(skickas.length > 35);
  assert.deepEqual([...new Set(visas)].sort(), skickas.sort());
});

test('mallarna som webben använder finns i ärendetjänsten', () => {
  const namn = [...tjanst.matchAll(/this\.render\('\w+', '([\w-]+)'/g)].map(m => m[1]);

  assert.deepEqual([...new Set(namn)].sort(), ['egensotning-beslut', 'raddningstjansten-tillstand-beslut']);
  for (const n of namn) assert.ok(las(`${MALLAR}${n}.html`).includes('{% extends "_brev" %}'));
});

test('webben anropar inte Templating', () => {
  const src = new URL('../src', import.meta.url).pathname;
  const traffar = readdirSync(src, { recursive: true, encoding: 'utf8' })
    .filter(f => f.endsWith('.ts') && /templating/i.test(readFileSync(join(src, f), 'utf8')));

  assert.deepEqual(traffar, []);
});
