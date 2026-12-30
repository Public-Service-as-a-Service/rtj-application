import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { lasIn } from './las-in.ts';

Object.assign(process.env, { NODE_ENV: 'test', MILJO: 'test', FORBUND: 'medelpad', EPOST_OMDIRIGERAS_TILL: 'test@example.com', LOG_DIR: path.join(os.tmpdir(), 'rtj-process-logg') });
const { ProcessService, natevHinder } = lasIn<typeof import('../src/services/process.service')>('services/process.service');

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
  await process.beslutFattat('a', true, true);
  assert.deepEqual(anrop, [
    ['meddelande', { messageName: 'remiss-skickad', variables: REMISS }],
    ['meddelande', { messageName: 'komplettering-received', variables: {} }],
    ['meddelande', { messageName: 'beslut-fattat', variables: { beviljat: true } }],
  ]);
});

test('ett fel i motorn stoppar inte handläggaren, men syns i historiken när något måste göras för hand', async () => {
  const { anrop, process } = tjanst({ meddelande: true });
  await process.remissSkickad('a', REMISS);
  await process.beslutFattat('a', true, true);
  await process.beslutFattat('a', false, false);
  await process.kompletteringInkommen('a');
  assert.deepEqual(anrop.filter(([namn]) => namn === 'anteckning').map(([, body]) => body), [
    { author: 'Processmotorn', body: 'Remissen till Polisen i norr kunde inte skickas automatiskt. Skicka den för hand.' },
    { author: 'Processmotorn', body: 'Tillståndet kunde inte registreras i NATEV automatiskt. Registrera det under Uppföljning.' },
  ]);
  await tjanst({ meddelande: true, anteckning: true }).process.remissSkickad('a', REMISS);
});

test('NATEV registreras för hand först när processen har haft sin chans, och bara en gång', () => {
  const nu = Date.parse('2026-12-30T12:00:00Z');
  assert.match(natevHinder(null, '2026-12-30T11:59:30Z', nu) ?? '', /Vänta en minut/);
  assert.equal(natevHinder(null, '2026-12-30T11:58:00Z', nu), null);
  assert.equal(natevHinder(null, undefined, nu), null);
  assert.match(natevHinder({ referens: 'N-1' }, '2026-12-01T12:00:00Z', nu) ?? '', /redan registrerat i NATEV \(N-1\)/);
});
