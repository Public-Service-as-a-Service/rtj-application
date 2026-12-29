import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { lasIn } from './las-in.ts';

const { forbundsfel, lansstyrelseFor, lasForbund, riktlinjeLbe } = lasIn<typeof import('../src/config/forbund')>('config/forbund');

const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'forbund-'));
after(() => fs.rmSync(katalog, { recursive: true, force: true }));
const felI = (innehall: string) => {
  fs.writeFileSync(path.join(katalog, 'prov.yml'), innehall);
  return forbundsfel({ FORBUND: 'prov', FORBUND_KATALOG: katalog }).join();
};

test('alla förbundsfiler är kompletta', () => {
  const filer = fs.readdirSync('../../forbund').filter(f => f.endsWith('.yml'));
  assert.ok(filer.length >= 2);
  for (const f of filer) assert.deepEqual(forbundsfel({ FORBUND: f.replace('.yml', ''), MILJO: 'test' }), []);
});

test('tjänsten startar inte utan ett giltigt val', () => {
  assert.match(forbundsfel({}).join(), /FORBUND saknas/);
  for (const id of ['okant', 'Medelpad', '../forbund/medelpad']) assert.match(forbundsfel({ FORBUND: id }).join(), /har ingen fil/);
});

test('provförbundet går inte i produktion', () => {
  assert.match(forbundsfel({ FORBUND: 'provforbundet', MILJO: 'produktion' }).join(), /påhittat förbund/);
  assert.deepEqual(forbundsfel({ FORBUND: 'medelpad', MILJO: 'produktion' }), []);
});

test('felet räknar upp allt som saknas', () => {
  assert.match(felI(''), /: namn, formelltNamn, kortnamn, inloggningsknapp, avsandare, kommuner\.$/);
  const ovrigt = 'namn: A\nformelltNamn: B\nkortnamn: C\ninloggningsknapp: D\navsandare: a@b.se\n';
  assert.match(felI(`${ovrigt}kommuner:\n  - namn: Provstad\n`), /: kommuner\[0\]\.lansstyrelseKortnamn\.$/);
  const kommuner = 'kommuner:\n  - namn: Provstad\n    lansstyrelseKortnamn: L\n';
  assert.equal(felI(ovrigt + kommuner), '');
  // Logotypen måste finnas i mappen, och kan inte peka ut ur den.
  for (const fil of ['saknas.svg', '../../etc/passwd', 'prov.yml']) assert.match(felI(`${ovrigt}${kommuner}logotyp: ${fil}\n`), /: logotyp\.$/);
});

test('länsstyrelsen följer kommunen', () => {
  const prov = lasForbund({ FORBUND: 'provforbundet' });
  assert.equal(lansstyrelseFor('PROVSTAD BYN 1:1', prov), 'Länsstyrelsen Prov');
  assert.equal(lansstyrelseFor('norra  provköping BYN 1:1', prov), 'Länsstyrelsen Norra Prov');
  assert.equal(lansstyrelseFor('Okänd', prov), 'länsstyrelsen i det län där fastigheten ligger');
  assert.equal(lansstyrelseFor(undefined, lasForbund({ FORBUND: 'medelpad' })), 'Länsstyrelsen Västernorrland');
});

test('riktlinjen nämns bara i förbund som har angett den', () => {
  assert.deepEqual(riktlinjeLbe(' avsnitt 3', lasForbund({ FORBUND: 'medelpad' })), ['MRF:s riktlinje LBE avsnitt 3']);
  assert.deepEqual(riktlinjeLbe(' avsnitt 3', lasForbund({ FORBUND: 'provforbundet' })), []);
});
