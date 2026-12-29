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
  EPOST_OMDIRIGERAS_TILL: 'test@provbygden.example',
  ANLAGGNING_DATA: path.join(katalog, 'anlaggningar.json'),
  LOG_DIR: path.join(katalog, 'logg'),
  API_BASE_URL: 'http://gateway.test',
  MUNICIPALITY_ID: '2380',
});

const { AnlaggningService } = lasIn<typeof import('../src/services/anlaggning.service')>('services/anlaggning.service');
const { ErrandService } = lasIn<typeof import('../src/services/errand.service')>('services/errand.service');
const { NotisService } = lasIn<typeof import('../src/services/notis.service')>('services/notis.service');
const { DokumentService } = lasIn<typeof import('../src/services/dokument.service')>('services/dokument.service');
const { TillstandService } = lasIn<typeof import('../src/services/tillstand.service')>('services/tillstand.service');
const { aterkallaEgenSotning } = lasIn<typeof import('../src/services/aterkallelse.service')>('services/aterkallelse.service');
const { egetBeslut } = lasIn<typeof import('../src/services/personbeslut.service')>('services/personbeslut.service');
const { organisation } = lasIn<typeof import('../src/services/behorighet.service')>('services/behorighet.service');
const { BehorighetController } = lasIn<typeof import('../src/controllers/behorighet.controller')>('controllers/behorighet.controller');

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

test('e-posten har förbundet som avsändare', async t => {
  const post = t.mock.method((new NotisService() as unknown as { wso2: { constructor: { prototype: { post: unknown } } } }).wso2.constructor.prototype as never, 'post' as never, (async () => ({})) as never);
  await new NotisService().epost('anna@example.se', 'Ämne', 'Text');
  const [{ data }] = post.mock.calls[0].arguments as unknown as [{ data: { sender: unknown } }];
  assert.deepEqual(data.sender, { name: 'Räddningstjänsten Provbygden', address: 'noreply@provbygden.example' });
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

test('hjälpen nämner varken Medelpads riktlinje eller länsstyrelse', async () => {
  const { processer } = await new BehorighetController().hjalp('OVERKLAGAN');
  assert.doesNotMatch(JSON.stringify(processer), /MRF|Västernorrland/);
});
