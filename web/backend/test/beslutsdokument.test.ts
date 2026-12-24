import assert from 'node:assert/strict';
import { test } from 'node:test';
import { beslutaMedDokument } from '../src/utils/beslutsdokument.ts';

const kor = async (fel: { rendera?: boolean; besluta?: boolean; spara?: boolean } = {}) => {
  const steg: string[] = [];
  const gor = (namn: 'rendera' | 'besluta' | 'spara') => async () => {
    steg.push(namn);
    if (fel[namn]) throw new Error(namn);
  };
  const klart = beslutaMedDokument({
    rendera: async () => { await gor('rendera')(); return 'pdf'; },
    besluta: gor('besluta'),
    spara: gor('spara'),
    vidFel: e => steg.push(`fel: ${e.message}`),
  });
  return { steg, klart };
};

test('dokumentet är färdigt innan beslutet fattas', async () => {
  const { steg, klart } = await kor();
  await klart;
  assert.deepEqual(steg, ['rendera', 'besluta', 'spara']);
});

test('dokumentet stoppar aldrig beslutet', async () => {
  const utanDokument = await kor({ rendera: true });
  await utanDokument.klart;
  assert.deepEqual(utanDokument.steg, ['rendera', 'fel: rendera', 'besluta']);

  const osparat = await kor({ spara: true });
  await osparat.klart;
  assert.deepEqual(osparat.steg, ['rendera', 'besluta', 'spara', 'fel: spara']);
});

test('inget dokument sparas när beslutet inte går igenom', async () => {
  const { steg, klart } = await kor({ besluta: true });
  await assert.rejects(klart, /besluta/);
  assert.deepEqual(steg, ['rendera', 'besluta']);
});
