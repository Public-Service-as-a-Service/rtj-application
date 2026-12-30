'use strict';
/*
 * Simulerad processmotor för prototypen. Kör samma steg som processmodellen i Operaton gör,
 * genom att anropa ärendetjänsten (rtj-management) på samma sätt som processen skulle.
 *
 * Hantera ansökan om egensotning:
 *   1. Granska bilagorna (validate-documents, Eneo)
 *   2. Verifiera ansökan (verify): AUTO_APPROVE, NEEDS_SUPPLEMENT eller NEEDS_MANUAL_REVIEW
 *   3a. Automatiskt beslut: beslut APPROVED och status DECIDED
 *   3b. Komplettering: status AWAITING_SUPPLEMENTATION, vänta på "komplettering-received", börja om på 1
 *   3c. Manuell granskning: status UNDER_MANUAL_REVIEW, vänta på "manual-review-completed"
 *       (manuelltGodkand = true/false), sedan beslut och status DECIDED eller REJECTED
 *
 * Anropar med processmotorns nyckel (NYCKEL_PROCESSMOTOR), eftersom det är den som simuleras.
 *
 * Är OPERATON_URL satt körs nya ärenden i den riktiga motorn i stället (se operaton.js).
 *
 * Tillståndet ligger i minnet. Startas gatewayen om, räcker ärendets id för att ta emot
 * handläggarens beslut, eftersom det som behövs läses från ärendetjänsten.
 */
const RTJ = (process.env.RTJ_URL || 'http://rtjp-rtj:8080').replace(/\/$/, '');
const KOMMUN = process.env.MUNICIPALITY_ID || '2281';
const NAMNRYMD = process.env.RTJ_NAMESPACE || 'EGENSOTNING';
const VANTA_MS = Number(process.env.PROCESS_DELAY_MS || 2500);

const instanser = new Map(); // ärende-id -> { definition, kommun, namnrymd, lage, beskrivning }
const vila = ms => new Promise(r => setTimeout(r, ms));
// Handläggare med skrivbehörighet som får notis om nya ärenden att granska (prototypens testanvändare).
const HANDLAGGARE = (process.env.NOTIS_HANDLAGGARE || 'rtj-admin,rtj-editor').split(',').map(s => s.trim()).filter(Boolean);
const logg = (id, text) => console.log(`[SIMULERAD] process ${String(id).slice(0, 8)}: ${text}`);

async function rtj(metod, sokvag, kropp) {
  const r = await fetch(RTJ + sokvag, {
    method: metod,
    headers: { Authorization: `Bearer ${process.env.NYCKEL_PROCESSMOTOR}`, ...(kropp === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: kropp === undefined ? undefined : JSON.stringify(kropp),
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`${metod} ${sokvag} gav ${r.status}: ${text.slice(0, 300)}`);
  try { return text ? JSON.parse(text) : null; } catch { return text; }
}
const bas = i => `/${i.kommun}/${i.namnrymd}/errands/${i.id}`;
const satStatus = (i, status) => rtj('PATCH', bas(i), { status });
const besluta = (i, value, description, createdBy) =>
  rtj('POST', `${bas(i)}/decisions`, { decisionType: 'BESLUT', value, description: description || '', createdBy });

function instans(id, vars = {}) {
  if (!instanser.has(id)) {
    instanser.set(id, {
      id, definition: vars.definition || 'egensotning',
      kommun: vars.municipalityId || KOMMUN, namnrymd: vars.namespace || NAMNRYMD, lage: 'start', beskrivning: '',
    });
  }
  return instanser.get(id);
}

async function egensotningGranska(i) {
  i.lage = 'granskar';
  await vila(VANTA_MS); // ansökans uppgifter och bilagor sparas strax efter att processen startat
  let dokOk = true; let dokSkal = '';
  try {
    const dok = await rtj('POST', `${bas(i)}/egensotning-details/validate-documents`);
    dokOk = dok?.valid !== false; dokSkal = dok?.reason || '';
    logg(i.id, `bilagorna granskade: ${dokOk ? 'godkända' : 'underkända'}`);
  } catch (e) { dokOk = false; dokSkal = 'Bilagorna kunde inte granskas.'; logg(i.id, `granskningen misslyckades: ${e.message}`); }

  const ver = await rtj('POST', `${bas(i)}/egensotning-details/verify`);
  i.beskrivning = ver?.decisionDescription || '';
  logg(i.id, `verifiering: ${ver?.outcome}${dokOk ? '' : ' (bilagorna underkända)'}`);

  if (ver?.outcome === 'NEEDS_SUPPLEMENT') {
    await satStatus(i, 'AWAITING_SUPPLEMENTATION');
    i.lage = 'vantar-komplettering';
    return;
  }
  if (ver?.outcome === 'AUTO_APPROVE' && dokOk) {
    await besluta(i, 'APPROVED', i.beskrivning, 'Automatiskt beslut');
    await satStatus(i, 'DECIDED');
    i.lage = 'klar';
    logg(i.id, 'automatiskt godkänd');
    return;
  }
  await satStatus(i, 'UNDER_MANUAL_REVIEW');
  i.lage = 'vantar-handlaggare';
  for (const ownerId of HANDLAGGARE) {
    await rtj('POST', `${bas(i)}/notifications`, {
      ownerId, createdBy: 'processmotor', type: 'CREATE', subType: 'ERRAND',
      description: 'Nytt ärende att granska: ansökan om egen sotning',
    }).catch(e => logg(i.id, `notis kunde inte skapas: ${e.message}`));
  }
  logg(i.id, `till manuell granskning${dokSkal ? ': ' + dokSkal : ''}`);
}

async function egensotningManuellt(i, godkand) {
  // Vänta lite så att BFF:n hinner spara sitt beslutsdokument först (då skapas inget dubbelt).
  await vila(VANTA_MS);
  if (!i.beskrivning && godkand) {
    try { i.beskrivning = (await rtj('POST', `${bas(i)}/egensotning-details/verify`))?.decisionDescription || ''; } catch { /* beskrivningen är frivillig */ }
  }
  await besluta(i, godkand ? 'APPROVED' : 'REJECTED', godkand ? i.beskrivning : 'Ansökan avslås.', 'Handläggare');
  await satStatus(i, godkand ? 'DECIDED' : 'REJECTED');
  i.lage = 'klar';
  logg(i.id, `handläggarens beslut: ${godkand ? 'godkänd' : 'avslagen'}`);
}

/*
 * Hantera ansökan om tillstånd för brandfarlig eller explosiv vara (prototyp):
 *   1. Kontrollera att ansökan är fullständig (verify)
 *   2a. Saknas något: status AWAITING_SUPPLEMENTATION, vänta på "komplettering-received", börja om
 *   2b. Fullständig: ärendet ligger kvar som Inkommen och lämnas till handläggaren
 * Tillstånd beviljas aldrig automatiskt. Resten av handläggningen styrs från handläggarvyn.
 */
const TILLSTAND = {
  'explosiv-vara': { verify: 'explosiv-vara-details/verify' },
  'brandfarlig-vara': { verify: 'brandfarlig-vara-details/verify' },
};
async function tillstandGranska(i) {
  i.lage = 'granskar';
  await vila(VANTA_MS);
  const ver = await rtj('POST', `${bas(i)}/${TILLSTAND[i.definition].verify}`);
  logg(i.id, `fullständighet: ${ver?.outcome}`);
  if (ver?.outcome === 'NEEDS_SUPPLEMENT') {
    await satStatus(i, 'AWAITING_SUPPLEMENTATION');
    i.lage = 'vantar-komplettering';
    return;
  }
  i.lage = 'hos-handlaggare';
  logg(i.id, 'fullständig, lämnas till handläggare');
}

const kor = (id, steg) => steg().catch(e => logg(id, `FEL: ${e.message}`));

/** Anropas när ärendetjänsten startar en process. Returnerar true om processen simuleras. */
function starta(definitionsnamn, businessKey, variabler) {
  const namn = String(definitionsnamn || '').toLowerCase();
  const tillstand = namn.includes('explosiv vara') ? 'explosiv-vara' : namn.includes('brandfarlig vara') ? 'brandfarlig-vara' : null;
  if (tillstand) {
    const it = instans(businessKey, { ...variabler, definition: tillstand });
    it.definition = tillstand;
    logg(businessKey, `startar ${definitionsnamn}`);
    kor(businessKey, () => tillstandGranska(it));
    return true;
  }
  if (!namn.includes('egensotning')) return false;
  const i = instans(businessKey, { ...variabler, definition: 'egensotning' });
  i.lage = 'start';
  logg(businessKey, `startar ${definitionsnamn}`);
  kor(businessKey, () => egensotningGranska(i));
  return true;
}

/** Ärendets process efter en omstart, då bara ärendetjänsten vet vilken typ det är. */
async function aterskapa(id) {
  if (instanser.has(id)) return instanser.get(id);
  const arende = await rtj('GET', bas({ id, kommun: KOMMUN, namnrymd: NAMNRYMD })).catch(() => null);
  const typ = String(arende?.typeSlug || '').toLowerCase().replace('_', '-');
  return instans(id, { definition: TILLSTAND[typ] ? typ : 'egensotning' });
}

/** Anropas när ett meddelande skickas till processen. */
async function meddelande(namn, businessKey, variabler = {}) {
  if (!businessKey) return;
  const i = await aterskapa(businessKey);
  if (namn === 'manual-review-completed') {
    const godkand = variabler.manuelltGodkand === true || variabler.manuelltGodkand === 'true';
    kor(businessKey, () => egensotningManuellt(i, godkand));
  } else if (namn === 'komplettering-received') {
    logg(businessKey, 'komplettering inkommen, granskar igen');
    kor(businessKey, () => (TILLSTAND[i.definition] ? tillstandGranska(i) : egensotningGranska(i)));
  } else {
    logg(businessKey, `meddelandet ${namn} tas emot men har inget steg i prototypen`);
  }
}

/** Kan simuleringen ta över ärendet? Inte om det redan är avgjort, för då skulle det få två beslut, eller om det inte går att läsa. */
async function kanTasOver(id) {
  const arende = await rtj('GET', bas({ id, kommun: KOMMUN, namnrymd: NAMNRYMD })).catch(() => null);
  return !!arende && !['DECIDED', 'REJECTED', 'REVOKED'].includes(arende.status);
}

module.exports = { starta, meddelande, instanser, kanTasOver };
