// Stoppar uppgifter om ett enskilt förbund i koden. De ska stå i förbundets fil i mappen forbund/, se docs/FORBUND.md.
// Kör: node .github/scripts/kontrollera-forbund.mjs
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const KOD = ['rtj-management/src/main', 'operaton/*/src/main', 'web/backend/src', 'web/frontend/src', 'web/frontend/index.html', 'docker-compose.drift.yml'];
const FILTYPER = /\.(ts|tsx|js|jsx|java|yml|yaml|html|bpmn|dmn|json|properties|css|sql|xml)$/;
/** Utvecklingsmiljöns inställningar, demodata och API-beskrivningar som är kopior. */
const UNDANTAG = [/^web\/backend\/src\/data\/anlaggningar-start\.ts$/, /^web\/frontend\/src\/utils\/demoDocs\.ts$/, /\/application-utveckling\.yml$/, /\/resources\/integrations\//];

const alla = (text, regex) => [...text.matchAll(regex)].map(t => t[1].trim().replace(/^(["'])(.*)\1$/, '$2'));
const skyddad = text => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Ord som hör till ett förbund, ur förbundets fil. `id` är filens namn utan .yml. */
export function ordFor(id, fil) {
  const falt = namn => alla(fil, new RegExp(`^${namn}: *(.+)$`, 'gm'));
  const kommuner = alla(fil, /^ {2}- namn: *(.+)$/gm);
  if (kommuner.length === 0) throw new Error(`Hittar inga kommuner i forbund/${id}.yml. Skriv dem med två blanksteg före "- namn:".`);
  const lan = alla(fil, /^ {4}lansstyrelseKortnamn: *(.+)$/gm).map(l => l.replace(/^Länsstyrelsen (i )?/, ''));
  const bokstav = '\\p{L}\\p{N}';
  const helaOrd = ord => `(?<![${bokstav}])(?:${skyddad(ord)}|${skyddad(ord.toUpperCase())})[sS]?(?![${bokstav}])`;
  return [
    ...[...kommuner, ...lan, ...falt('kortnamn'), ...falt('vardkommun')].map(ord => [ord, new RegExp(helaOrd(ord), 'u')]),
    ...kommuner.map(k => k.toLowerCase().replace(/[åä]/g, 'a').replace(/ö/g, 'o').replace(/ /g, '') + '.se').map(d => [d, new RegExp(`(?<![${bokstav}])${skyddad(d)}`, 'iu')]),
    ...[id, ...falt('namn'), ...falt('formelltNamn'), ...falt('avsandare'), ...falt('polisensEpost')].map(ord => [ord, new RegExp(skyddad(ord), 'iu')]),
  ];
}

/** Rader i en fil som nämner något av orden. Kommentarer, exempel i API-beskrivningar och markerad demodata räknas inte. */
export function hitta(innehall, ord) {
  const fynd = [];
  let demo = 0;
  let kommentar = false;
  innehall.split('\n').forEach((rad, i) => {
    if (/demodata: start/.test(rad)) demo = i + 1;
    if (/demodata: slut/.test(rad)) demo = 0;
    const borjar = rad.trim();
    const iKommentar = kommentar || /^(\/\/|\/\*|\{\/\*|#|<!--)/.test(borjar);
    if (/^(\/\*|\{\/\*|<!--)/.test(borjar)) kommentar = true;
    if (kommentar && /(\*\/|-->)/.test(rad)) kommentar = false;
    if (demo || iKommentar) return;
    const text = rad
      .replace(/(?<=\s)(\/\/|#) .*$/, '')
      .replace(/\bexamples? = (\{[^}]*\}|"[^"]*")/g, '')
      .replace(/till exempel medelpad\b/g, '')
      .replace(/^forbund: \S+$/, '');
    const traff = ord.find(([, regex]) => regex.test(text));
    if (traff) fynd.push({ rad: i + 1, ord: traff[0], text: borjar });
  });
  if (demo) fynd.push({ rad: demo, ord: 'demodata: start', text: 'Raden "demodata: slut" saknas' });
  return fynd;
}

function kontrollera(rot) {
  const mapp = path.join(rot, 'forbund');
  const ord = fs.readdirSync(mapp).filter(f => f.endsWith('.yml') && f !== 'provforbundet.yml').flatMap(f => ordFor(path.basename(f, '.yml'), fs.readFileSync(path.join(mapp, f), 'utf8')));
  const filer = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard', '--', ...KOD.map(k => `:(glob)${k}${/\.\w+$/.test(k) ? '' : '/**'}`)], { cwd: rot, encoding: 'utf8' })
    .split('\0')
    .filter(f => FILTYPER.test(f) && !UNDANTAG.some(u => u.test(f)) && fs.existsSync(path.join(rot, f)));
  if (filer.length === 0) throw new Error('Hittar inga filer att kontrollera.');
  return { antal: filer.length, fynd: filer.flatMap(fil => hitta(fs.readFileSync(path.join(rot, fil), 'utf8'), ord).map(f => ({ fil, ...f }))) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { antal, fynd } = kontrollera(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..'));
  for (const f of fynd) {
    console.log(`${f.fil}:${f.rad}: "${f.ord}" i: ${f.text.slice(0, 160)}`);
    if (process.env.GITHUB_ACTIONS) console.log(`::error file=${f.fil},line=${f.rad}::"${f.ord}" hör till ett förbund. Flytta uppgiften till förbundets fil, se docs/FORBUND.md.`);
  }
  console.log(fynd.length ? `\n${fynd.length} rader nämner ett enskilt förbund. Flytta uppgifterna till filen i forbund/, se docs/FORBUND.md.` : `Inga uppgifter om enskilda förbund i ${antal} filer.`);
  process.exitCode = fynd.length ? 1 : 0;
}
