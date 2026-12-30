import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { lasIn } from './las-in.ts';

Object.assign(process.env, { NODE_ENV: 'test', MILJO: 'test', FORBUND: 'medelpad', EPOST_OMDIRIGERAS_TILL: 'test@example.com', LOG_DIR: path.join(os.tmpdir(), 'rtj-process-logg') });
const { ProcessService, natevHinder } = lasIn<typeof import('../src/services/process.service')>('services/process.service');

const { raknaLage } = lasIn<typeof import('../src/services/tillstand.service')>('services/tillstand.service');
const { kopiaAvBeslutTill } = lasIn<typeof import('../src/config/forbund')>('config/forbund');

type Anrop = [string, unknown];
/** En ärendetjänst som sparar anropen, och som kan svara med fel. */
function tjanst(fel: { meddelande?: boolean; anteckning?: boolean } = {}) {
  const anrop: Anrop[] = [];
  const svara = (namn: string, nekas?: boolean) => async (_id: string, body: unknown) => {
    anrop.push([namn, body]);
    if (nekas) throw new Error('motorn svarar inte');
  };
  const process = new ProcessService({ sendProcessMessage: svara('meddelande', fel.meddelande), addNote: svara('anteckning', fel.anteckning) } as never);
  return { anrop, process };
}
const REMISS = { instans: 'POLIS', recipient: 'Polisen i norr', dueAt: '2027-01-20', remissId: 'r1' };

test('processen får veta vad handläggaren och sökanden har gjort', async () => {
  const { anrop, process } = tjanst();
  await process.remissSkickad('a', REMISS);
  await process.kompletteringInkommen('a');
  await process.kompletteringBegard('a');
  await process.handlaggningstidSatt('a', '2027-03-10');
  await process.beviljat('a', { explosiv: true, giltigtTill: '2029-12-30', kopiaTill: 'Miljökontoret' });
  await process.tillstandAterkallat('a', true);
  await process.avslagit('a');
  assert.deepEqual(anrop, [
    ['meddelande', { messageName: 'remiss-skickad', variables: REMISS }],
    ['meddelande', { messageName: 'komplettering-received', variables: {} }],
    ['meddelande', { messageName: 'komplettering-begard', variables: { forstaKontrollKlar: true, fristDatum: '' } }],
    ['meddelande', { messageName: 'handlaggningstid-satt', variables: { forstaKontrollKlar: true, fristDatum: '2027-03-10', paminnelseDatum: '2027-02-24' } }],
    ['meddelande', { messageName: 'beslut-fattat', variables: { beviljat: true, giltigtTill: '2029-12-30', kopiaTill: 'Miljökontoret' } }],
    ['meddelande', { messageName: 'tillstand-aterkallat', variables: {} }],
    ['meddelande', { messageName: 'beslut-fattat', variables: { beviljat: false } }],
  ]);
});

test('ett fel i motorn stoppar inte handläggaren, men syns i historiken när något måste göras för hand', async () => {
  const { anrop, process } = tjanst({ meddelande: true });
  await process.remissSkickad('a', REMISS);
  await process.beviljat('a', { explosiv: true, kopiaTill: 'Miljökontoret' });
  await process.beviljat('a', { explosiv: false });
  await process.tillstandAterkallat('a', false);
  await process.avslagit('a');
  await process.kompletteringInkommen('a');
  await process.kompletteringBegard('a');
  await process.handlaggningstidSatt('a', '2027-03-10');
  assert.deepEqual(anrop.filter(([namn]) => namn === 'anteckning').map(([, body]) => body), [
    { author: 'Processmotorn', body: 'Remissen till Polisen i norr kunde inte skickas automatiskt. Skicka den för hand.' },
    { author: 'Processmotorn', body: 'Processen kunde inte ta hand om det beviljade tillståndet. Gör det här för hand: registrera i NATEV och DAEDALOS, och skicka en kopia av beslutet till Miljökontoret.' },
    { author: 'Processmotorn', body: 'Processen kunde inte ta hand om det beviljade tillståndet. Gör det här för hand: registrera i DAEDALOS.' },
    { author: 'Processmotorn', body: 'Det återkallade tillståndet kunde inte tas bort automatiskt. Ta bort det ur DAEDALOS för hand.' },
  ]);
  await tjanst({ meddelande: true, anteckning: true }).process.remissSkickad('a', REMISS);
});

test('processen får alltid ett slutdatum, annars vet den inte hur länge tillståndet gäller', async () => {
  const { anrop, process } = tjanst();
  await process.beviljat('a', { explosiv: true });
  const { variables } = anrop[0][1] as { variables: { giltigtTill: string; kopiaTill: string } };
  assert.equal(variables.giltigtTill.slice(0, 4), String(new Date().getUTCFullYear() + 3));
  assert.equal(variables.kopiaTill, '');
});

test('bara kommunen som vill ha en kopia av beslutet får den', () => {
  assert.equal(kopiaAvBeslutTill('Timrå Vivsta 1:1'), 'Miljökontoret, Timrå kommun');
  assert.equal(kopiaAvBeslutTill('Timrå'), 'Miljökontoret, Timrå kommun');
  assert.equal(kopiaAvBeslutTill('Sundsvall Bredsand 1:1'), undefined);
  assert.equal(kopiaAvBeslutTill(undefined), undefined);
});

test('NATEV registreras för hand först när processen har haft sin chans, och bara en gång', () => {
  const nu = Date.parse('2026-12-30T12:00:00Z');
  assert.match(natevHinder(null, '2026-12-30T11:59:30Z', nu) ?? '', /Vänta en minut/);
  assert.equal(natevHinder(null, '2026-12-30T11:58:00Z', nu), null);
  assert.equal(natevHinder(null, undefined, nu), null);
  assert.match(natevHinder({ referens: 'N-1' }, '2026-12-01T12:00:00Z', nu) ?? '', /redan registrerat i NATEV \(N-1\)/);
});

test('en remiss är märkt som simulerad så länge kopplingen till just den mottagaren är det', () => {
  const remisser = ['a', 'b', 'c', 'd'].map(id => ({ id, recipient: `Mottagare ${id}`, status: 'SENT' }));
  const utskick = (id: string, referens: string) => ({ created: '2026-12-30T12:00:00Z', body: `#tillstand {"typ":"REMISS_UTSKICK","remissId":"${id}","referens":"${referens}"}\nText` });
  const notes = [
    utskick('a', 'SIMULERAD-POLISEN-1a2b3c4d'),
    utskick('b', 'POL-2027-17'),
    { created: '2026-12-30T12:00:00Z', body: 'Remissen till Mottagare c är skickad. Svar senast 2027-01-20. Referens: SIMULERAD-POLISEN-1a2b3c4d.' },
  ];
  const lage = raknaLage({} as never, notes as never, remisser, []);
  assert.deepEqual(lage.remisser.map(r => r.utskick), ['SIMULERAD', 'SKICKAD', 'SIMULERAD', 'REGISTRERAD']);
});
