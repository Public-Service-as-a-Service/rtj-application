import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { lasIn } from './las-in.ts';

/** Tjänsten i produktion hos ett annat förbund: egna AD-grupper och ett tomt register. */
const katalog = fs.mkdtempSync(path.join(os.tmpdir(), 'rtj-'));
after(() => fs.rmSync(katalog, { recursive: true, force: true }));
Object.assign(process.env, {
  NODE_ENV: 'test',
  MILJO: 'produktion',
  FORBUND: 'medelpad',
  ANLAGGNING_DATA: path.join(katalog, 'anlaggningar.json'),
  LOG_DIR: path.join(katalog, 'logg'),
  API_BASE_URL: 'http://gateway.test',
  ADMIN_GROUP: 'RTJ-Ledning,RTJ-Handlaggare',
  CHEF_GROUP: 'RTJ-Ledning',
  VIEWER_GROUP: 'RTJ-Las',
});

const anlaggning = lasIn<typeof import('../src/services/anlaggning.service')>('services/anlaggning.service');
const behorighet = lasIn<typeof import('../src/services/behorighet.service')>('services/behorighet.service');
const { FaktureringService } = lasIn<typeof import('../src/services/fakturering.service')>('services/fakturering.service');
const { AnlaggningController } = lasIn<typeof import('../src/controllers/anlaggning.controller')>('controllers/anlaggning.controller');
const { ForbundController } = lasIn<typeof import('../src/controllers/forbund.controller')>('controllers/forbund.controller');

const register = new anlaggning.AnlaggningService();
const ansokan = (errandId: string, fastighet: string, postort: string) =>
  register.franAnsokan({
    errandId, fastighet, postort, namn: 'Bostad', typ: 'Småhus', lag: 'LSO', adress: 'Byvägen 1',
    foretag: { namn: 'Exempel AB', orgnr: '559999-0001' },
  });

const begaran = (groups: string[]) => ({ session: { user: { username: 'anna', name: 'Anna', groups } } }) as never;

test('registret är tomt från början utanför demon, men verksamhetstyperna finns', () => {
  assert.deepEqual(register.lista(), []);
  assert.ok(register.typer().length > 0);
});

test('kommunen kommer från fastigheten och inte från postorten', () => {
  const a = ansokan('e1', 'SUNDSVALL KVISSLE 1:1', 'Kvissleby');
  assert.equal(a.kommun, 'Sundsvall');
  assert.equal(a.postort, 'Kvissleby');
  assert.equal(ansokan('e2', 'Timrå Böle 1:2', 'SUNDSVALL').kommun, 'Timrå');
});

test('kommunen är okänd när fastigheten saknas eller ligger utanför förbundet', () => {
  assert.equal(ansokan('e3', '', 'Kvissleby').kommun, 'Okänd');
  assert.equal(ansokan('e4', 'HÄRNÖSAND BYN 1:1', 'Timrå').kommun, 'Okänd');
});

test('chefen känns igen på CHEF_GROUP', () => {
  assert.equal(behorighet.arChef(['rtj-ledning']), true);
  assert.equal(behorighet.arChef(['RTJ-Handlaggare']), false);
  assert.equal(behorighet.arChef(['Raddningstjansten-AVD-CHEFER']), false);
  assert.equal(behorighet.arChef(undefined), false);
});

test('bolagsuppgifter hämtas med installationens kommunkod, och fakturan får postorten', async t => {
  const anrop: string[] = [];
  t.mock.method(globalThis, 'fetch', async (url: string) => {
    anrop.push(url);
    return new Response('', { status: 404 });
  });
  const [mottagare] = await new FaktureringService().mottagare({ id: 'e1' } as never);
  assert.equal(mottagare.addressDetails.city, 'Kvissleby');
  await new AnlaggningController().organisation('559999-0001');
  assert.deepEqual(anrop, Array(2).fill('http://gateway.test/legalentity/2.0/2281/5599990001'));
});

test('Sundsvalls kommun faktureras via Drakfastigheter i Medelpad', async t => {
  t.mock.method(globalThis, 'fetch', async () => new Response('', { status: 404 }));
  register.laggTillPart(register.forArende('e1')!.id, { roll: 'FAKTURAMOTTAGARE', namn: 'SUNDSVALLS KOMMUN', idnr: '212000-2411', typ: 'ORG', fran: '2020-01-01' } as never, 'Anna');
  const mottagare = await new FaktureringService().mottagare({ id: 'e1' } as never);
  assert.deepEqual(mottagare.find(m => m.legalId === '5560001234'), {
    namn: 'Drakfastigheter AB', organizationName: 'Drakfastigheter AB', legalId: '5560001234', roll: 'FAKTURAMOTTAGARE (Sundsvalls kommun, via Drakfastigheter)',
    addressDetails: { street: 'Box 800', postalCode: '851 23', city: 'Sundsvall' },
  });
});

test('en ny adress i registret ersätter ansökans postort', () => {
  const { id } = register.forArende('e1')!;
  register.genomforAndring(id, { adress: 'Storgatan 1' }, { av: 'Anna', arende: 'e9', anmalare: 'Anna' });
  assert.equal(anlaggning.postadressOrt(register.hamta(id)), 'Sundsvall');
});

test('registret kan inte återställas till demodata i produktion', async () => {
  const fore = register.lista().length;
  await assert.rejects(new AnlaggningController().aterstall(begaran(['RTJ-Ledning', 'CHEFER'])), /utvecklingsmiljön/);
  assert.equal(register.lista().length, fore);
});

test('webbsidan döljer påhittade exempeluppgifter i produktion', () => {
  assert.equal(new ForbundController().uppgifter().demo, false);
});
