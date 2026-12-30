import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { lasIn } from './las-in.ts';

/** Webben hos ett förbund med andra kommuner och två län. */
const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'rtj-prov-'));
after(() => fs.rmSync(katalog, { recursive: true, force: true }));
Object.assign(process.env, {
  NODE_ENV: 'test',
  MILJO: 'test',
  FORBUND: 'provforbundet',
  ANLAGGNING_DATA: path.join(katalog, 'anlaggningar.json'),
  LOG_DIR: path.join(katalog, 'logg'),
  API_BASE_URL: 'http://gateway.test',
});

const { AnlaggningService } = lasIn<typeof import('../src/services/anlaggning.service')>('services/anlaggning.service');
const { ErrandService } = lasIn<typeof import('../src/services/errand.service')>('services/errand.service');
const { default: ExternalApiService } = lasIn<typeof import('../src/services/external-api.service')>('services/external-api.service');
const { NotisService } = lasIn<typeof import('../src/services/notis.service')>('services/notis.service');
const { DokumentService } = lasIn<typeof import('../src/services/dokument.service')>('services/dokument.service');
const { TillstandService } = lasIn<typeof import('../src/services/tillstand.service')>('services/tillstand.service');
const { aterkallaEgenSotning } = lasIn<typeof import('../src/services/aterkallelse.service')>('services/aterkallelse.service');
const { egetBeslut } = lasIn<typeof import('../src/services/personbeslut.service')>('services/personbeslut.service');
const { organisation } = lasIn<typeof import('../src/services/behorighet.service')>('services/behorighet.service');
const { BehorighetController } = lasIn<typeof import('../src/controllers/behorighet.controller')>('controllers/behorighet.controller');
const { FaktureringService, tjanster } = lasIn<typeof import('../src/services/fakturering.service')>('services/fakturering.service');
const { ForbundController } = lasIn<typeof import('../src/controllers/forbund.controller')>('controllers/forbund.controller');
const { remissreglerFor } = lasIn<typeof import('../src/config/forbund')>('config/forbund');

const anlaggning = (errandId: string, fastighet: string) =>
  new AnlaggningService().franAnsokan({
    errandId, fastighet, postort: 'Provstad', namn: 'Förråd', typ: 'Småhus', lag: 'LBE', adress: 'Byvägen 1',
    foretag: { namn: 'Exempel AB', orgnr: '559999-0001' },
  });

test('registret känner igen förbundets kommuner och inte Medelpads', () => {
  assert.equal(anlaggning('a1', 'NORRA PROVKÖPING BYN 1:1').kommun, 'Norra Provköping');
  assert.equal(anlaggning('a2', 'SUNDSVALL KVISSLE 1:1').kommun, 'Okänd');
  assert.deepEqual(organisation().kommuner, ['Provstad', 'Norra Provköping']);
  assert.equal(organisation().namn, 'Provbygdens Räddningstjänstförbund');
});

test('e-posten skickas av ärendetjänsten, som väljer sätt och avsändare', async t => {
  const post = t.mock.method(ExternalApiService.prototype, 'post', (async () => ({})) as never);
  await new NotisService().epost('anna@example.se', 'Ämne', 'Text');
  await new NotisService().epost(undefined, 'Ämne', 'Text');
  assert.deepEqual(post.mock.calls.map(c => c.arguments), [['/2380/EGENSOTNING/emails', { emailAddress: 'anna@example.se', subject: 'Ämne', message: 'Text' }]]);
});

test('e-post som inte går att skicka stoppar inte handläggningen', async t => {
  t.mock.method(ExternalApiService.prototype, 'post', async () => { throw new Error('nere'); });
  await assert.doesNotReject(new NotisService().epost('anna@example.se', 'Ämne', 'Text'));
});

test('besluten hänvisar till länsstyrelsen i fastighetens län', async t => {
  const dokument: Record<string, unknown>[] = [];
  t.mock.method(DokumentService.prototype, 'renderTillstandPdf', async (d: Record<string, unknown>) => { dokument.push(d); return Buffer.from(''); });
  for (const m of ['besluta', 'laddaUppPdf', 'handelse'] as const) t.mock.method(TillstandService.prototype, m, (async () => ({})) as never);
  for (const m of ['skapa', 'epost'] as const) t.mock.method(NotisService.prototype, m, async () => undefined);
  t.mock.method(ErrandService.prototype, 'revokeEgensotning', (async () => undefined) as never);
  t.mock.method(ErrandService.prototype, 'getDecisions', async () => []);
  t.mock.method(ErrandService.prototype, 'getDetails', (async (id: string) => ({ fastighetsbeteckning: id === 's1' ? 'PROVSTAD BYN 2:1' : 'NORRA PROVKÖPING BYN 2:1' })) as never);
  t.mock.method(ErrandService.prototype, 'getTillstand', async () => null);

  const anna = { id: 'anna', namn: 'Anna' };
  for (const id of ['s1', 's2']) await aterkallaEgenSotning({ id, typeSlug: 'EGENSOTNING' }, 'Skäl', anna);
  const aterkallelse = { decisionType: 'ATERKALLELSE', value: 'REVOKED', rubrik: 'R', beslut: 'B', motivering: 'M' };
  for (const id of ['a1', 'okand']) await egetBeslut({ id, typeSlug: 'EXPLOSIV_VARA' }, aterkallelse, anna);

  const till = dokument.map(d => /överklagas till ([^.]*)\./.exec(String(d.overklagan))?.[1]);
  assert.deepEqual(till, ['Länsstyrelsen Prov', 'Länsstyrelsen Norra Prov', 'Länsstyrelsen Norra Prov', 'länsstyrelsen i det län där fastigheten ligger']);
});

test('hjälpen följer förbundets regler', async () => {
  const { processer } = await new BehorighetController().hjalp('OVERKLAGAN');
  const text = JSON.stringify(processer);
  assert.doesNotMatch(text, /MRF|Västernorrland|Timrå|Ånge|Sundsvall|riktlinjens bilaga/);
  assert.match(text, /Medgivandet gäller fyra år\./);
  assert.match(text, /gäller högst två år till nästa fasta datum/);
  assert.match(text, /gäller normalt tio år till nästa fasta datum/);
  assert.match(text, /samråd: i Provstad alltid till miljökontoret, i Norra Provköping enligt miljökontorets urval\. /);
});

test('fakturan har förbundets taxa och konton', async t => {
  const anrop: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    anrop.push(url);
    return { ok: false } as Response;
  });
  const anl = anlaggning('f1', 'PROVSTAD BYN 3:1');
  new AnlaggningService().laggTillPart(anl.id, { roll: 'FAKTURAMOTTAGARE', namn: 'Sundsvalls kommun', idnr: '212000-2411', typ: 'ORG', fran: '2020-01-01' } as never, 'Anna');
  const f = new FaktureringService();
  const arende = { id: 'f1', typeSlug: 'BRANDFARLIG_VARA' };
  const [mottagare] = await f.mottagare(arende);
  assert.equal(anrop[0], 'http://gateway.test/legalentity/2.0/2380/2120002411');
  assert.equal(mottagare.namn, 'Sundsvalls kommun');

  assert.deepEqual(tjanster().map(x => [x.id, x.enhet, x.aPris]), [['TILLSYN', 'timme', 1000], ['PROVNING', 'st', 7500]]);
  const post = f.bygg(arende, { mottagare, rader: [{ tjanstId: 'PROVNING', antal: 1 }], varReferens: 'Anna', aviseringsdatum: '2027-01-01', avitext: 'Text' }, 'Anna');
  assert.equal(post.category, 'PRF_INVOICE');
  assert.equal(post.invoice.totalAmount, 7500);
  assert.deepEqual(post.invoice.invoiceRows[0].accountInformation[0], {
    costCenter: '100', subaccount: '200', department: '300', activity: '401', article: 'TILLSTAND', counterpart: '00000000', amount: 7500,
  });
});

test('handläggaren och den sökande ser förbundets remisser och frister', () => {
  assert.equal(remissreglerFor('Provstad').kommun?.mottagare, 'Miljöenheten, Provstads kommun');
  assert.deepEqual(remissreglerFor('Sundsvall'), { polisensEpost: 'registrator@polisen.example', kommun: undefined });
  const { formelltNamn, sotningsfrister } = new ForbundController().uppgifter();
  assert.equal(formelltNamn, 'Provbygdens Räddningstjänstförbund');
  assert.deepEqual(sotningsfrister.grupper[0].objekt, [{ namn: 'Kamin', frist: 'Vartannat år' }]);
});
