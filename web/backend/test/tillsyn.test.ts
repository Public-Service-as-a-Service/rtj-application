import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { lasIn } from './las-in.ts';

Object.assign(process.env, { NODE_ENV: 'test', MILJO: 'test', FORBUND: 'medelpad', LOG_DIR: path.join(os.tmpdir(), 'rtj-tillsyn-logg') });
const { TillsynController } = lasIn<typeof import('../src/controllers/tillsyn.controller')>('controllers/tillsyn.controller');
const { NotisService } = lasIn<typeof import('../src/services/notis.service')>('services/notis.service');

type Handelse = { typ: string; text?: string; sammanhang?: string; godkand?: boolean; utanKommunicering?: string };
const handelse = (tid: string, h: object) => ({ created: `2026-12-01T${tid}:00Z`, body: `#tillstand ${JSON.stringify(h)}\nText` });
const start = (lagar: string[]) => handelse('08:00', { typ: 'TILLSYN_START', lagar });
const UTAN_BESOK = handelse('08:30', { typ: 'UTAN_PLATSBESOK', text: 'Underlaget räcker' });
const BRIST = handelse('09:00', { typ: 'BRIST', brist: { id: 'b1', beskrivning: 'Blockerad utrymningsväg', omrade: 'Utrymning', lagrum: 'LSO 2 kap. 2 §' } });
const LBE_BRIST = handelse('09:10', { typ: 'BRIST', brist: { id: 'b2', beskrivning: 'Skyltning saknas', omrade: 'Hantering av brandfarliga och explosiva varor' } });
const OKAND_BRIST = handelse('09:20', { typ: 'BRIST', brist: { id: 'b3', beskrivning: 'Övrigt' } });
const kommunicerat = (frist: string) => handelse('10:00', { typ: 'KOMMUNICERING', frist });
const PASSERAD = kommunicerat('2026-12-15');
const PAGAR = kommunicerat('2999-01-01');
const KRAV = ['b1', 'b2', 'b3'].map(bristId => ({ bristId, krav: 'Åtgärda', atgardstid: '2027-03-01' }));

function tillsyn({ lagar = ['LSO'], notes = [BRIST, PASSERAD], epost = 'verksamheten@example.org', status = 'ONGOING', epostfel = false } = {}) {
  const sparat: Handelse[] = [];
  const dokument: Record<string, string>[] = [];
  const mejl: { till: string; text: string; bilagor: { namn: string }[] }[] = [];
  const c = Object.assign(new TillsynController(), {
    errands: { getErrand: async () => ({ id: 'a', errandNumber: 'T-1', typeSlug: 'TILLSYN', status, applicantEmail: epost }), getNotes: async () => [start(lagar), UTAN_BESOK, ...notes], addDecisionPdf: async () => undefined },
    arenden: { handelse: async (_id: string, h: Handelse) => sparat.push(h), besluta: async () => undefined, status: async () => undefined, laddaUppPdf: async () => ({ id: 'pdf', namn: 'pdf' }) },
    dokument: { renderTillstandPdf: async (u: Record<string, string>) => { dokument.push(u); return Buffer.from('pdf'); } },
    notiser: {
      skapa: async () => undefined, skapaTill: async () => undefined, handlaggare: () => [], epost: async () => undefined,
      skickaEpost: async (till: string, _amne: string, text: string, bilagor: { namn: string }[]) => {
        if (epostfel) throw new Error('nere');
        mejl.push({ till, text, bilagor });
      },
    },
  });
  const req = (username: string) => ({ session: { user: { username, name: username } } }) as never;
  return {
    sparat, dokument, mejl,
    typer: () => sparat.map(h => h.typ),
    foresla: (utfall: string, mer: object = {}) => c.beslutsforslag('a', req('hampus'), { utfall, motivering: 'Motivering', krav: KRAV, ...mer } as never),
    granska: () => c.kvalitetsgranskning('a', req('tilda'), { godkann: true }),
    kommunicera: (body: object = {}) => c.kommunicering('a', req('hampus'), body),
    vite: () => c.vite('a', req('hampus'), { belopp: '1 000 kronor', text: 'Skäl' }),
  };
}
const forslag = (utfallKod: string, mer: object = {}) => handelse('11:00', { typ: 'BESLUTSFORSLAG', utfallKod, motivering: 'Motivering', krav: KRAV, av: 'hampus', avNamn: 'hampus', ...mer });

test('föreläggande, förbud och återkallelse kräver kommunicering och att fristen har gått ut', async () => {
  for (const utfall of ['FORELAGGANDE', 'FORBUD', 'ATERKALLELSE']) {
    const lagar = ['LSO', 'LBE'];
    await assert.rejects(tillsyn({ lagar, notes: [BRIST] }).foresla(utfall), /Kommunicera bristerna/);
    await assert.rejects(tillsyn({ lagar, notes: [BRIST, PAGAR] }).foresla(utfall), /till och med 2999-01-01/);
    const klar = tillsyn({ lagar });
    await klar.foresla(utfall);
    assert.deepEqual(klar.typer(), ['BESLUTSFORSLAG']);
  }
});

test('brister som har tillkommit eller ändrats måste kommuniceras', async () => {
  const brist = (h: object) => handelse('10:30', { typ: 'BRIST', brist: h });
  const sammaText = { id: 'b1', beskrivning: 'Blockerad utrymningsväg' };
  await assert.rejects(tillsyn({ notes: [BRIST, PASSERAD, brist({ id: 'b2', beskrivning: 'Ny' })] }).foresla('FORELAGGANDE'), /efter kommuniceringen/);
  await assert.rejects(tillsyn({ notes: [BRIST, PASSERAD, brist({ id: 'b1', beskrivning: 'Ändrad' })] }).foresla('FORELAGGANDE'), /efter kommuniceringen/);
  await tillsyn({ notes: [BRIST, PASSERAD, brist({ ...sammaText, bilagor: [{ id: 'f', namn: 'foto' }] })] }).foresla('FORELAGGANDE');
});

test('ett beslut som inte kan vänta kräver ett skäl, som står i beslutet', async () => {
  await assert.rejects(tillsyn({ notes: [BRIST] }).foresla('FORBUD', { utanKommunicering: '  ' }), /Kommunicera bristerna/);
  const t = tillsyn({ notes: [BRIST] });
  await t.foresla('FORBUD', { utanKommunicering: 'Fara för liv' });
  assert.equal(t.sparat[0].utanKommunicering, 'Fara för liv');

  const g = tillsyn({ notes: [BRIST, forslag('FORBUD', { utanKommunicering: 'Fara för liv' })] });
  await g.granska();
  assert.match(g.dokument[0].motivering, /utan att verksamheten har fått yttra sig.*Fara för liv/s);
});

test('ett förslag utan kommunicering går inte att godkänna', async () => {
  const t = tillsyn({ notes: [BRIST, forslag('FORELAGGANDE')] });
  await assert.rejects(t.granska(), /Kommunicera bristerna/);
  assert.deepEqual(t.sparat, []);
});

test('föreläggande och förbud går inte att besluta utan brister', async () => {
  for (const utfall of ['FORELAGGANDE', 'FORBUD']) {
    await assert.rejects(tillsyn({ notes: [] }).foresla(utfall, { utanKommunicering: 'Brådskar' }), /Registrera minst en brist/);
  }
  await tillsyn({ notes: [] }).foresla('AVSKRIVNING_INGA_BRISTER');
});

test('kommuniceringen skickas med e-post, med dokumentet bifogat', async () => {
  const t = tillsyn({ notes: [BRIST] });
  await t.kommunicera({ text: 'Hej' });
  assert.equal(t.mejl[0].till, 'verksamheten@example.org');
  assert.equal(t.mejl[0].bilagor.length, 1);
  assert.match(t.mejl[0].text, /Hej/);
  assert.equal(t.sparat[0].sammanhang, 'e-post');
});

test('kommuniceringen registreras bara när den har skickats', async () => {
  const nere = tillsyn({ notes: [BRIST], epostfel: true });
  await assert.rejects(nere.kommunicera());
  assert.deepEqual(nere.sparat, []);

  const utanAdress = tillsyn({ notes: [BRIST], epost: '' });
  await assert.rejects(utanAdress.kommunicera(), /e-postadress/);
  await utanAdress.kommunicera({ annatSatt: 'brev' });
  assert.equal(utanAdress.sparat[0].sammanhang, 'brev');
  assert.deepEqual(utanAdress.mejl, []);
});

test('beslutet skickas med e-post, och annars syns det i ärendet', async () => {
  const notes = [BRIST, PASSERAD, forslag('FORELAGGANDE')];
  const utskick = (t: ReturnType<typeof tillsyn>) => t.sparat.find(h => h.typ === 'UTSKICK');
  const skickat = tillsyn({ notes });
  await skickat.granska();
  assert.equal(skickat.mejl[0].bilagor.length, 1);
  assert.equal(utskick(skickat)?.godkand, true);

  for (const [lage, text] of [[{ epostfel: true }, /gick inte/], [{ epost: '' }, /adress saknas/]] as const) {
    const t = tillsyn({ notes, ...lage });
    await t.granska();
    assert.ok(t.typer().includes('BESLUT'));
    assert.equal(utskick(t)?.godkand, false);
    assert.match(utskick(t)?.text ?? '', text);
  }
});

test('beslutet anger lagarna som bristerna hör till, och handläggarens stöd', async () => {
  const LSO = 'Lag (2003:778) om skydd mot olyckor, 2 kap. 2 § och 5 kap. 2 §';
  const LBE = 'Lag (2010:1011) om brandfarliga och explosiva varor, 6 och 25 §§';
  const lagrum = async (notes: object[], lagar = ['LSO', 'LBE'], utfall = 'FORELAGGANDE', mer: object = {}) => {
    const t = tillsyn({ lagar, notes: [...notes, PASSERAD, forslag(utfall, mer)] as never });
    await t.granska();
    return t.dokument[0].lagrum;
  };
  assert.equal(await lagrum([BRIST]), LSO);
  assert.equal(await lagrum([LBE_BRIST]), LBE);
  assert.equal(await lagrum([BRIST, LBE_BRIST]), `${LSO}\n${LBE}`);
  assert.equal(await lagrum([OKAND_BRIST]), `${LSO}\n${LBE}`);
  assert.equal(await lagrum([BRIST], ['LSO'], 'FORBUD', { stod: 'MSBFS 2013:3' }), `${LSO}\nMSBFS 2013:3`);
  assert.match(await lagrum([LBE_BRIST], ['LBE'], 'ATERKALLELSE'), /varor, 20 §$/);
});

test('förslaget om vite anger lagen som de kvarstående bristerna hör till', async () => {
  const beslut = handelse('12:00', { typ: 'BESLUT', utfallKod: 'FORELAGGANDE', krav: [{ bristId: 'b2', krav: 'Skylta', atgardstid: '2026-12-10' }] });
  const t = tillsyn({ lagar: ['LSO', 'LBE'], notes: [BRIST, LBE_BRIST, PASSERAD, beslut], status: 'FOLLOW_UP' });
  await t.vite();
  assert.equal(t.dokument[0].lagrum, 'Lag (2010:1011) om brandfarliga och explosiva varor, 6 och 25 §§\nLag (1985:206) om viten');
});

test('adressen måste vara giltig och sparas i ärendet', async () => {
  const sparade: string[] = [];
  const c = Object.assign(new TillsynController(), {
    errands: { getErrand: async () => ({ id: 'a', typeSlug: 'TILLSYN' }) }, arenden: { handelse: async () => undefined }, tillsyn: { sattEpost: async (_id: string, e: string) => sparade.push(e) },
  });
  const req = { session: { user: { username: 'hampus' } } } as never;
  await assert.rejects(c.epost('a', req, { epost: 'ingen adress' }), /giltig e-postadress/);
  await c.epost('a', req, { epost: ' verksamheten@example.org ' });
  assert.deepEqual(sparade, ['verksamheten@example.org']);
});

test('e-post med bilagor går till ärendetjänsten, och felet kommer fram', async () => {
  const anrop: Record<string, unknown>[] = [];
  const n = Object.assign(new NotisService(), { api: { post: async (_u: string, d: Record<string, unknown>) => anrop.push(d) } });
  await n.skickaEpost('a@example.org', 'Ämne', 'Text', [{ namn: 'Beslut.pdf', innehall: Buffer.from('pdf') }]);
  assert.deepEqual(anrop[0].attachments, [{ name: 'Beslut.pdf', contentType: 'application/pdf', content: 'cGRm' }]);

  Object.assign(n, { api: { post: async () => { throw new Error('nere'); } } });
  await assert.rejects(n.skickaEpost('a@example.org', 'Ämne', 'Text'), /nere/);
  await n.epost('a@example.org', 'Ämne', 'Text');
});
