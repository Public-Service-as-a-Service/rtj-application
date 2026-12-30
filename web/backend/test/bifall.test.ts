import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { lasIn } from './las-in.ts';

Object.assign(process.env, { NODE_ENV: 'test', MILJO: 'test', FORBUND: 'medelpad', EPOST_OMDIRIGERAS_TILL: 'test@example.com', LOG_DIR: path.join(os.tmpdir(), 'rtj-bifall-logg') });
const { TillstandController } = lasIn<typeof import('../src/controllers/tillstand.controller')>('controllers/tillstand.controller');
const { explosivTidText } = lasIn<typeof import('../src/config/verksamhet')>('config/verksamhet');

const FORESTANDARE = { id: 'p1', role: 'RESPONSIBLE_PERSON', firstName: 'Karin', lastName: 'Boström' };
const handelse = (tid: string, h: object) => ({ created: `2026-12-30T${tid}:00Z`, body: `#tillstand ${JSON.stringify(h)}\nText` });
const FULLSTANDIG = handelse('10:00', { typ: 'FULLSTANDIG', datum: '2026-12-30' });
const KOMPLETTERING = handelse('11:00', { typ: 'KOMPLETTERING', text: 'Ritning' });
const POLISEN = { id: 'r1', instans: 'POLIS', status: 'RESPONDED' };

type Lage = { typ?: string; notes?: object[]; remisser?: object[] };
/** Handläggningen av ett ärende där allt är klart för bifall, utom det som testet ändrar. */
function handlaggning({ typ = 'EXPLOSIV_VARA', notes = [FULLSTANDIG], remisser = [POLISEN] }: Lage) {
  const beslut: string[] = [];
  const sparat: string[] = [];
  const alla = [
    handelse('08:00', { typ: 'ANSOKAN_TILLAGG', tillagg: { subtyp: 'NY_ANLAGGNING' } }),
    handelse('09:00', { typ: 'PROVNING', personId: 'p1', godkand: true }),
    ...notes,
  ];
  const c = Object.assign(new TillstandController(), {
    errands: { getErrand: async () => ({ id: 'a', typeSlug: typ, status: 'REGISTERED' }), getNotes: async () => alla, getStakeholders: async () => [FORESTANDARE] },
    tillstand: { remisser: async () => remisser, handelse: async (_id: string, h: { typ: string }) => sparat.push(h.typ) },
    notiser: { skapaTill: async () => undefined, handlaggare: () => [] },
    verkstall: async (_e: unknown, f: { utfallKod: string }) => beslut.push(f.utfallKod),
  });
  const req = (username: string) => ({ session: { user: { username, name: username } } }) as never;
  return {
    beslut, sparat,
    besluta: (utfall: string) => c.beslutsforslag('a', req('hampus'), { utfall: utfall as never, motivering: 'Skäl', villkor: 'Villkor' }),
    granska: () => c.kvalitetsgranskning('a', req('tilda'), { godkann: true }),
  };
}
const nekas = (saknas: string) => ({ status: 409, message: `Bifall kan inte beslutas än. Det saknas: ${saknas}.` });

test('bifall beslutas när ansökan är fullständig och polisen har svarat', async () => {
  for (const utfall of ['BIFALL', 'BIFALL_MED_VILLKOR']) {
    const h = handlaggning({});
    await h.besluta(utfall);
    assert.deepEqual(h.beslut, [utfall]);
  }
});

test('bifall för explosiv vara stoppas tills polisen har svarat på alla remisser', async () => {
  const fall = [
    [],
    [{ ...POLISEN, status: 'SENT' }],
    [POLISEN, { ...POLISEN, id: 'r2', status: 'SENT' }],
    [{ ...POLISEN, instans: 'MILJOKONTOR' }],
  ];
  for (const remisser of fall) {
    const h = handlaggning({ remisser });
    await assert.rejects(h.besluta('BIFALL'), nekas('polisens yttrande'));
    assert.deepEqual(h.beslut, []);
  }
});

test('bifall för brandfarlig vara väntar inte på polisen', async () => {
  const h = handlaggning({ typ: 'BRANDFARLIG_VARA', remisser: [] });
  await h.besluta('BIFALL');
  assert.deepEqual(h.beslut, ['BIFALL']);
});

test('bifall stoppas tills ansökan är fullständig, även när en komplettering har begärts efteråt', async () => {
  for (const typ of ['EXPLOSIV_VARA', 'BRANDFARLIG_VARA']) {
    for (const notes of [[], [FULLSTANDIG, KOMPLETTERING]]) {
      const h = handlaggning({ typ, notes });
      await assert.rejects(h.besluta('BIFALL_MED_VILLKOR'), nekas('bedömning att ansökan är fullständig'));
      assert.deepEqual(h.beslut, []);
    }
  }
  await assert.rejects(handlaggning({ notes: [], remisser: [] }).besluta('BIFALL'), nekas('bedömning att ansökan är fullständig och polisens yttrande'));
});

test('avslag och avskrivning går att besluta på befintligt underlag', async () => {
  const avskriven = handlaggning({ notes: [], remisser: [] });
  await avskriven.besluta('AVSKRIVS');
  assert.deepEqual(avskriven.beslut, ['AVSKRIVS']);
  const avslag = handlaggning({ notes: [], remisser: [] });
  await avslag.besluta('AVSLAG_MED_FORBUD');
  assert.deepEqual(avslag.sparat, ['BESLUTSFORSLAG']);
});

test('ett förslag om bifall kontrolleras igen när det kvalitetsgranskas', async () => {
  const forslag = (utfallKod: string) => handelse('10:30', { typ: 'BESLUTSFORSLAG', utfallKod, av: 'hampus' });
  const h = handlaggning({ notes: [FULLSTANDIG, forslag('BIFALL'), KOMPLETTERING] });
  await assert.rejects(h.granska(), nekas('bedömning att ansökan är fullständig'));
  assert.deepEqual([h.beslut, h.sparat], [[], []]);
  const avslag = handlaggning({ notes: [forslag('AVSLAG_MED_FORBUD')], remisser: [] });
  await avslag.granska();
  assert.deepEqual(avslag.beslut, ['AVSLAG_MED_FORBUD']);
});

test('handläggningsstödet lovar aldrig längre tid än tre år för explosiv vara', () => {
  const g = { egenSotning: 6, brandfarligVara: 5, explosivVara: 3, slutdatum: ['03-01'] };
  assert.equal(explosivTidText(g), 'högst tre år (19 b § LBE)');
  assert.equal(explosivTidText({ ...g, explosivVara: 2 }), 'högst två år till nästa fasta datum (19 b § LBE)');
});
