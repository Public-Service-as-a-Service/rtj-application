import fs from 'fs';
import path from 'path';
import { parse } from 'yaml';
import { kommunForFastighet } from '../utils/kommun';
import { Fakturering, felIVerksamheten, Giltighet, Remissregel, Sotningsfrister } from './verksamhet';

/**
 * Förbundet som installationen tillhör. Uppgifterna står i forbund/<FORBUND>.yml i repots rot, samma fil som
 * ärendetjänsten läser. Fälten beskrivs i docs/FORBUND.md.
 */
export interface Kommun {
  namn: string;
  /** Som i löpande text i beslut: "Länsstyrelsen Västernorrland". */
  lansstyrelseKortnamn: string;
  remiss: Remissregel;
}
export interface Forbund {
  namn: string;
  formelltNamn: string;
  kortnamn: string;
  /** Kommunkoden i anropen mellan tjänsterna. De kräver en, och ett förbund har ingen egen. */
  vardkommun: string;
  avsandare: string;
  polisensEpost: string;
  /** Texten på knappen där handläggarna loggar in. */
  inloggningsknapp: string;
  /** Bildfil i samma mapp. Utan den visas tjänstens vanliga symbol. */
  logotyp?: string;
  /** Riktlinjen som beslut och hjälptexter hänvisar till. Utan den utelämnas hänvisningen. */
  riktlinjeLbe?: string;
  kommuner: Kommun[];
  giltighet: Giltighet;
  sotningsfrister: Sotningsfrister;
  fakturering: Fakturering;
}
type Env = Record<string, string | undefined>;

const PROVFORBUND = 'provforbundet';
const OKAND_LANSSTYRELSE = 'länsstyrelsen i det län där fastigheten ligger';

/** Mappen med förbundens filer. I avbildningen anges den i Dockerfile. */
const katalog = (env: Env) => env.FORBUND_KATALOG || path.join(process.cwd(), '..', '..', 'forbund');
const finnsText = (v: unknown): v is string => typeof v === 'string' && v.trim() !== '';

/** Läser och kontrollerar filen. Kastar ett fel som säger vad som ska rättas. */
export function lasForbund(env: Env = process.env): Forbund {
  const id = (env.FORBUND ?? '').trim();
  if (!id) throw new Error('FORBUND saknas. Ange namnet på förbundets fil i mappen forbund, till exempel medelpad.');
  if (id === PROVFORBUND && (env.MILJO ?? '').trim().toLowerCase() === 'produktion') {
    throw new Error(`FORBUND=${id} är ett påhittat förbund för tester och får inte användas i produktion.`);
  }
  const fil = path.join(katalog(env), `${id}.yml`);
  if (!/^[a-z0-9-]+$/.test(id) || !fs.existsSync(fil)) throw new Error(`FORBUND=${id} har ingen fil i mappen forbund.`);

  const f = (parse(fs.readFileSync(fil, 'utf8')) ?? {}) as Partial<Forbund>;
  const kommuner = Array.isArray(f.kommuner) ? f.kommuner : [];
  const fel: string[] = (['namn', 'formelltNamn', 'kortnamn', 'inloggningsknapp'] as const).filter(falt => !finnsText(f[falt]));
  for (const falt of ['avsandare', 'polisensEpost'] as const) if (!/^[^\s@]+@[^\s@]+$/.test(String(f[falt] ?? ''))) fel.push(falt);
  if (typeof f.vardkommun !== 'string' || !/^\d{4}$/.test(f.vardkommun)) fel.push('vardkommun');
  if (f.riktlinjeLbe !== undefined && !finnsText(f.riktlinjeLbe)) fel.push('riktlinjeLbe');
  if (f.logotyp !== undefined && !(/^[a-z0-9-]+\.(svg|png)$/.test(String(f.logotyp)) && fs.existsSync(path.join(katalog(env), f.logotyp)))) {
    fel.push('logotyp');
  }
  if (kommuner.length === 0) fel.push('kommuner');
  kommuner.forEach((k, i) => {
    if (!finnsText(k?.namn)) fel.push(`kommuner[${i}].namn`);
    if (!finnsText(k?.lansstyrelseKortnamn)) fel.push(`kommuner[${i}].lansstyrelseKortnamn`);
  });
  fel.push(...felIVerksamheten(f));
  if (fel.length > 0) throw new Error(`Förbundets fil ${id}.yml är ofullständig. Saknas eller är fel: ${fel.join(', ')}.`);
  return f as Forbund;
}

/** Fel i valet av förbund. Tjänsten startar inte om listan har något i sig. */
export const forbundsfel = (env: Env = process.env): string[] => {
  try {
    lasForbund(env);
    return [];
  } catch (e) {
    return [(e as Error).message];
  }
};

let valt: Forbund | undefined;
/** Installationens förbund. */
export const forbund = (): Forbund => (valt ??= lasForbund());

export const kommunnamn = (f: Forbund = forbund()): string[] => f.kommuner.map(k => k.namn);

export const logotypfil = (f: Forbund = forbund(), env: Env = process.env): string | undefined => f.logotyp && path.resolve(katalog(env), f.logotyp);

/**
 * Länsstyrelsen som ett beslut överklagas till, efter fastighetens eller anläggningens kommun. Går kommunen inte att
 * utläsa och förbundet ligger i flera län nämns ingen vid namn, så att beslutet aldrig pekar ut fel myndighet.
 */
export function lansstyrelseFor(plats: string | null | undefined, f: Forbund = forbund()): string {
  const namn = kommunForFastighet(plats, kommunnamn(f));
  const alla = [...new Set(f.kommuner.map(k => k.lansstyrelseKortnamn))];
  return f.kommuner.find(k => k.namn === namn)?.lansstyrelseKortnamn ?? (alla.length === 1 ? alla[0] : OKAND_LANSSTYRELSE);
}

/** Polisens adress, och regeln för remisser i anläggningens kommun om den är känd. */
export const remissreglerFor = (kommun: string | undefined, f: Forbund = forbund()) => ({
  polisensEpost: f.polisensEpost,
  kommun: f.kommuner.find(k => k.namn === kommun)?.remiss,
});

/** Mottagaren av en kopia av beviljade tillstånd, om fastighetens eller anläggningens kommun vill ha en. */
export const kopiaAvBeslutTill = (plats: string | null | undefined, f: Forbund = forbund()): string | undefined => {
  const regel = remissreglerFor(kommunForFastighet(plats, kommunnamn(f)) ?? undefined, f).kommun;
  return regel?.kopiaAvBeslut ? regel.mottagare : undefined;
};

/** Hänvisning till ett avsnitt i förbundets riktlinje, som lista: tom när förbundet inte har angett någon. */
export const riktlinjeLbe = (avsnitt: string, f: Forbund = forbund()): string[] => (f.riktlinjeLbe ? [`${f.riktlinjeLbe}${avsnitt}`] : []);

/** Värdkommunens kod. Tom om filen har fel, och då stoppar validateEnv starten med ett begripligt fel. */
export const vardkommun = () => (forbundsfel().length === 0 ? forbund().vardkommun : '');
