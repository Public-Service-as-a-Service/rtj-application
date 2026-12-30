import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lageForMiljo, miljofel } from '../src/config/miljo.ts';

const ONEGATE = { SAML_CITIZEN_ENTRY_SSO: 'https://idp', SAML_CITIZEN_IDP_PUBLIC_CERT: 'cert', SAML_CITIZEN_CALLBACK_URL: 'https://sp' };

test('utan MILJO startar inget, i stället för att bli demo', () => {
  assert.match(miljofel({})[0], /MILJO måste vara/);
  assert.match(miljofel({ MILJO: 'prod' })[0], /MILJO måste vara/);
  assert.throws(() => lageForMiljo({}));
});

test('läget följer av miljön', () => {
  assert.equal(lageForMiljo({ MILJO: 'utveckling' }), 'demo');
  assert.equal(lageForMiljo({ MILJO: 'utveckling', APP_MODE: 'ad' }), 'ad');
  assert.equal(lageForMiljo({ MILJO: 'test' }), 'ad');
  assert.equal(lageForMiljo({ MILJO: 'produktion' }), 'prod');
});

test('demoläget går inte att slå på i test eller produktion', () => {
  assert.equal(miljofel({ MILJO: 'test', APP_MODE: 'demo' }).length, 1);
  assert.equal(miljofel({ MILJO: 'produktion', ...ONEGATE, APP_MODE: 'demo' }).length, 1);
});

test('utveckling och test klarar sig utan BankID, men inte produktion', () => {
  for (const MILJO of ['utveckling', 'test']) assert.deepEqual(miljofel({ MILJO }), []);
  assert.deepEqual(miljofel({ MILJO: 'produktion', ...ONEGATE }), []);
  assert.equal(miljofel({ MILJO: 'produktion' }).length, 3);
});
