'use strict';
/*
 * Vägen till den riktiga processmotorn (Operaton). Är OPERATON_URL satt körs egen sotning där.
 * Brandfarlig och explosiv vara simuleras fortfarande i processer.js, liksom ärenden om egen sotning som
 * startades innan motorn kopplades in. Är OPERATON_URL tom eller "simulerad" simuleras allt.
 */
const { kanTasOver } = require('./processer');

const vila = ms => new Promise(r => setTimeout(r, ms));
const motorn = () => (/^https?:/.test(process.env.OPERATON_URL || '') ? process.env.OPERATON_URL.replace(/\/$/, '') : '');
const fel = (status, detail) => [status, { title: 'Processmotorn', status, detail }];

/** Körs processen med det här namnet i den riktiga motorn? */
const korsIMotorn = namn => !!motorn() && String(namn || '').toLowerCase().includes('egensotning');

/** Skickar anropet vidare och svarar med det motorn svarar. Svarar den inte alls blir det 503. */
async function vidare(metod, vag, kropp) {
  let svar;
  try {
    svar = await fetch(motorn() + vag, {
      method: metod,
      headers: kropp === undefined ? {} : { 'Content-Type': 'application/json' },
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

module.exports = { arInkopplad: () => !!motorn(), korsIMotorn, vidare, meddela };
