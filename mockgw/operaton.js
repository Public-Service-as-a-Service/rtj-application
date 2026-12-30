'use strict';
/*
 * Vägen till den riktiga processmotorn (Operaton). Är OPERATON_URL satt körs egen sotning, brandfarlig vara och
 * explosiv vara där. Ärenden som startades innan motorn kopplades in simuleras i processer.js.
 * Är OPERATON_URL tom eller "simulerad" simuleras allt.
 *
 * Ärendetjänstens nyckel (NYCKEL_ARENDETJANST) krävs här precis som i motorn, och följer med dit.
 */
const crypto = require('crypto');
const { kanTasOver } = require('./processer');

const vila = ms => new Promise(r => setTimeout(r, ms));
const motorn = () => (/^https?:/.test(process.env.OPERATON_URL || '') ? process.env.OPERATON_URL.replace(/\/$/, '') : '');
const fel = (status, detail) => [status, { title: 'Processmotorn', status, detail }];

/** Kommer anropet från ärendetjänsten? Utan nyckel hos mockgw släpps ingen in. */
function harNyckel(req) {
  const nyckel = process.env.NYCKEL_ARENDETJANST;
  const [vantad, given] = [`Bearer ${nyckel}`, req.headers.authorization || ''].map(s => crypto.createHash('sha256').update(s).digest());
  return !!nyckel && crypto.timingSafeEqual(vantad, given);
}

/** Körs processen med det här namnet eller den här nyckeln i den riktiga motorn? */
const korsIMotorn = namn => !!motorn() && /egensotning|(brandfarlig|explosiv)[ -]vara/i.test(String(namn || ''));

/** Skickar anropet vidare och svarar med det motorn svarar. Svarar den inte alls blir det 503. */
async function vidare(metod, vag, kropp) {
  let svar;
  try {
    svar = await fetch(motorn() + vag, {
      method: metod,
      headers: { Authorization: `Bearer ${process.env.NYCKEL_ARENDETJANST}`, ...(kropp === undefined ? {} : { 'Content-Type': 'application/json' }) },
      body: kropp === undefined ? undefined : JSON.stringify(kropp),
      signal: AbortSignal.timeout(10000),
    });
  } catch (e) {
    console.error(`[OPERATON] ${metod} ${vag}: ${e.message}`);
    return fel(503, 'Processmotorn svarar inte. Försök igen om en stund.');
  }
  const text = await svar.text();
  try { return [svar.status, text ? JSON.parse(text) : undefined]; } catch { return [svar.status, text]; }
}

/**
 * Skickar ett meddelande till ärendets process i motorn. Returnerar motorns svar, eller null om ärendet
 * saknar process där och ska tas om hand av simuleringen.
 *
 * Väntar processen inte på meddelandet ännu, till exempel för att e-posten om komplettering just skickas,
 * görs nya försök en stund.
 */
async function meddela(kommun, kropp) {
  const forsok = Number(process.env.OPERATON_FORSOK || 15);
  for (let i = 1; ; i++) {
    const svar = await vidare('POST', `/${kommun}/message`, kropp);
    if (svar[0] !== 404) return svar;
    const [status, lista] = await vidare('GET', `/${kommun}/process-instances`);
    if (status !== 200) return [status, lista];
    const pagar = (lista?.processInstances || []).some(p => p.businessKey === kropp.businessKey);
    if (!pagar) return (await kanTasOver(kropp.businessKey)) ? null : svar;
    if (i >= forsok) return svar;
    await vila(Number(process.env.OPERATON_VANTA_MS || 1000));
  }
}

module.exports = { arInkopplad: () => !!motorn(), harNyckel, korsIMotorn, vidare, meddela };
