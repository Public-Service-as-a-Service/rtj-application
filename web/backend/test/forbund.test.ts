import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { parse, stringify } from 'yaml';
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

/** Provförbundets fil med en ändring. */
const medAndring = (andra: (f: Record<string, any>) => void) => {
  const f = parse(fs.readFileSync('../../forbund/provforbundet.yml', 'utf8'));
  delete f.logotyp;
  andra(f);
  return felI(stringify(f));
};

test('felet räknar upp allt som saknas', () => {
  assert.equal(
    felI(''),
    'Förbundets fil prov.yml är ofullständig. Saknas eller är fel: namn, formelltNamn, kortnamn, inloggningsknapp, avsandare, polisensEpost, vardkommun, kommuner, ' +
      'giltighet.egenSotning, giltighet.brandfarligVara, giltighet.explosivVara, giltighet.slutdatum, sotningsfrister.grupper, ' +
      'fakturering.kategori, fakturering.timtaxa, fakturering.konto.ansvar, fakturering.konto.underkonto, fakturering.konto.verksamhet, fakturering.konto.aktivitet, fakturering.tjanster.',
  );
  assert.equal(medAndring(() => {}), '');
  assert.match(medAndring(f => delete f.kommuner[0].lansstyrelseKortnamn), /: kommuner\[0\]\.lansstyrelseKortnamn\.$/);
  // Logotypen måste finnas i mappen, och kan inte peka ut ur den.
  for (const fil of ['saknas.svg', '../../etc/passwd', 'prov.yml']) assert.match(medAndring(f => (f.logotyp = fil)), /: logotyp\.$/);
});

test('fel i reglerna pekas ut', () => {
  const fall: [(f: Record<string, any>) => void, string][] = [
    [f => delete f.kommuner[1].remiss, 'kommuner[1].remiss.mottagare, kommuner[1].remiss.anvisning, kommuner[1].remiss.allaArenden, kommuner[1].remiss.kopiaAvBeslut'],
    [f => delete f.kommuner[0].remiss.kopiaAvBeslut, 'kommuner[0].remiss.kopiaAvBeslut'],
    [f => (f.kommuner[0].remiss.allaArenden = 'ja'), 'kommuner[0].remiss.allaArenden'],
    [f => (f.giltighet.explosivVara = 4), 'giltighet.explosivVara'],
    [f => (f.giltighet.egenSotning = -1), 'giltighet.egenSotning'],
    [f => (f.giltighet.slutdatum = ['02-30']), 'giltighet.slutdatum'],
    [f => (f.sotningsfrister.grupper[0].objekt = []), 'sotningsfrister.grupper[0].objekt'],
    [f => (f.sotningsfrister.kalla = { text: 'Länk', adress: 'javascript:alert(1)' }), 'sotningsfrister.kalla'],
    [f => (f.vardkommun = 2380), 'vardkommun'],
    // Konton utan citattecken blir tal och kan tappa inledande nollor.
    [f => (f.fakturering.konto.ansvar = 100), 'fakturering.konto.ansvar'],
    [f => (f.fakturering.tjanster[1].pris = '7500 kr'), 'fakturering.tjanster[1].pris'],
    [f => (f.fakturering.tjanster[1].id = 'TILLSYN'), 'fakturering.tjanster[1].id'],
    [f => (f.fakturering.tjanster[0].arendetyper = ['EGENSOTNING']), 'fakturering.tjanster[0].arendetyper'],
    [f => (f.fakturering.via = [{ part: 'Provstads kommun' }]), 'fakturering.via[0].namn, fakturering.via[0].kortnamn, fakturering.via[0].orgnr, fakturering.via[0].gatuadress, fakturering.via[0].postnummer, fakturering.via[0].ort'],
  ];
  for (const [andra, falt] of fall) assert.equal(medAndring(andra), `Förbundets fil prov.yml är ofullständig. Saknas eller är fel: ${falt}.`);
  // Tomma fasta slutdatum och tills vidare är giltiga val.
  assert.equal(medAndring(f => Object.assign(f.giltighet, { egenSotning: 0, slutdatum: [] })), '');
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
