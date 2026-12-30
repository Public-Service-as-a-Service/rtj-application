'use strict';
/* Test av den simulerade processen för egen sotning mot en låtsad ärendetjänst: node test-process.js */
const assert = require('assert');
const http = require('http');
const anrop = []; let utfall = {};
const rtj = http.createServer((req, res) => {
  assert.strictEqual(req.headers.authorization, 'Bearer processmotor');
  let b = ''; req.on('data', c => b += c); req.on('end', () => {
    const id = req.url.split('/')[4];
    if (req.method === 'GET') return res.end(JSON.stringify({ id, typeSlug: id.startsWith('sprang') ? 'EXPLOSIV_VARA' : 'EGENSOTNING' }));
    utfall[id] = utfall[id] || { dok: true, ver: 'AUTO_APPROVE' };
    anrop.push(`${req.method} ${req.url.replace(id, '{id}')}${b ? ' ' + b : ''}`);
    res.setHeader('Content-Type', 'application/json');
    if (req.url.endsWith('/validate-documents')) return res.end(JSON.stringify({ valid: utfall[id].dok }));
    if (req.url.endsWith('/verify')) return res.end(JSON.stringify({ outcome: utfall[id].ver, decisionDescription: 'Beviljas för objekt 1.' }));
    if (req.url.endsWith('/decisions')) { res.statusCode = 201; return res.end('"beslut-1"'); }
    res.statusCode = 204; res.end();
  });
});
rtj.listen(0, async () => {
  process.env.RTJ_URL = `http://127.0.0.1:${rtj.address().port}`;
  process.env.PROCESS_DELAY_MS = '50';
  process.env.NYCKEL_PROCESSMOTOR = 'processmotor';
  const p = require('./processer');
  const vanta = () => new Promise(r => setTimeout(r, 400));
  const var_ = { municipalityId: '2281', namespace: 'EGENSOTNING' };

  utfall.a1 = { dok: true, ver: 'AUTO_APPROVE' };
  assert.ok(p.starta('Hantera ansökan om egensotning', 'a1', var_)); await vanta();
  assert.deepStrictEqual(anrop.splice(0), [
    'POST /2281/EGENSOTNING/errands/{id}/egensotning-details/validate-documents',
    'POST /2281/EGENSOTNING/errands/{id}/egensotning-details/verify',
    'POST /2281/EGENSOTNING/errands/{id}/decisions {"decisionType":"BESLUT","value":"APPROVED","description":"Beviljas för objekt 1.","createdBy":"Automatiskt beslut"}',
    'PATCH /2281/EGENSOTNING/errands/{id} {"status":"DECIDED"}',
  ], 'automatiskt beslut');

  utfall.m1 = { dok: false, ver: 'AUTO_APPROVE' };
  p.starta('Hantera ansökan om egensotning', 'm1', var_); await vanta();
  const m1 = anrop.splice(0);
  assert.ok(m1.includes('PATCH /2281/EGENSOTNING/errands/{id} {"status":"UNDER_MANUAL_REVIEW"}'), 'underkänd bilaga ger manuell granskning');
  assert.strictEqual(m1.filter(a => a.startsWith('POST /2281/EGENSOTNING/errands/{id}/notifications')).length, 2, 'notis till två handläggare');
  p.meddelande('manual-review-completed', 'm1', { manuelltGodkand: true }); await vanta();
  assert.deepStrictEqual(anrop.splice(0), [
    'POST /2281/EGENSOTNING/errands/{id}/decisions {"decisionType":"BESLUT","value":"APPROVED","description":"Beviljas för objekt 1.","createdBy":"Handläggare"}',
    'PATCH /2281/EGENSOTNING/errands/{id} {"status":"DECIDED"}',
  ], 'handläggaren godkänner');

  utfall.r1 = { dok: true, ver: 'NEEDS_MANUAL_REVIEW' };
  p.starta('Hantera ansökan om egensotning', 'r1', var_); await vanta(); anrop.splice(0);
  p.meddelande('manual-review-completed', 'r1', { manuelltGodkand: false }); await vanta();
  assert.deepStrictEqual(anrop.splice(0).map(a => a.split(' {')[0] + (a.includes('REJECTED') ? ' REJECTED' : '')), [
    'POST /2281/EGENSOTNING/errands/{id}/decisions REJECTED', 'PATCH /2281/EGENSOTNING/errands/{id} REJECTED'], 'handläggaren avslår');

  utfall.k1 = { dok: true, ver: 'NEEDS_SUPPLEMENT' };
  p.starta('Hantera ansökan om egensotning', 'k1', var_); await vanta();
  assert.strictEqual(anrop.splice(0).pop(), 'PATCH /2281/EGENSOTNING/errands/{id} {"status":"AWAITING_SUPPLEMENTATION"}', 'komplettering');
  utfall.k1.ver = 'AUTO_APPROVE';
  p.meddelande('komplettering-received', 'k1'); await vanta();
  assert.strictEqual(anrop.splice(0).pop(), 'PATCH /2281/EGENSOTNING/errands/{id} {"status":"DECIDED"}', 'efter komplettering');

  // Okänt ärende efter omstart av gatewayen: beslutet går ändå igenom
  p.meddelande('manual-review-completed', 'nytt-efter-omstart', { manuelltGodkand: true }); await vanta();
  assert.ok(anrop.splice(0).some(a => a.includes('errands/{id} {"status":"DECIDED"}')), 'efter omstart');

  utfall['sprang-efter-omstart'] = { ver: 'NEEDS_MANUAL_REVIEW' };
  p.meddelande('komplettering-received', 'sprang-efter-omstart'); await vanta();
  assert.deepStrictEqual(anrop.splice(0), ['POST /2281/EGENSOTNING/errands/{id}/explosiv-vara-details/verify'], 'ett tillstånd granskas inte som egen sotning efter en omstart');

  // Tillstånd: fullständig ansökan lämnas till handläggaren, ofullständig går till komplettering
  utfall.x1 = { ver: 'NEEDS_MANUAL_REVIEW' };
  assert.ok(p.starta('Hantera ansökan om tillstånd för explosiv vara', 'x1', var_)); await vanta();
  assert.deepStrictEqual(anrop.splice(0), ['POST /2281/EGENSOTNING/errands/{id}/explosiv-vara-details/verify'], 'explosiv: fullständig, ingen statusändring');
  utfall.b1 = { ver: 'NEEDS_SUPPLEMENT' };
  p.starta('Hantera ansökan om tillstånd för brandfarlig vara', 'b1', var_); await vanta();
  assert.strictEqual(anrop.splice(0).pop(), 'PATCH /2281/EGENSOTNING/errands/{id} {"status":"AWAITING_SUPPLEMENTATION"}', 'brandfarlig: komplettering');
  utfall.b1.ver = 'NEEDS_MANUAL_REVIEW';
  p.meddelande('komplettering-received', 'b1'); await vanta();
  assert.deepStrictEqual(anrop.splice(0), ['POST /2281/EGENSOTNING/errands/{id}/brandfarlig-vara-details/verify'], 'brandfarlig: granskas igen efter komplettering');
  assert.strictEqual(p.starta('Hantera tillsyn', 't1', var_), false, 'okända processer simuleras inte');
  console.log('processerna för egen sotning och tillstånd: 11 kontroller OK');
  rtj.close();
});
