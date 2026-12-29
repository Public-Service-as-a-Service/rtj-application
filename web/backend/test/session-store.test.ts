import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import express from 'express';
import session from 'express-session';
import { sessionskrypto, sessionStoreVal, skapaSessionStore } from '../src/utils/session-store.ts';

const HEMLIGHET = 'hemlighet';
const PNR = '191212121212';
const rot = fs.mkdtempSync(path.join(os.tmpdir(), 'sessioner-'));
after(() => fs.rmSync(rot, { recursive: true, force: true }));

let nr = 0;
const nyKatalog = () => path.join(rot, String(nr++));
const filer = (katalog: string) => fs.readdirSync(katalog).filter(f => f.endsWith('.json'));
const lager = (katalog: string, hemlighet = HEMLIGHET, ttlSekunder = 1200) =>
  skapaSessionStore({ typ: 'file', katalog, redis: { host: '', port: 0 } }, { hemlighet, ttlSekunder, logg: () => undefined });

/** En minimal app med samma sessionsinställningar som BFF:en. Varje anrop till starta motsvarar en omstart. */
const starta = async (katalog: string, hemlighet = HEMLIGHET, maxAge = 1_200_000) => {
  const app = express();
  app.use(session({ store: await lager(katalog, hemlighet, maxAge / 1000), secret: 'kaka', resave: false, saveUninitialized: false, cookie: { maxAge } }));
  app.get('/in', (req, res) => {
    (req.session as any).user = { personNumber: PNR };
    req.session.save(() => res.json({}));
  });
  app.get('/jag', (req, res) => void res.status((req.session as any).user ? 200 : 401).json((req.session as any).user ?? null));
  app.get('/ut', (req, res) => req.session.destroy(() => res.json({})));
  const server = http.createServer(app).listen(0);
  await new Promise(r => server.once('listening', r));
  // Faller ett test innan det stoppar servern ska körningen ändå avslutas.
  server.unref();
  const bas = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    hamta: (vag: string, kaka = '') => fetch(bas + vag, { headers: { cookie: kaka }, signal: AbortSignal.timeout(5000) }),
    stoppa: () => new Promise(r => { server.close(r); server.closeAllConnections(); }),
  };
};
/** Läser hela svaret: huvudet skickas innan inloggningen har sparats klart, och då kan nästa anrop hinna före. */
const loggaIn = async (app: Awaited<ReturnType<typeof starta>>) => {
  const svar = await app.hamta('/in');
  await svar.text();
  return svar.headers.get('set-cookie')!.split(';')[0];
};

test('inloggningen finns kvar efter omstart, och personnumret står inte i filen', async () => {
  const katalog = nyKatalog();
  const forsta = await starta(katalog);
  const kaka = await loggaIn(forsta);
  assert.equal((await forsta.hamta('/jag', kaka)).status, 200);
  await forsta.stoppa();

  assert.equal(filer(katalog).length, 1);
  const innehall = fs.readFileSync(path.join(katalog, filer(katalog)[0]), 'utf8');
  assert.ok(!innehall.includes(PNR) && !Buffer.from(innehall, 'base64').includes(PNR));
  assert.ok(!innehall.includes('user'));

  const andra = await starta(katalog);
  const svar = await andra.hamta('/jag', kaka);
  assert.equal(svar.status, 200);
  assert.deepEqual(await svar.json(), { personNumber: PNR });
  await andra.stoppa();
});

test('utloggning tar bort filen', async () => {
  const katalog = nyKatalog();
  const app = await starta(katalog);
  const kaka = await loggaIn(app);
  await app.hamta('/ut', kaka);
  assert.equal(filer(katalog).length, 0);
  assert.equal((await app.hamta('/jag', kaka)).status, 401);
  await app.stoppa();
});

test('en fil som inte går att läsa ger utloggning, inte fel eller ett anrop som hänger', async () => {
  const katalog = nyKatalog();
  const forsta = await starta(katalog);
  const kaka = await loggaIn(forsta);
  await forsta.stoppa();

  const nyNyckel = await starta(katalog, 'annan hemlighet');
  assert.equal((await nyNyckel.hamta('/jag', kaka)).status, 401);
  await nyNyckel.stoppa();

  fs.writeFileSync(path.join(katalog, filer(katalog)[0] ?? 'x.json'), 'skräp');
  const trasig = await starta(katalog);
  assert.equal((await trasig.hamta('/jag', kaka)).status, 401);
  await trasig.stoppa();
});

test('en inloggning går ut även om tjänsten var nere under tiden', async () => {
  const katalog = nyKatalog();
  const forsta = await starta(katalog, HEMLIGHET, 300);
  const kaka = await loggaIn(forsta);
  await forsta.stoppa();
  await new Promise(r => setTimeout(r, 400));
  const andra = await starta(katalog, HEMLIGHET, 300);
  assert.equal((await andra.hamta('/jag', kaka)).status, 401);
  await andra.stoppa();
});

test('ett samtidigt anrop återskapar inte en utloggad session', async () => {
  const katalog = nyKatalog();
  const store = await lager(katalog);
  const data = { cookie: { originalMaxAge: 1_200_000 }, user: {} } as any;
  for (let i = 0; i < 50; i++) {
    const sid = `s${i}`;
    await new Promise(r => store.set(sid, data, r));
    await Promise.all([
      new Promise(r => store.touch!(sid, data, r as () => void)),
      new Promise(r => setTimeout(() => store.destroy(sid, r), (i % 10) / 5)),
    ]);
  }
  assert.deepEqual(filer(katalog), []);
});

test('krypteringen godtar inte ändrad data', () => {
  const { kryptera, dekryptera } = sessionskrypto(HEMLIGHET);
  const text = kryptera({ a: 1 });
  assert.deepEqual(dekryptera(text), { a: 1 });
  const data = Buffer.from(text, 'base64');
  data[data.length - 1] ^= 1;
  assert.equal(dekryptera(data.toString('base64')), null);
  assert.notEqual(kryptera({ a: 1 }), text);
});

test('filer i drift, minne lokalt, och felstavade val stoppar starten', () => {
  const drift = { NODE_ENV: 'production', ANLAGGNING_DATA: '/data/anlaggningar.json' };
  assert.equal(sessionStoreVal(drift).typ, 'file');
  assert.equal(sessionStoreVal(drift).katalog, '/data/sessioner');
  assert.equal(sessionStoreVal({ NODE_ENV: 'development' }).typ, 'memory');
  assert.throws(() => sessionStoreVal({ SESSION_STORE: 'fil' }), /SESSION_STORE/);
  assert.throws(() => sessionStoreVal({ SESSION_STORE: 'redis' }), /REDIS_HOST/);
  assert.deepEqual(sessionStoreVal({ SESSION_STORE: 'redis', REDIS_HOST: 'r', REDIS_PORT: '' }).redis, { host: 'r', port: 6379, password: undefined });
});

test('BFF:en och båda compose-filerna använder lagret', () => {
  const las = (fil: string) => fs.readFileSync(new URL(`../${fil}`, import.meta.url), 'utf8');
  assert.match(las('src/app.ts'), /store: this\.sessionStore/);
  for (const fil of ['../../docker-compose.yml', '../../docker-compose.drift.yml']) {
    assert.match(las(fil), /SESSION_STORE: \$\{SESSION_STORE:-file\}/);
  }
});
