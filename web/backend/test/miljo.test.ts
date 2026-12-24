import assert from 'node:assert/strict';
import { test } from 'node:test';
import { adressera, lageForMiljo, miljofel } from '../src/config/miljo.ts';

const EGEN = 'utvecklare@example.com';
const ONEGATE = { SAML_CITIZEN_ENTRY_SSO: 'https://idp', SAML_CITIZEN_IDP_PUBLIC_CERT: 'cert', SAML_CITIZEN_CALLBACK_URL: 'https://sp' };

test('utan MILJO startar inget, i stället för att bli demo', () => {
  assert.match(miljofel({})[0], /MILJO måste vara/);
  assert.match(miljofel({ MILJO: 'prod', EPOST_OMDIRIGERAS_TILL: EGEN })[0], /MILJO måste vara/);
  assert.throws(() => lageForMiljo({}));
});

test('läget följer av miljön', () => {
  assert.equal(lageForMiljo({ MILJO: 'utveckling' }), 'demo');
  assert.equal(lageForMiljo({ MILJO: 'utveckling', APP_MODE: 'ad' }), 'ad');
  assert.equal(lageForMiljo({ MILJO: 'test' }), 'ad');
  assert.equal(lageForMiljo({ MILJO: 'produktion' }), 'prod');
});

test('demoläget går inte att slå på i test eller produktion', () => {
  assert.equal(miljofel({ MILJO: 'test', EPOST_OMDIRIGERAS_TILL: EGEN, APP_MODE: 'demo' }).length, 1);
  assert.equal(miljofel({ MILJO: 'produktion', ...ONEGATE, APP_MODE: 'demo' }).length, 1);
});

test('utveckling och test kräver en egen adress', () => {
  for (const MILJO of ['utveckling', 'test']) {
    assert.match(miljofel({ MILJO, EPOST_OMDIRIGERAS_TILL: ' ' })[0], /EPOST_OMDIRIGERAS_TILL saknas/);
    assert.deepEqual(miljofel({ MILJO, EPOST_OMDIRIGERAS_TILL: EGEN }), []);
  }
});

test('produktion får inte omdirigera e-post och kräver BankID', () => {
  assert.deepEqual(miljofel({ MILJO: 'produktion', ...ONEGATE }), []);
  assert.match(miljofel({ MILJO: 'produktion', ...ONEGATE, EPOST_OMDIRIGERAS_TILL: EGEN })[0], /får inte vara satt/);
  assert.equal(miljofel({ MILJO: 'produktion' }).length, 3);
});

test('e-post går till den egna adressen utanför produktion', () => {
  const brev = { till: 'registrator@example.org', amne: 'Remiss' };
  for (const MILJO of ['utveckling', 'test']) {
    assert.deepEqual(adressera(brev, { MILJO, EPOST_OMDIRIGERAS_TILL: EGEN }), { till: EGEN, amne: '[Till registrator@example.org] Remiss' });
    assert.throws(() => adressera(brev, { MILJO }), /skickas inte/);
  }
  assert.deepEqual(adressera({ till: EGEN, amne: 'Hej' }, { MILJO: 'test', EPOST_OMDIRIGERAS_TILL: EGEN }), { till: EGEN, amne: 'Hej' });
  assert.deepEqual(adressera(brev, { MILJO: 'produktion' }), brev);
});
