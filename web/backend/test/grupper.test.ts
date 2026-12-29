import assert from 'node:assert/strict';
import { test } from 'node:test';
import { gruppfel, harGrupp } from '../src/utils/grupper.ts';

test('grupper jämförs utan hänsyn till skiftläge, mellanslag och citattecken', () => {
  assert.equal(harGrupp(['rtj-ledning'], ' "RTJ-Ledning" , RTJ-Las'), true);
  assert.equal(harGrupp(['RTJ-Ledningsstab'], 'RTJ-Ledning'), false);
  assert.equal(harGrupp([''], ''), false);
  assert.equal(harGrupp(undefined, 'RTJ-Ledning'), false);
});

test('chefens grupp måste också ge rätt att handlägga', () => {
  const ADMIN_GROUP = 'RTJ-Ledning, RTJ-Handlaggare';
  assert.deepEqual(gruppfel({ ADMIN_GROUP, CHEF_GROUP: 'rtj-ledning' }), []);
  const fel = gruppfel({ ADMIN_GROUP, CHEF_GROUP: 'RTJ-Ledning,RTJ-Chef' });
  assert.equal(fel.length, 1);
  assert.match(fel[0], /RTJ-Chef måste också finnas i ADMIN_GROUP/);
});
