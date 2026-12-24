'use strict';
/*
 * mockgw: gateway med påhittade svar för prototypen. Ersätter WSO2 och de externa tjänster som
 * rtj-management och BFF:n anropar. Inga riktiga personuppgifter finns här. Inget skickas vidare, utom
 * e-post till utvecklarens egen adress om MESSAGING_URL är satt.
 *
 *   /token                              token för alla klienter (client_credentials)
 *   /api/v2/citizen, /citizen/3.0/...   Citizen (personer), samma data i båda formerna
 *   /api/v1/employee, /employee/2.0/... Employee (handläggare)
 *   /legalentity/2.0/...                Företagsengagemang (tom lista)
 *   /templating/2.1/{kommun}/render[/pdf]  Mallar, ger en enkel PDF
 *   /messaging/{kommun}/email           Meddelanden. Loggas. E-post skickas bara till EPOST_OMDIRIGERAS_TILL
 *   /operaton/{kommun}/...              Processmotorn. Egen sotning går till OPERATON_URL om den är satt, resten simuleras
 *   /eneo/...                           AI-granskning av bilagor, simulerad
 *   /lantmateriet/referens/fritext      Fastighetsbeteckning, simulerad
 *
 * Varje anrop som ingen stubb svarar på loggas som [SAKNAS].
 */
const http = require('http');
const crypto = require('crypto');
const { pdf } = require('./pdf');
const processer = require('./processer');
const operaton = require('./operaton');

const PORT = Number(process.env.PORT || 8080);
const VERSION = 'rtj-mockgw 11 (egen sotning, tillstånd, anläggningar, tillsyn, remiss, överklagan, hjälp)';

/* ---------- Data i minnet ---------- */
const uuidOf = s => {
  const h = crypto.createHash('sha1').update(String(s)).digest('hex');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-5${h.slice(13, 16)}-a${h.slice(17, 20)}-${h.slice(20, 32)}`;
};
const citizens = new Map();   // personId -> citizen
const byPnr = new Map();      // personnummer -> personId
const employees = new Map();  // loginName -> employee
const files = new Map();      // eneo fil-id -> filnamn
const processes = new Map();  // processinstans-id -> instans

function addCitizen(c) {
  const pnr = String(c.personalNumber || c.personNumber || '').replace(/\D/g, '');
  if (!pnr) return null;
  const personId = byPnr.get(pnr) || uuidOf('citizen:' + pnr);
  const citizen = {
    personId, givenname: c.givenname || '', lastname: c.lastname || '', gender: c.gender || '',
    civilStatus: '', nrDate: '', classified: '', protectedNR: 'N',
    addresses: (c.addresses || []).map(a => ({ status: 'Current', addressType: 'POPULATION_REGISTRATION_ADDRESS', country: 'SVERIGE', ...a })),
  };
  citizens.set(personId, citizen); byPnr.set(pnr, personId);
  return citizen;
}
function addEmployee(e) {
  const login = String(e.loginName || '').toLowerCase(); if (!login) return null;
  const emp = {
    personid: uuidOf('employee:' + login), givenname: e.givenname || '', lastname: e.lastname || '',
    fullname: `${e.givenname || ''} ${e.lastname || ''}`.trim(), email: e.email || `${login}@example.se`,
    loginName: login, isManager: !!e.manager, company: 'Medelpads räddningstjänstförbund', companyId: 1,
    orgTree: '1|28|Medelpads räddningstjänstförbund', fullOrgTree: '1|28|Medelpads räddningstjänstförbund',
  };
  employees.set(login, emp); return emp;
}


/* ---------- Testpersoner vid start ----------
 * Samma personer som BFF:n seedar, så att inloggningen fungerar även om bara mockgw startas om.
 * Personnumren kommer från miljön (CITIZEN_PERSON_NUMBER, EMPLOYEE_PERSON_NUMBER), i samma ordning som i BFF:n. */
const csv = v => String(v || '').split(',').map(s => s.trim()).filter(Boolean);
// Samma uppgifter som BFF:n seedar (web/backend/src/config/index.ts). Kommunkoden är prototypens kommun för
// båda, eftersom ärendetjänsten jämför den med ärendets kommun när den kontrollerar folkbokföringen.
const PERSONER = [
  { givenname: 'Anna', lastname: 'Sundberg', gender: 'K', addresses: [{ realEstateDescription: 'SUNDSVALL STENSTADEN 1:23', address: 'Storgatan 1', postalCode: '852 30', city: 'SUNDSVALL', municipality: '2281' }] },
  { givenname: 'Karin', lastname: 'Boström', gender: 'K', addresses: [{ realEstateDescription: 'TIMRÅ BÖLE 1:10', address: 'Köpmangatan 5', postalCode: '861 33', city: 'TIMRÅ', municipality: '2281' }] },
];
const HANDLAGGARE = [
  { loginName: 'rtj-admin', givenname: 'Tilda', lastname: 'Chef', email: 'tilda.chef@rtjmedelpad.se', manager: true },
  { loginName: 'rtj-editor', givenname: 'Hampus', lastname: 'Handläggare', email: 'hampus.handlaggare@rtjmedelpad.se' },
  { loginName: 'rtj-viewer', givenname: 'Vera', lastname: 'Läsare', email: 'vera.lasare@rtjmedelpad.se' },
];
csv(process.env.CITIZEN_PERSON_NUMBER).forEach((pnr, i) => PERSONER[i] && addCitizen({ ...PERSONER[i], personalNumber: pnr }));
HANDLAGGARE.forEach(h => addEmployee(h));

/* ---------- Hjälpare ---------- */
const logged = new Set();
const once = line => { if (!logged.has(line)) { logged.add(line); console.log(line); } };
function send(res, status, body, type) {
  if (body === undefined || body === null) { res.writeHead(status); return res.end(); }
  if (Buffer.isBuffer(body)) { res.writeHead(status, { 'Content-Type': type || 'application/octet-stream' }); return res.end(body); }
  if (typeof body === 'string' && type) { res.writeHead(status, { 'Content-Type': type }); return res.end(body); }
  res.writeHead(status, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(body));
}
function readBody(req) {
  return new Promise(resolve => {
    const chunks = []; req.on('data', c => chunks.push(c)); req.on('end', () => resolve(Buffer.concat(chunks)));
  });
}
const json = buf => { try { return JSON.parse(buf.toString('utf8') || '{}'); } catch { return {}; } };

/* ---------- Stubbar ---------- */
const routes = [];
const on = (method, re, fn) => routes.push({ method, re, fn });

on('POST', /^\/token\/?$/, () => [200, { access_token: 'prototyp-' + crypto.randomUUID(), token_type: 'Bearer', expires_in: 3600, scope: 'prototyp' }]);

// Citizen: BFF:ns mockformat och WSO2-formatet som rtj-management använder
const citizenGuid = pnr => { const id = byPnr.get(String(pnr).replace(/\D/g, '')); return id ? [200, JSON.stringify(id), 'application/json'] : [404, { title: 'Not Found', status: 404, detail: 'Personen finns inte' }]; };
const citizenGet = id => citizens.has(id) ? [200, citizens.get(id)] : [404, { title: 'Not Found', status: 404 }];
on('GET', /^\/api\/v2\/citizen\/([^/]+)\/guid$/, m => citizenGuid(m[1]));
on('GET', /^\/api\/v2\/citizen\/([^/]+)$/, m => citizenGet(m[1]));
on('POST', /^\/api\/v2\/citizen\/?$/, (m, b) => { const c = addCitizen(json(b)); return c ? [201, c] : [400, { title: 'personalNumber saknas' }]; });
on('GET', /^\/citizen\/[\d.]+\/\d+\/([^/]+)\/guid$/, m => citizenGuid(m[1]));
on('GET', /^\/citizen\/[\d.]+\/\d+\/([^/]+)$/, m => citizenGet(m[1]));

// Employee
const empGet = login => employees.has(login.toLowerCase()) ? [200, employees.get(login.toLowerCase())] : [404, { title: 'Not Found', status: 404 }];
on('GET', /^\/api\/v1\/employee\/portalpersondata\/[^/]+\/([^/]+)$/, m => empGet(m[1]));
on('POST', /^\/api\/v1\/employee\/?$/, (m, b) => { const e = addEmployee(json(b)); return e ? [201, e] : [400, { title: 'loginName saknas' }]; });
on('GET', /^\/employee\/[\d.]+\/\d+\/portalpersondata\/[^/]+\/([^/]+)$/, m => empGet(m[1]));

// Företagsengagemang (påhittade företag). Testpersonerna är firmatecknare, så att de kan söka tillstånd för företaget.
//   Anna Sundberg: Stenstadens Drivmedel AB (brandfarlig vara)
//   Karin Boström: Böle Bergteknik AB (explosiv vara)
const ENGAGEMANG = [
  [{ organizationNumber: '5599990002', name: 'Stenstadens Drivmedel AB', form: 'Aktiebolag', formShort: 'AB', isAuthorizedSignatory: true, isSoleTrader: false, source: 'prototyp' }],
  [{ organizationNumber: '5599990001', name: 'Böle Bergteknik AB', form: 'Aktiebolag', formShort: 'AB', isAuthorizedSignatory: true, isSoleTrader: false, source: 'prototyp' }],
];
on('GET', /^\/legalentity\/[\d.]+\/\d+\/engagements\/person\/([^/]+)$/, m => {
  const i = csv(process.env.CITIZEN_PERSON_NUMBER).indexOf(String(m[1]).replace(/\D/g, ''));
  return [200, ENGAGEMANG[i] || []];
});

// Templating: en enkel PDF med mallens namn och parametrar
on('POST', /^\/templating\/[\d.]+\/\d+\/render(\/pdf)?$/, (m, b) => {
  const body = json(b);
  const params = body.parameters || {};
  const rows = [`Räddningstjänsten (under utveckling): ${params.rubrik || body.identifier || 'mall'}`, 'Illustration, inte kommunens mall.', ''];
  // Varje parameter blir rubrik och rader. Långa rader bryts, och text med radbrytningar delas upp.
  const bryt = (s, n = 95) => { const ut = []; let rad = ''; for (const ord of String(s).split(' ')) { if ((rad + ' ' + ord).trim().length > n) { ut.push(rad); rad = ord; } else rad = (rad + ' ' + ord).trim(); } if (rad) ut.push(rad); return ut; };
  for (const [k, v] of Object.entries(body.parameters || {})) {
    if (v === null || v === undefined || v === '' || typeof v === 'object' || k === 'rubrik') continue;
    const delar = String(v).split('\n').flatMap(d => bryt(d));
    if (delar.length === 1 && `${k}: ${delar[0]}`.length <= 95) rows.push(`${k}: ${delar[0]}`);
    else { rows.push(`${k}:`); delar.forEach(d => rows.push(`   ${d}`)); }
  }
  const out = m[1] ? pdf(rows).toString('base64') : Buffer.from(rows.join('\n')).toString('base64');
  return [200, { output: out }];
});

// Messaging: skickas inte. Undantag: är MESSAGING_URL satt går e-post till EPOST_OMDIRIGERAS_TILL vidare till
// riktiga Messaging. Andra mottagare stoppas alltid här, även om tjänsterna skulle missa att omdirigera.
async function skickaVidare(vag, brev) {
  const { MESSAGING_URL, TOKEN_URL, CLIENT_KEY, CLIENT_SECRET, EPOST_OMDIRIGERAS_TILL } = process.env;
  const egen = (EPOST_OMDIRIGERAS_TILL || '').trim().toLowerCase();
  if (!MESSAGING_URL || !egen || String(brev.emailAddress || '').trim().toLowerCase() !== egen) return null;
  const token = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { Authorization: 'Basic ' + Buffer.from(`${CLIENT_KEY}:${CLIENT_SECRET}`).toString('base64'), 'Content-Type': 'application/x-www-form-urlencoded' },
    body: 'grant_type=client_credentials',
  });
  if (!token.ok) throw new Error(`token för Messaging: ${token.status}`);
  const svar = await fetch(MESSAGING_URL.replace(/\/$/, '') + vag, {
    method: 'POST',
    headers: { Authorization: `Bearer ${(await token.json()).access_token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(brev),
  });
  if (!svar.ok) throw new Error(`Messaging: ${svar.status}`);
  return svar.json();
}
on('POST', /^\/messaging\/(?:[\d.]+\/)?(\d+)\/(email|sms|webmessage|messages)$/, async (m, b) => {
  const body = json(b);
  const skickat = m[2] === 'email' ? await skickaVidare(`/${m[1]}/email`, body) : null;
  if (skickat) {
    console.log(`[SKICKAT] e-post till utvecklingsadressen: "${(body.subject || '').slice(0, 60)}"`);
    return [201, skickat];
  }
  console.log(`[STUBB] messaging ${m[2]} till ${body.emailAddress || body.mobileNumber || '(okänd)'}: "${(body.subject || '').slice(0, 60)}" skickas INTE på riktigt`);
  return [201, { messageId: crypto.randomUUID(), deliveries: [{ deliveryId: crypto.randomUUID(), messageType: m[2].toUpperCase(), status: 'SENT' }] }];
});

// Operaton: egen sotning går vidare till den riktiga motorn om OPERATON_URL är satt, resten simuleras i processer.js
const definitioner = new Map(); // nyckel -> namn
on('GET', /^\/operaton\/(\d+)\/process-definitions$/, (m, b, q) => {
  const name = q.get('name') || 'process';
  if (operaton.korsIMotorn(name)) return operaton.vidare('GET', `/${m[1]}/process-definitions?name=${encodeURIComponent(name)}`);
  const key = name.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-');
  definitioner.set(key, name);
  return [200, { processDefinitions: [{ id: `${key}:1:prototyp`, key, name, version: 1, deploymentId: 'prototyp' }] }];
});
on('POST', /^\/operaton\/(\d+)\/process-instances$/, (m, b) => {
  const body = json(b); const id = crypto.randomUUID();
  // Nyckeln för egen sotning kommer från motorn ("egensotning-process"), de simulerade har skapats ovan.
  if (!definitioner.has(body.processDefinitionKey) && operaton.korsIMotorn(body.processDefinitionKey)) return operaton.vidare('POST', `/${m[1]}/process-instances`, body);
  const inst = { id, processDefinitionId: `${body.processDefinitionKey}:1:prototyp`, businessKey: body.businessKey || null, suspended: false, ended: false };
  processes.set(id, inst);
  const namn = definitioner.get(body.processDefinitionKey) || body.processDefinitionKey;
  if (!processer.starta(namn, body.businessKey, body.variables || {})) {
    console.log(`[SIMULERAD] processmotor: ${namn} startad för ${body.businessKey}, inga steg i prototypen`);
  }
  return [200, inst];
});
on('GET', /^\/operaton\/\d+\/process-instances$/, () => [200, { processInstances: [...processes.values()] }]);
on('GET', /^\/operaton\/\d+\/process-instances\/([^/]+)$/, m => processes.has(m[1]) ? [200, processes.get(m[1])] : [404, { title: 'Not Found', status: 404 }]);
on('POST', /^\/operaton\/\d+\/process-instances\/[^/]+\/variables$/, () => [204]);
on('POST', /^\/operaton\/(\d+)\/message$/, async (m, b) => {
  const body = json(b);
  if (operaton.arInkopplad() && !processer.simulerasAlltid(body.businessKey)) {
    const svar = await operaton.meddela(m[1], body);
    if (svar) return svar;
  }
  processer.meddelande(body.messageName, body.businessKey, body.processVariables || body.variables || {});
  return [204];
});

// Eneo (simulerad): bilagor med "anmärkning" eller "fel" i filnamnet underkänns.
// Filnamn med å, ä, ö eller tankstreck skickas kodade, därför läses alla tre formerna:
//   filename*=UTF-8''BSK%20%E2%80%93...   (RFC 5987)
//   filename="=?UTF-8?Q?...?="           (MIME, Q- eller B-kodning)
//   filename="BSK – med anmärkning.pdf"  (rå UTF-8)
function filnamnUrMultipart(buf) {
  const s = buf.toString('latin1');
  const utf8 = x => Buffer.from(x, 'latin1').toString('utf8');
  const stjarna = s.match(/filename\*\s*=\s*([^']*)'[^']*'([^;\r\n]+)/i);
  if (stjarna) { try { return decodeURIComponent(stjarna[2].trim().replace(/^"|"$/g, '')); } catch { /* prova nästa form */ } }
  const vanlig = s.match(/filename\s*=\s*"([^"]*)"/i) || s.match(/filename\s*=\s*([^;\r\n]+)/i);
  if (!vanlig) return 'bilaga.pdf';
  const v = vanlig[1].trim();
  const ord = v.match(/^=\?([^?]+)\?([QqBb])\?([^?]*)\?=$/);
  if (ord) {
    if (ord[2].toUpperCase() === 'B') return Buffer.from(ord[3], 'base64').toString('utf8');
    return Buffer.from(ord[3].replace(/_/g, ' ').replace(/=([0-9A-Fa-f]{2})/g, (x, h) => String.fromCharCode(parseInt(h, 16))), 'latin1').toString('utf8');
  }
  return utf8(v);
}
// Reparerar namn som redan förvrängts (UTF-8 läst som Latin-1, till exempel "anmÃ¤rkning"), så att båda formerna prövas.
const reparera = s => (/[\u00c2\u00c3\u00e2][\u0080-\u00bf]/.test(s) && [...s].every(c => c.charCodeAt(0) <= 0xff) ? Buffer.from(s, 'latin1').toString('utf8') : s);
const ARENDEORD = s => `${s} ${reparera(s)}`.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
on('POST', /^\/eneo\/files\/?$/, (m, b) => {
  const id = crypto.randomUUID();
  const name = filnamnUrMultipart(b);
  files.set(id, name);
  console.log(`[SIMULERAD] granskning: tog emot "${name}"`);
  return [200, { id, name, mimetype: 'application/pdf' }];
});
on('DELETE', /^\/eneo\/files\/([^/]+)\/?$/, m => { files.delete(m[1]); return [204]; });
on('POST', /^\/eneo\/assistants\/[^/]+\/sessions\/?$/, (m, b) => {
  const body = json(b);
  // Ärendetjänsten skickar filerna som en lista med id (["uuid"]). Objekt ({ id }) stöds också.
  const names = (body.files || []).map(f => files.get(typeof f === 'string' ? f : f?.id) || '').join(' ');
  const fel = /anmarkning|fel/.test(ARENDEORD(names));
  console.log(`[SIMULERAD] granskning av "${names}": ${fel ? 'underkänd' : 'godkänd'}`);
  const verdict = fel
    ? { valid: false, documentTypeOk: true, identityMatch: !/fel(namn|_namn)/i.test(names), reason: 'Simulerad granskning: dokumentet har en anmärkning eller felaktiga uppgifter.' }
    : { valid: true, documentTypeOk: true, identityMatch: true, reason: 'Simulerad granskning: dokumentet är rätt typ och uppgifterna stämmer.' };
  return [200, { session_id: crypto.randomUUID(), answer: JSON.stringify(verdict) }];
});

// Lantmäteriet (simulerad)
on('GET', /^\/lantmateriet\/referens\/fritext$/, (m, b, q) => {
  const bet = (q.get('beteckning') || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (!bet) return [200, []];
  return [200, [{ beteckningsid: uuidOf('fast:' + bet), registerenhet: uuidOf('enhet:' + bet), beteckning: bet }]];
});

// Lagfarna ägare per fastighet (simulerad). Hotell Norra Kajen har bytt ägare hos Lantmäteriet men inte i registret,
// så att jämförelsen visar en avvikelse i demon.
const LAGFARNA = {
  'SUNDSVALL MÅSEN 7': [{ namn: 'Norrlandsfastigheter AB', idnr: '556773-0021' }],
  'SUNDSVALL STENSTADEN 1:20': [{ namn: 'Sundsvalls Hamnfastigheter AB', idnr: '556100-7788' }],
  'ÅNGE ÅNGE 4:67': [{ namn: 'Ånge kommun', idnr: '212000-2411' }],
  'SUNDSVALL GRANEN 4': [{ namn: 'Brf Granen 4', idnr: '769612-3301' }],
  'TIMRÅ BYN 1:204': [{ namn: 'Timrå Kommunfastigheter AB', idnr: '556901-4417' }],
  'TIMRÅ BÖLE 1:10': [{ namn: 'Karin Boström', idnr: '190101012383' }],
  'SUNDSVALL STENSTADEN 1:23': [{ namn: 'Anna Sundberg', idnr: '191212121212' }],
};
on('GET', /^\/lantmateriet\/agare$/, (m, b, q) => [200, LAGFARNA[(q.get('beteckning') || '').trim().toUpperCase()] || []]);

// Bolagsdata (simulerad): de påhittade företagen i demon.
const BOLAG = {
  '5599990001': { name: 'Böle Bergteknik AB', address: 'Bergvägen 12, 861 33 Timrå', form: 'Aktiebolag', sniText: 'Sprängningsarbeten' },
  '5599990002': { name: 'Stenstadens Drivmedel AB', address: 'Esplanaden 20, 852 31 Sundsvall', form: 'Aktiebolag', sniText: 'Detaljhandel med drivmedel' },
  '5592871043': { name: 'Kustbryggan Restaurang & Bar AB', address: 'Strandvägen 8, 852 29 Sundsvall', form: 'Aktiebolag', sniText: 'Restaurangverksamhet' },
  '5591886612': { name: 'Hotell Norra Kajen AB', address: 'Norra kajen 14, 852 30 Sundsvall', form: 'Aktiebolag', sniText: 'Hotellverksamhet med restaurangrörelse' },
  '5593184471': { name: 'Bergsåker Energi AB', address: 'Bergsåkersvägen 112, 856 33 Sundsvall', form: 'Aktiebolag', sniText: 'Detaljhandel med drivmedel' },
  '5592748810': { name: 'Nordbergs Bergteknik AB', address: 'Industrigatan 7, 861 36 Timrå', form: 'Aktiebolag', sniText: 'Sprängningsarbeten' },
  '5567129054': { name: 'Mellanbygg Infra AB', address: 'Box 120, 851 03 Sundsvall', form: 'Aktiebolag', sniText: 'Anläggningsarbeten' },
  '7696123301': { name: 'Brf Granen 4', address: 'Granvägen 4, 853 50 Sundsvall', form: 'Bostadsrättsförening', sniText: 'Förvaltning av bostadsfastigheter' },
  '5565402210': { name: 'Hamnkrogen i Sundsvall AB', address: 'Strandvägen 8, 852 29 Sundsvall', form: 'Aktiebolag (avregistrerat)', sniText: 'Restaurangverksamhet' },
  '5561007788': { name: 'Sundsvalls Hamnfastigheter AB', address: 'Box 40, 851 02 Sundsvall', form: 'Aktiebolag', sniText: 'Uthyrning av lokaler' },
  '8688004412': { name: 'Ånge Folkets Hus förening', address: 'Järnvägsgatan 4, 841 31 Ånge', form: 'Ekonomisk förening', sniText: 'Uthyrning av samlingslokaler' },
  '2120002411': { name: 'Ånge kommun', address: 'Torggatan 10, 841 81 Ånge', form: 'Kommun', sniText: 'Offentlig förvaltning' },
  '5569901145': { name: 'Kajstaden Fastigheter AB', address: 'Norra kajen 2, 852 30 Sundsvall', form: 'Aktiebolag', sniText: 'Uthyrning av lokaler' },
  '5567730021': { name: 'Norrlandsfastigheter AB', address: 'Box 300, 851 05 Sundsvall', form: 'Aktiebolag', sniText: 'Uthyrning av lokaler' },
  '5595012236': { name: 'Ånge Lek & Fritid AB', address: 'Storgatan 21, 841 31 Ånge', form: 'Aktiebolag', sniText: 'Detaljhandel med leksaker och fyrverkerier' },
  '5569014417': { name: 'Timrå Kommunfastigheter AB', address: 'Box 50, 861 21 Timrå', form: 'Aktiebolag', sniText: 'Förvaltning av kommunala fastigheter' },
  '5568893307': { name: 'Timrå Plåt & Svets AB', address: 'Fagerviksvägen 9, 861 36 Timrå', form: 'Aktiebolag', sniText: 'Bearbetning av metall' },
};
on('GET', /^\/legalentity\/[\d.]+\/\d+\/(\d{10,12})$/, m => (BOLAG[m[1]] ? [200, { organizationNumber: m[1], ...BOLAG[m[1]] }] : [404, { title: 'Not Found', status: 404 }]));

// Insatsrapport från Daedalos (simulerad): underlag för bedömning efter räddningsinsats (punkt 19).
on('GET', /^\/daedalos\/insatsrapport\/([^/]+)$/, m => {
  const nr = decodeURIComponent(m[1]);
  return [200, {
    nummer: nr,
    datum: '2026-11-14',
    handelse: 'Brand i byggnad, mindre omfattning',
    plats: 'Köksdelen, bottenvåning',
    forlopp: 'Brand i fritös spred sig till ventilationskanalen. Personalen påbörjade släckning med brandfilt. Räddningstjänsten släckte branden i kanalen.',
    iakttagelser: 'Branddörr mellan kök och matsal stod uppställd med kil. Utrymningsskylt saknade belysning. Ventilationskanalen var inte rengjord enligt rutin.',
    insatsledare: 'Styrkeledare Johansson',
  }];
});

// Svar på remiss till Alkohol och tobak (simulerad): yttrandet läggs i remittentens ärende (punkt 44).
on('POST', /^\/aot\/remisser\/([^/]+)\/svar$/, (m, b) => {
  let body = {};
  try { body = JSON.parse(b.toString() || '{}'); } catch { /* tomt */ }
  console.log(`[SIMULERAD] yttrande till Alkohol och tobak, ärende ${decodeURIComponent(m[1])}: ${body.utfall ?? ''}`);
  return [204];
});

// Hjälp i arbetet (Eneo, simulerad): svar utifrån en liten kunskapsbas med riktlinjer, alltid med källa.
// Hittar den inget säkert svar säger den det i stället för att gissa (punkt 34).
const KUNSKAP = [
  { ord: ['frist', 'handläggningstid', 'fullständig', 'tre månader', 'förläng'], svar: 'Beslut om tillstånd ska fattas inom tre månader från att ansökan är fullständig. Om utredningen kräver det får tiden förlängas en gång med tre månader. Den sökande ska få veta skälen innan den ursprungliga fristen går ut.', kalla: '17 § FBE, MRF:s riktlinje LBE avsnitt 3.7.1' },
  { ord: ['komplettering', 'komplettera', 'föreläggande om komplettering'], svar: 'Ring först sökanden och skriv tjänsteanteckning. Kan handlingarna inte komma in inom några dagar fattas ett föreläggande om komplettering med sista datum per handling. Kommer de inte in avslås ansökan på befintligt underlag, förenat med förbud.', kalla: 'MRF:s riktlinje LBE avsnitt 3.6' },
  { ord: ['tillståndstid', 'giltighet', 'fasta datum', 'tre år', 'fem år'], svar: 'Explosiv vara: högst tre år. Brandfarlig vara: normalt fem år. Tiden förläggs till nästa fasta datum: 1 mars, 1 juni, 1 september eller 1 december.', kalla: '19 och 19 b §§ LBE, MRF:s riktlinje LBE avsnitt 3.9.1' },
  { ord: ['remiss', 'samråd', 'miljökontor'], svar: 'Samråd med Polismyndigheten och berörda myndigheter innan tillstånd meddelas. Remissinstanser har normalt tre veckor. Timrå och Ånge får alla ärenden, Sundsvall enligt miljökontorets urval; Ånge svarar inom fem dagar om de vill yttra sig.', kalla: '14 och 14 a §§ FBE, MRF:s riktlinje LBE avsnitt 3.4–3.5 och bilaga A' },
  { ord: ['kommunicer', 'yttra', 'två veckor', 'arbetsdagar'], svar: 'Innan beslut i tillsyn ska verksamheten få yttra sig över bristerna. Räddningstjänstens riktlinje är två veckor för LSO och tio arbetsdagar för LBE.', kalla: 'Förvaltningslagen 25 §, verksamhetens riktlinje för tillsyn' },
  { ord: ['föreläggande', 'förbud', 'vite'], svar: 'Föreläggande och förbud beslutas när brister inte åtgärdats inom kommuniceringsfristen. De kvalitetsgranskas av en annan handläggare. Passeras åtgärdstiden kan ett föreläggande med vite föreslås till direktionen.', kalla: 'LSO 5 kap. 2 §, LBE 25 §, lag om viten' },
  { ord: ['lämplig', 'pbi', 'betydande inflytande', 'föreståndare', 'deltagare'], svar: 'För explosiv vara begärs yttrande från Polismyndigheten om föreståndare, deltagare och PBI. Föreståndare och deltagare godkänns genom beslut som blir bilaga till tillståndet; PBI prövas som en del av tillståndsfrågan. Den som inte godkänns får ett eget avslagsbeslut som kan överklagas. Vid mindre verksamheter kan det påverka om tillstånd ges. För brandfarlig vara görs bara en bedömning av föreståndaren.', kalla: '19 och 19 a §§ LBE, 14 § FBE, MRF:s riktlinje LBE avsnitt 3.4.1 och 3.9.3' },
  { ord: ['överklag', 'tre veckor', 'rättid'], svar: 'Ett överklagande ska ha kommit in inom tre veckor från att den klagande fick del av beslutet. Kom det in för sent avvisas det. Annars omprövas beslutet, och ändras det inte överlämnas överklagandet till Länsstyrelsen Västernorrland utan dröjsmål, med en kvalitetsgranskad skrivelse.', kalla: 'LBE 34 §, förvaltningslagen 38, 44–46 §§, MRF:s riktlinje LBE avsnitt 3.11.3' },
  { ord: ['sekretess', 'osl', 'hemlig'], svar: 'Uppgifter om säkerhets- och bevakningsåtgärder och om enskildas personliga förhållanden kan omfattas av sekretess. Markera ärendet med rätt nivå och skäl. Markerade ärenden syns bara för den som handlägger dem och för chefen.', kalla: 'OSL 18 kap. 8 §, 21 kap.' },
  { ord: ['sotning', 'egen sotning', 'medgivande'], svar: 'Medgivande till egen sotning kräver att sökanden kan utföra sotningen på ett betryggande sätt, med godkänd brandskyddskontroll och utbildningsintyg. Medgivandet gäller sex år och kan återkallas.', kalla: 'LSO 3 kap. 4 §, MSBFS 2014:6' },
  { ord: ['avsyning', 'natev'], svar: 'Vid ny anläggning villkoras tillståndet med avsyning innan hanteringen påbörjas. Brister vid avsyningen ger föreläggande, och vid allvarliga brister återkallas tillståndet. Tillstånd för explosiv vara och godkända personer registreras i NATEV.', kalla: '16 § FBE, 20 § LBE, MRF:s riktlinje LBE avsnitt 3.8.3 och 3.10' },
];
on('POST', /^\/eneo\/hjalp$/, (m, b) => {
  let body = {};
  try { body = JSON.parse(b.toString() || '{}'); } catch { /* tomt */ }
  const fraga = String(body.fraga ?? '').toLowerCase();
  // Längre och mer specifika ord väger tyngre; ett andra svar tas bara med om det är nästan lika relevant.
  const alla = KUNSKAP.map(k => ({ k, p: k.ord.filter(o => fraga.includes(o)).reduce((s, o) => s + o.length, 0) })).filter(x => x.p > 0).sort((a, b) => b.p - a.p);
  const traffar = alla.filter((x, i) => i === 0 || x.p >= alla[0].p * 0.8);
  if (traffar.length === 0) {
    return [200, { svar: 'Jag hittar inget säkert svar i riktlinjerna. Se processbeskrivningen för ärendetypen eller fråga din chef.', kallor: [], simulerad: true }];
  }
  return [200, { svar: traffar.slice(0, 2).map(x => x.k.svar).join(' '), kallor: traffar.slice(0, 2).map(x => x.k.kalla), simulerad: true }];
});

// Överlämnande av överklagande till länsstyrelsen (simulerat): ger ett målnummer.
let malLopnr = 1200;
on('POST', /^\/domstol\/overlamning$/, (m, b) => {
  let body = {};
  try { body = JSON.parse(b.toString() || '{}'); } catch { /* tomt */ }
  malLopnr += 1;
  // Överklaganden av beslut enligt LBE och LSO prövas av länsstyrelsen (34 § LBE, MRF:s riktlinje LBE 3.11.3).
  const svar = { malnummer: `526-${malLopnr}-${new Date().getFullYear()}`, domstol: 'Länsstyrelsen Västernorrland' };
  console.log(`[SIMULERAD] överklagande överlämnat till ${svar.domstol}, dnr ${svar.malnummer} (${body.arende ?? ''})`);
  return [200, svar];
});

on('GET', /^\/(health|__gw)\/?$/, () => [200, { status: 'UP', version: VERSION, personer: citizens.size, handlaggare: employees.size }]);

/* ---------- Server ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://mockgw');
  const body = await readBody(req);
  for (const r of routes) {
    if (r.method !== req.method) continue;
    const m = url.pathname.match(r.re); if (!m) continue;
    try {
      const [status, out, type] = await r.fn(m, body, url.searchParams, req);
      once(`[STUBB ${status}] ${req.method} ${url.pathname.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/g, '{id}').replace(/\d{10,12}/g, '{nr}')}`);
      return send(res, status, out, type);
    } catch (e) { console.error('[FEL]', req.method, url.pathname, e); return send(res, 500, { title: 'mockgw-fel', detail: e.message }); }
  }
  once(`[SAKNAS] ${req.method} ${url.pathname}`);
  send(res, 404, { title: 'Not Found', status: 404, detail: 'Ingen stubb i mockgw: ' + req.method + ' ' + url.pathname });
});

module.exports = { server, addCitizen, addEmployee, citizens, filnamnUrMultipart };
if (require.main === module) server.listen(PORT, () => console.log(`${VERSION} lyssnar på ${PORT}`));
