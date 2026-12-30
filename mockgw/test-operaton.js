'use strict';
/* Processerna går till den riktiga motorn, utom ärenden från före inkopplingen: node test-operaton.js */
const assert = require('assert');
const http = require('http');

const lyssna = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));
const lasKropp = req => new Promise(r => { let b = ''; req.on('data', d => { b += d; }); req.on('end', () => r(b ? JSON.parse(b) : undefined)); });
const svara = (res, status, kropp) => { res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(kropp === undefined ? undefined : JSON.stringify(kropp)); };
const vila = ms => new Promise(r => setTimeout(r, ms));
const EGENSOTNING = 'Hantera ansökan om egensotning';
const BRANDFARLIG = 'Hantera ansökan om tillstånd för brandfarlig vara';
const EXPLOSIV = 'Hantera ansökan om tillstånd för explosiv vara';

(async () => {
  // Motorn: 'pagar' väntar på ett meddelande, 'upptagen' börjar vänta först vid tredje försöket, 'fast' gör det aldrig.
  const motor = []; const forsok = {};
  const operaton = http.createServer(async (req, res) => {
    assert.strictEqual(req.headers.authorization, 'Bearer arendetjanst', 'motorn får ärendetjänstens nyckel');
    const kropp = await lasKropp(req); const id = kropp?.businessKey;
    motor.push(`${req.method} ${decodeURIComponent(req.url)}${id ? ` ${id}` : ''}`);
    if (req.url.includes('/process-definitions')) {
      const name = new URL(req.url, 'http://motorn').searchParams.get('name');
      const key = { [EGENSOTNING]: 'egensotning-process', [BRANDFARLIG]: 'brandfarlig-vara-process', [EXPLOSIV]: 'explosiv-vara-process' }[name];
      return svara(res, 200, { processDefinitions: [{ id: `${key}:1:x`, key, name }] });
    }
    if (req.method === 'GET') return svara(res, 200, { processInstances: ['pagar', 'upptagen', 'fast'].map(businessKey => ({ businessKey })) });
    if (req.url.endsWith('/process-instances')) return svara(res, 200, { id: 'instans-i-motorn', businessKey: id });
    forsok[id] = (forsok[id] || 0) + 1;
    if (id === 'pagar' || (id === 'upptagen' && forsok[id] === 3)) return svara(res, 204);
    return svara(res, 404, { title: 'Not Found', status: 404 });
  });
  const arendetjanst = [];
  const rtj = http.createServer(async (req, res) => {
    assert.strictEqual(req.headers.authorization, 'Bearer processmotor', 'ärendetjänsten får processmotorns nyckel');
    const kropp = await lasKropp(req); const id = req.url.split('/')[4];
    if (req.method === 'GET') return id === 'borta' ? svara(res, 404, {}) : svara(res, 200, { id, typeSlug: id === 'brand' ? 'BRANDFARLIG_VARA' : 'EGENSOTNING', status: id === 'avgjort' ? 'DECIDED' : 'UNDER_MANUAL_REVIEW' });
    arendetjanst.push(`${req.method} ${req.url.split('/').slice(4).join('/')} ${kropp?.value || kropp?.status || ''}`.trim());
    if (req.url.endsWith('/verify')) return svara(res, 200, { outcome: 'COMPLETE' });
    svara(res, 204);
  });
  Object.assign(process.env, { RTJ_URL: await lyssna(rtj), PROCESS_DELAY_MS: '10', OPERATON_VANTA_MS: '10', OPERATON_FORSOK: '4', NYCKEL_ARENDETJANST: 'arendetjanst', NYCKEL_PROCESSMOTOR: 'processmotor' });
  const { server } = require('./server');
  const gw = await lyssna(server);
  const anropa = async (metod, vag, kropp) => {
    const r = await fetch(`${gw}/operaton/2281${vag}`, { method: metod, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer arendetjanst' }, body: kropp && JSON.stringify(kropp) });
    const text = await r.text();
    return { status: r.status, kropp: text ? JSON.parse(text) : undefined };
  };
  const starta = async (namn, businessKey) => {
    const { kropp } = await anropa('GET', `/process-definitions?name=${encodeURIComponent(namn)}`);
    return anropa('POST', '/process-instances', { processDefinitionKey: kropp.processDefinitions[0].key, businessKey, variables: { errandId: businessKey } });
  };
  const besluta = async businessKey => (await anropa('POST', '/message', { messageName: 'manual-review-completed', businessKey, processVariables: { manuelltGodkand: true } })).status;

  process.env.OPERATON_URL = `${await lyssna(operaton)}/`;

  for (const namn of [EGENSOTNING, BRANDFARLIG, EXPLOSIV]) {
    assert.strictEqual((await starta(namn, 'ny')).kropp.id, 'instans-i-motorn');
    assert.deepStrictEqual(motor.splice(0), [`GET /2281/process-definitions?name=${namn}`, 'POST /2281/process-instances ny'], `${namn} startas i motorn`);
  }

  for (const Authorization of [undefined, 'Bearer fel', 'Bearer processmotor', 'Bearer undefined']) {
    const r = await fetch(`${gw}/operaton/2281/message`, { method: 'POST', headers: Authorization ? { Authorization } : {}, body: JSON.stringify({ messageName: 'manual-review-completed', businessKey: 'gammalt' }) });
    assert.strictEqual(r.status, 401, `nekas med ${Authorization}`);
  }
  delete process.env.NYCKEL_ARENDETJANST;
  assert.strictEqual((await fetch(`${gw}/operaton/2281/process-instances`, { headers: { Authorization: 'Bearer undefined' } })).status, 401, 'utan inställd nyckel släpps ingen in');
  process.env.NYCKEL_ARENDETJANST = 'arendetjanst';
  assert.deepStrictEqual([motor, arendetjanst], [[], []], 'nekade anrop går inte vidare');

  for (const messageName of ['remiss-skickad', 'komplettering-received', 'beslut-fattat']) {
    assert.strictEqual((await anropa('POST', '/message', { messageName, businessKey: 'pagar', processVariables: {} })).status, 204);
    assert.deepStrictEqual(motor.splice(0), ['POST /2281/message pagar'], `${messageName} går till motorn`);
  }

  // Tillstånd som simulerades före inkopplingen
  assert.strictEqual((await anropa('POST', '/message', { messageName: 'komplettering-received', businessKey: 'brand' })).status, 204);
  await vila(100);
  assert.deepStrictEqual(arendetjanst.splice(0), ['POST brand/brandfarlig-vara-details/verify'], 'tillstånd från före inkopplingen granskas av simuleringen');
  motor.splice(0);

  assert.strictEqual(await besluta('pagar'), 204);
  assert.deepStrictEqual(motor.splice(0), ['POST /2281/message pagar']);
  assert.strictEqual(await besluta('upptagen'), 204, 'nya försök tills processen väntar på meddelandet');
  assert.strictEqual(await besluta('fast'), 404, 'en process som aldrig väntar på meddelandet ger fel');
  assert.strictEqual(forsok.fast, 4);
  assert.strictEqual(await besluta('avgjort'), 404, 'ett avgjort ärende får inte ett beslut till');
  assert.strictEqual(await besluta('borta'), 404);
  await vila(100);
  assert.deepStrictEqual(arendetjanst.splice(0), [], 'simuleringen rör inte ärenden som motorn har');

  assert.strictEqual(await besluta('gammalt'), 204);
  await vila(100);
  assert.deepStrictEqual(arendetjanst.splice(0).slice(-2), ['POST gammalt/decisions APPROVED', 'PATCH gammalt DECIDED'], 'ärenden från före inkopplingen slutförs av simuleringen');

  process.env.OPERATON_URL = 'http://127.0.0.1:1';
  assert.strictEqual((await anropa('GET', `/process-definitions?name=${encodeURIComponent(EGENSOTNING)}`)).status, 503, 'står motorn still blir det fel, inte en tyst simulering');
  assert.strictEqual(await besluta('pagar'), 503);

  for (const avstangd of ['', 'simulerad']) {
    process.env.OPERATON_URL = avstangd;
    for (const namn of [EGENSOTNING, BRANDFARLIG, EXPLOSIV]) assert.strictEqual((await starta(namn, `utan-motor-${avstangd}`)).status, 200, 'utan motor simuleras allt');
  }

  console.log('mockgw mot riktiga Operaton: OK');
  await vila(100);
  for (const s of [server, operaton, rtj]) { s.close(); s.closeAllConnections(); }
})().catch(e => { console.error(e); process.exit(1); });
