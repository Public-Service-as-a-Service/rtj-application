import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { parse } from 'yaml';

/** Vilka tjänster i compose-filerna som når varandra, och vilka nycklar de har. */
interface Tjanst {
  ports?: unknown;
  network_mode?: unknown;
  networks?: string[] | Record<string, unknown>;
  environment?: Record<string, string>;
}
interface Compose {
  services: Record<string, Tjanst>;
  networks: Record<string, { internal?: boolean } | null>;
}

const las = (fil: string): Compose => parse(fs.readFileSync(new URL(`../../../${fil}`, import.meta.url), 'utf8')) as Compose;
// Utan "networks" hamnar en tjänst på default, dit Dokploy även kopplar tjänsterna som har en domän.
const nat = (t: Tjanst): string[] => (!t.networks ? ['default'] : Array.isArray(t.networks) ? t.networks : Object.keys(t.networks));
const nycklar = (t: Tjanst): string[] => Object.keys(t.environment ?? {}).filter(n => n.startsWith('NYCKEL_')).sort();

const MILJOER = [
  {
    fil: 'docker-compose.yml', domaner: ['rtjp-proxy', 'rtjp-info'], sidor: ['rtjp-frontend'], bff: 'rtjp-bff', rtj: 'rtjp-rtj', motor: 'rtjp-operaton',
    databaser: ['rtjp-db', 'rtjp-operaton-db'], mockgw: 'rtjp-mockgw',
  },
  { fil: 'docker-compose.drift.yml', domaner: ['frontend'], sidor: [], bff: 'bff', rtj: 'rtj', motor: 'operaton', databaser: ['db', 'operaton-db'] },
];

for (const m of MILJOER) {
  const { services, networks } = las(m.fil);
  const nar = (fran: string, till: string): boolean => nat(services[fran]).some(n => nat(services[till]).includes(n));

  test(`${m.fil}: inget har öppna portar eller står utanför näten`, () => {
    for (const [namn, t] of Object.entries(services)) {
      assert.equal(t.ports, undefined, `${namn} har öppna portar`);
      assert.equal(t.network_mode, undefined, namn);
      if (!m.domaner.includes(namn)) assert.ok(!nat(t).includes('default'), `${namn} ligger på default`);
    }
  });

  test(`${m.fil}: från sidorna går det bara att nå webbens backend`, () => {
    for (const fran of [...m.domaner, ...m.sidor]) {
      for (const till of [m.rtj, m.motor, ...m.databaser, ...(m.mockgw ? [m.mockgw] : [])]) assert.ok(!nar(fran, till), `${fran} når ${till}`);
    }
    assert.ok(nar(m.sidor[0] ?? m.domaner[0], m.bff));
  });

  test(`${m.fil}: databaserna nås bara av ärendetjänsten och motorn, och saknar internet`, () => {
    for (const db of m.databaser) {
      const fran = Object.keys(services).filter(namn => !m.databaser.includes(namn) && nar(namn, db));
      assert.deepEqual(fran.sort(), [m.rtj, m.motor].sort());
      assert.ok(nat(services[db]).every(n => networks[n]?.internal === true), db);
    }
  });

  test(`${m.fil}: tjänsterna som ska prata med varandra når varandra`, () => {
    assert.ok(nar(m.bff, m.rtj));
    assert.ok(nar(m.rtj, m.motor));
    // Eneo, Messaging och Lantmäteriet ligger utanför
    for (const t of [m.bff, m.rtj, m.motor]) assert.ok(nat(services[t]).some(n => !networks[n]?.internal), `${t} når inte internet`);
  });

  test(`${m.fil}: varje tjänst har bara de nycklar den behöver`, () => {
    const med = Object.fromEntries(Object.entries(services).map(([namn, t]) => [namn, nycklar(t)]).filter(([, n]) => n.length > 0));
    assert.deepEqual(med, {
      [m.bff]: ['NYCKEL_WEBB'],
      [m.rtj]: ['NYCKEL_ARENDETJANST', 'NYCKEL_PROCESSMOTOR', 'NYCKEL_WEBB'],
      [m.motor]: ['NYCKEL_ARENDETJANST', 'NYCKEL_MODELLERARE', 'NYCKEL_PROCESSMOTOR'],
      ...(m.mockgw ? { [m.mockgw]: ['NYCKEL_ARENDETJANST', 'NYCKEL_PROCESSMOTOR'] } : {}),
    });
    for (const namn of ['NYCKEL_WEBB', 'NYCKEL_ARENDETJANST', 'NYCKEL_PROCESSMOTOR']) {
      assert.match(services[m.rtj].environment?.[namn] ?? '', new RegExp(`^\\$\\{${namn}:\\?`), `${namn} krävs`);
    }
  });
}
