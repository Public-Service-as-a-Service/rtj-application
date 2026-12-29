import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { arTillfalligtFel, medOmstart } from '../src/utils/omstart.ts';

const svar = (status: number) => ({ isAxiosError: true, response: { status } });
const NATFEL = { isAxiosError: true };

test('bara fel från en tjänst som är nere räknas som tillfälliga', () => {
  for (const fel of [NATFEL, svar(502), svar(503), svar(504)]) assert.equal(arTillfalligtFel(fel), true);
  for (const fel of [svar(401), svar(403), svar(500), new Error('kod'), null]) assert.equal(arTillfalligtFel(fel), false);
});

test('väntar ut omstarten och ger sedan användaren', async () => {
  const utfall = [NATFEL, svar(502), svar(502)];
  const vantade: number[] = [];
  let omstarter = 0;
  const jag = await medOmstart(
    async () => {
      const fel = utfall.shift();
      if (fel) throw fel;
      return 'Anna';
    },
    () => omstarter++,
    async (ms) => vantade.push(ms),
  );
  assert.equal(jag, 'Anna');
  assert.equal(omstarter, 3);
  assert.deepEqual(vantade, [1000, 2000, 3000]);
});

test('den som är utloggad får besked direkt', async () => {
  let anrop = 0;
  await assert.rejects(medOmstart(async () => { anrop++; throw svar(401); }, () => assert.fail('ingen omstart')));
  assert.equal(anrop, 1);
});

test('inloggningskontrollen och Stanna kvar använder reglerna', () => {
  const las = (fil: string) => readFileSync(new URL(`../src/${fil}`, import.meta.url), 'utf8');
  assert.match(las('auth/AuthContext.tsx'), /medOmstart\(fetchMe/);
  assert.match(las('components/SessionTimeout.tsx'), /arTillfalligtFel\(/);
});
