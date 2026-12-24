'use strict';
/* E-post i utveckling når bara utvecklarens adress: node test-epost.js */
const assert = require('assert');
const http = require('http');
const { server } = require('./server');

const EGEN = 'utvecklare@example.com';
const lyssna = s => new Promise(r => s.listen(0, '127.0.0.1', () => r(`http://127.0.0.1:${s.address().port}`)));

(async () => {
  const skickade = [];
  const messaging = http.createServer((req, res) => {
    let b = '';
    req.on('data', d => { b += d; });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      if (req.url === '/token') return res.end(JSON.stringify({ access_token: 'riktig-token' }));
      skickade.push({ url: req.url, auth: req.headers.authorization, brev: JSON.parse(b) });
      res.end(JSON.stringify({ messageId: 'fran-messaging' }));
    });
  });
  const riktig = await lyssna(messaging);
  const gw = await lyssna(server);
  const skicka = async (till, typ = 'email') => (await fetch(`${gw}/messaging/7.0/2281/${typ}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ emailAddress: till, mobileNumber: till, subject: 'Hej' }),
  })).json();

  await skicka(EGEN);
  assert.strictEqual(skickade.length, 0, 'utan MESSAGING_URL skickas inget');

  Object.assign(process.env, { MESSAGING_URL: `${riktig}/messaging/7.0`, TOKEN_URL: `${riktig}/token`, CLIENT_KEY: 'k', CLIENT_SECRET: 's' });
  await skicka(EGEN);
  assert.strictEqual(skickade.length, 0, 'utan EPOST_OMDIRIGERAS_TILL skickas inget');

  process.env.EPOST_OMDIRIGERAS_TILL = EGEN;
  await skicka('registrator@example.org');
  await skicka(EGEN, 'sms');
  assert.strictEqual(skickade.length, 0, 'andra mottagare och sms stoppas');

  assert.strictEqual((await skicka(EGEN)).messageId, 'fran-messaging');
  assert.deepStrictEqual(skickade.map(s => [s.url, s.auth, s.brev.emailAddress]), [['/messaging/7.0/2281/email', 'Bearer riktig-token', EGEN]]);

  console.log('mockgw e-post: OK');
  server.close(); messaging.close();
})().catch(e => { console.error(e); process.exit(1); });
