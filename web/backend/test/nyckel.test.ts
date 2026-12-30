import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { after, test } from 'node:test';
import { lasIn } from './las-in.ts';

const NYCKEL_WEBB = 'webbens-nyckel-i-testerna-1234567890';
let status = 200;
const anrop: { vag?: string; nyckel?: string }[] = [];
const server = http.createServer((req, res) => {
  anrop.push({ vag: req.url, nyckel: req.headers.authorization });
  res.writeHead(status, { 'Content-Type': 'application/json' }).end('{"errands":[]}');
});
await new Promise<void>(klar => server.listen(0, '127.0.0.1', klar));
after(() => server.close());

const adress = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
Object.assign(process.env, {
  NODE_ENV: 'test', MILJO: 'test', FORBUND: 'provforbundet', EPOST_OMDIRIGERAS_TILL: 'test@provbygden.example',
  RTJ_MANAGEMENT_BASE_URL: adress, NYCKEL_WEBB,
});

const { arendetjanst } = lasIn<typeof import('../src/services/arendetjanst')>('services/arendetjanst');
const { default: ExternalApiService } = lasIn<typeof import('../src/services/external-api.service')>('services/external-api.service');
const { ErrandService } = lasIn<typeof import('../src/services/errand.service')>('services/errand.service');
const { nyckelfel } = lasIn<typeof import('../src/config/nyckel')>('config/nyckel');

test('ärendetjänsten får webbens nyckel, andra tjänster får den inte', async () => {
  await arendetjanst().get('/arenden');
  await new ExternalApiService(adress).get('/person');
  assert.deepEqual(anrop.splice(0), [
    { vag: '/arenden', nyckel: `Bearer ${NYCKEL_WEBB}` },
    { vag: '/person', nyckel: undefined },
  ]);
});

test('tjänsterna i webben anropar med nyckeln', async () => {
  const { api } = new ErrandService() as unknown as { api: InstanceType<typeof ExternalApiService> };
  await api.get('/arenden');
  assert.equal(anrop.splice(0)[0].nyckel, `Bearer ${NYCKEL_WEBB}`);
});

test('en nekad nyckel ser inte ut som att användaren är utloggad', async () => {
  status = 401;
  await assert.rejects(arendetjanst().get('/arenden'), { status: 502 });
  status = 404;
  await assert.rejects(arendetjanst().get('/arenden'), { status: 404 });
});

test('webben startar inte utan nyckel eller med en för kort', () => {
  const env = { NYCKEL_WEBB, RTJ_MANAGEMENT_BASE_URL: 'http://rtj-test-rtj:8080' };
  assert.deepEqual(nyckelfel(env), []);
  for (const fel of [undefined, '', 'kort', 'x'.repeat(31), `med mellanslag ${NYCKEL_WEBB}`]) {
    assert.match(nyckelfel({ ...env, NYCKEL_WEBB: fel })[0], /NYCKEL_WEBB saknas/);
  }
});

test('nyckeln skickas inte okrypterad utanför det interna nätet', () => {
  for (const url of ['https://rtj.example.com', 'http://localhost:8080', 'http://127.0.0.1:8080']) {
    assert.deepEqual(nyckelfel({ NYCKEL_WEBB, RTJ_MANAGEMENT_BASE_URL: url }), []);
  }
  for (const url of [undefined, 'http://rtj.example.com', 'http://10.0.0.5:8080', 'rtj:8080']) {
    assert.match(nyckelfel({ NYCKEL_WEBB, RTJ_MANAGEMENT_BASE_URL: url })[0], /https/);
  }
});
