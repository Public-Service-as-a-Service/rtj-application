import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { appMode } from '@config';
import { kommunnamn } from '@/config/forbund';
import { kommunForFastighet } from '@utils/kommun';
import { logger } from '@utils/logger';
import { ANLAGGNINGAR_START, TYPER_START } from '@/data/anlaggningar-start';

/**
 * Anläggningsregistret (Nytt i tjänsten).
 *
 * En anläggning är navet för tillsyn och tillstånd. Registret följer specifikationen
 * (avsnitt 6) och exempelexporten i underlaget. I prototypen lagras det i en fil på BFF:ns volym; i den
 * riktiga lösningen blir det en modul i ärendetjänsten (rtj-management) med egna tabeller.
 *
 * Anläggningen ändras inte direkt av handläggaren. Ändringar sker genom ändringsärende (kommande leverans);
 * det som skrivs här är skapande från ansökan, koppling till ärenden, status och tillsynsintervall per typ.
 */
export type Lag = 'LSO' | 'LBE';
export type PartRoll = 'NYTTJANDERATTSHAVARE' | 'FASTIGHETSAGARE' | 'TILLSTANDSHAVARE' | 'ANMALARE' | 'FORESTANDARE' | 'FAKTURAMOTTAGARE';
export const PARTROLLER: Record<PartRoll, { text: string; en: boolean }> = {
  NYTTJANDERATTSHAVARE: { text: 'Nyttjanderättshavare', en: true },
  FASTIGHETSAGARE: { text: 'Fastighetsägare', en: false },
  TILLSTANDSHAVARE: { text: 'Tillståndshavare', en: false },
  ANMALARE: { text: 'Anmälare', en: false },
  FORESTANDARE: { text: 'Föreståndare', en: false },
  FAKTURAMOTTAGARE: { text: 'Fakturamottagare', en: true },
};
/** Bilagan till MSBFS 2021:8, punkt 1–14. */
export const BILAGAN: Record<number, string> = {
  1: 'Vård eller omsorg för personer med hjälpbehov vid utrymning',
  2: 'Inlåsta personer (fängelse, häkte, förvar, viss psykiatri)',
  3: 'Skolväsendet, även helg- och nattomsorg',
  4: 'Hotell eller pensionat med minst 9 gäster eller 5 gästrum',
  5: 'Elevhem eller förläggning för fler än 50 personer',
  6: 'Hem för vård eller boende (HVB)',
  7: 'Publik samlingslokal för fler än 150 personer',
  8: 'Servering av alkohol efter kl. 23 för fler än 50 personer',
  9: 'Anläggning med fler än 1 000 platser under tak',
  10: 'Byggnadsminne eller skyddad kyrkobyggnad',
  11: 'Statligt byggnadsminne',
  12: 'Samlingar som tillhör statliga eller regionala museer',
  13: 'Byggnad med fler än 16 våningar',
  14: 'Tunnel över 500 meter eller station under mark',
};

export interface Part {
  id: string;
  roll: PartRoll;
  namn: string;
  idnr: string;
  typ: 'PERSON' | 'ORG';
  fran: string;
  till?: string | null;
}
export interface Sotningsobjekt {
  id: string;
  beskrivning: string;
  fastighet: string;
  byggnad?: string;
}
export interface Logg {
  tid: string;
  av: string;
  handelse: string;
  falt?: string;
  fore?: string;
  efter?: string;
  arende?: string;
}
export interface Anlaggning {
  /** Sekretessmarkering av hela anläggningen; ärendena ärver den (punkt 12). */
  sekretess?: { niva: number; skal: string; av: string; avNamn?: string; tid: string } | null;
  id: string;
  namn: string;
  tidigareNamn: { namn: string; till: string }[];
  typ: string;
  lagar: Lag[];
  kommun: string;
  adress: string;
  /** Postorten i ansökan, som ofta är en annan än kommunen. Tas bort när adressen ändras. */
  postort?: string;
  fastigheter: { beteckning: string; byggnader: string[] }[];
  byggar?: number | null;
  koordinater?: { n: string; e: string } | null;
  senasteTillsyn: string | null;
  /** Avvikande tillsynsfrist i år (null = Ingen tillsyn). Saknas = typens intervall gäller. */
  avvikandeFrist?: { ar: number | null; skal: string } | null;
  status: 'AKTIV' | 'UPPHORD' | 'MAKULERAD';
  grund: { bilaga: number[]; lokal?: string; farlig?: string };
  parter: Part[];
  sotningsobjekt: Sotningsobjekt[];
  arendeIds: string[];
  andraSystem: { system: string; arende: string; text: string }[];
  logg: Logg[];
}
/** En ändring av anläggningen, som utkast i ändringsärendet och genomförd vid godkännande. */
export interface Andring {
  namn?: string;
  typ?: string;
  adress?: string;
  kommun?: string;
  byggar?: number | null;
  lagar?: Lag[];
  fastigheter?: { beteckning: string; byggnader: string[] }[];
  grund?: Anlaggning['grund'];
  avvikandeFrist?: Anlaggning['avvikandeFrist'];
  parterNya?: Omit<Part, 'id'>[];
  parterAvslutade?: { id: string; till: string }[];
}

export interface Verksamhetstyp {
  namn: string;
  /** Tillsynsintervall i år. null = Ingen tillsyn. */
  intervall: number | null;
}
interface Lager {
  anlaggningar: Anlaggning[];
  typer: Verksamhetstyp[];
  lopnummer: number;
}

const FIL = process.env.ANLAGGNING_DATA || path.join(process.cwd(), 'data', 'anlaggningar.json');
let lager: Lager | null = null;

function nu() {
  return new Date().toISOString();
}
function las(): Lager {
  if (lager) return lager;
  try {
    lager = JSON.parse(fs.readFileSync(FIL, 'utf8')) as Lager;
  } catch {
    // De påhittade anläggningarna finns bara i demon. Test och produktion börjar med ett tomt register.
    const start: Anlaggning[] = appMode() === 'demo' ? JSON.parse(JSON.stringify(ANLAGGNINGAR_START)) : [];
    lager = {
      anlaggningar: start,
      typer: JSON.parse(JSON.stringify(TYPER_START)),
      lopnummer: start.length,
    };
    spara();
    logger.info(`Anläggningsregistret skapat med ${start.length} påhittade anläggningar (${FIL})`);
  }
  return lager;
}
function spara() {
  try {
    fs.mkdirSync(path.dirname(FIL), { recursive: true });
    fs.writeFileSync(FIL, JSON.stringify(lager, null, 1));
  } catch (e) {
    logger.warn(`Anläggningsregistret kunde inte sparas: ${(e as Error).message}`);
  }
}

/** Tillsynsklass: A om någon bilagepunkt är vald, annars B när grund finns, annars Ej angiven. */
export const tillsynsklass = (a: Anlaggning) => (a.grund.bilaga.length > 0 ? 'A' : a.grund.lokal || a.grund.farlig ? 'B' : 'Ej angiven');

/** Gällande tillsynsfrist: avvikelse på objektet, annars verksamhetstypens intervall. */
export function frist(a: Anlaggning, typer: Verksamhetstyp[] = las().typer) {
  const typ = typer.find(t => t.namn === a.typ);
  const ar = a.avvikandeFrist ? a.avvikandeFrist.ar : typ?.intervall ?? null;
  const skal = a.avvikandeFrist?.skal ?? '';
  const nasta = ar != null && a.senasteTillsyn ? new Date(new Date(a.senasteTillsyn).setFullYear(new Date(a.senasteTillsyn).getFullYear() + ar)).toISOString().slice(0, 10) : null;
  const idag = new Date().toISOString().slice(0, 10);
  return {
    ar,
    text: ar == null ? 'Ingen tillsyn' : `${ar} år`,
    avviker: !!a.avvikandeFrist,
    skal,
    // Över sex år eller Ingen tillsyn kräver skäl (MSBFS 5 §).
    kraverSkal: ar == null || ar > 6,
    saknarSkal: (ar == null || ar > 6) && !skal && !!a.avvikandeFrist,
    nasta,
    // Passerad frist ger varning, men inte vid Ingen tillsyn. Aldrig tillsynad räknas som passerad.
    passerad: ar != null && (nasta ? nasta < idag : true),
  };
}

/** Partens läge efter datum: Nuvarande, Kommande eller Tidigare. */
export function partLage(p: Part, idag = new Date().toISOString().slice(0, 10)) {
  if (p.fran > idag) return 'KOMMANDE';
  if (p.till && p.till < idag) return 'TIDIGARE';
  return 'NUVARANDE';
}

/** Kommunen när fastigheten saknas eller ligger utanför förbundet. Handläggaren rättar den i ett ändringsärende. */
export const OKAND_KOMMUN = 'Okänd';

/** Orten i anläggningens postadress: ansökans postort, annars kommunen. */
export const postadressOrt = (a?: Anlaggning) => a?.postort || (a && a.kommun !== OKAND_KOMMUN ? a.kommun : '');

const normalisera = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[\s-]/g, '');

export class AnlaggningService {
  public typer(): Verksamhetstyp[] {
    return las().typer;
  }

  public lista(filter: { q?: string; kommun?: string; lag?: string; klass?: string; typ?: string; status?: string } = {}): Anlaggning[] {
    const q = filter.q ? normalisera(filter.q) : '';
    return las().anlaggningar.filter(a => {
      if (filter.kommun && a.kommun !== filter.kommun) return false;
      if (filter.lag && !a.lagar.includes(filter.lag as Lag)) return false;
      if (filter.klass && tillsynsklass(a) !== filter.klass) return false;
      if (filter.typ && a.typ !== filter.typ) return false;
      if (filter.status ? a.status !== filter.status : a.status === 'MAKULERAD') return false;
      if (!q) return true;
      // Sök på namn, tidigare namn, adress, fastighet, part och person- eller organisationsnummer.
      const falt = [a.namn, a.id, a.adress, ...a.tidigareNamn.map(t => t.namn), ...a.fastigheter.map(f => f.beteckning), ...a.parter.flatMap(p => [p.namn, p.idnr])];
      return falt.some(f => normalisera(f ?? '').includes(q));
    });
  }

  public hamta(id: string): Anlaggning | undefined {
    return las().anlaggningar.find(a => a.id === id);
  }

  /** Anläggningar där ett ärende är kopplat. */
  public forArende(errandId: string): Anlaggning | undefined {
    return las().anlaggningar.find(a => a.arendeIds.includes(errandId));
  }

  /** Anläggningar på en fastighet. */
  public paFastighet(beteckning: string): Anlaggning[] {
    const b = normalisera(beteckning);
    return las().anlaggningar.filter(a => a.status !== 'MAKULERAD' && a.fastigheter.some(f => normalisera(f.beteckning) === b));
  }

  /** Anläggningar där en organisation eller person är part. */
  public forPart(idnr: string): Anlaggning[] {
    const n = idnr.replace(/\D/g, '');
    return las().anlaggningar.filter(a => a.parter.some(p => p.idnr.replace(/\D/g, '') === n));
  }

  public koppla(id: string, errandId: string, av: string, text: string) {
    const a = this.hamta(id);
    if (!a || a.arendeIds.includes(errandId)) return;
    a.arendeIds.push(errandId);
    a.logg.push({ tid: nu(), av, handelse: text, arende: errandId });
    spara();
  }

  /**
   * Skapa eller koppla anläggning från en ansökans hanteringsplats (punkt 4). Finns en aktiv anläggning
   * på fastigheten kopplas ärendet dit, annars skapas en ny med sökanden som nyttjanderättshavare.
   */
  public franAnsokan(u: {
    errandId: string; errandNumber?: string; namn: string; typ: string; lag: Lag; fastighet: string; adress: string; postort: string;
    foretag?: { namn: string; orgnr: string }; person?: { namn: string; pnr: string }; koordinater?: { n: string; e: string } | null; sotningsobjekt?: string[];
  }): Anlaggning {
    const finns = u.fastighet ? this.paFastighet(u.fastighet)[0] : undefined;
    if (finns) {
      this.koppla(finns.id, u.errandId, 'Ansökan', `Ärende ${u.errandNumber ?? ''} kopplat från ansökan`);
      if (!finns.lagar.includes(u.lag)) finns.lagar.push(u.lag);
      spara();
      return finns;
    }
    const l = las();
    // En ny verksamhetstyp läggs till med tre års intervall tills chefen ändrar det.
    if (!l.typer.some(t => t.namn === u.typ)) l.typer.push({ namn: u.typ, intervall: 3 });
    l.lopnummer += 1;
    const idag = nu().slice(0, 10);
    const part = u.foretag
      ? { namn: u.foretag.namn, idnr: u.foretag.orgnr, typ: 'ORG' as const }
      : { namn: u.person?.namn ?? '', idnr: u.person?.pnr ?? '', typ: 'PERSON' as const };
    const a: Anlaggning = {
      id: `ANL-${String(l.lopnummer).padStart(4, '0')}`,
      namn: u.namn,
      tidigareNamn: [],
      typ: u.typ,
      lagar: [u.lag],
      kommun: kommunForFastighet(u.fastighet, kommunnamn()) ?? OKAND_KOMMUN,
      adress: u.adress,
      postort: u.postort,
      fastigheter: u.fastighet ? [{ beteckning: u.fastighet, byggnader: [] }] : [],
      koordinater: u.koordinater ?? null,
      senasteTillsyn: null,
      status: 'AKTIV',
      grund: { bilaga: [] },
      parter: [{ id: crypto.randomUUID(), roll: 'NYTTJANDERATTSHAVARE', ...part, fran: idag }],
      sotningsobjekt: (u.sotningsobjekt ?? []).map(s => ({ id: crypto.randomUUID(), beskrivning: s, fastighet: u.fastighet })),
      arendeIds: [u.errandId],
      andraSystem: [],
      logg: [{ tid: nu(), av: 'Ansökan', handelse: `Anläggningen skapad från ansökan ${u.errandNumber ?? ''}`, arende: u.errandId }],
    };
    l.anlaggningar.push(a);
    spara();
    return a;
  }

  /** Lägg till en part om den inte redan finns med samma roll (till exempel tillståndshavare efter bifall). */
  public laggTillPart(id: string, part: Omit<Part, 'id'>, av: string, arende?: string) {
    const a = this.hamta(id);
    if (!a) return;
    const n = (s: string) => s.replace(/\D/g, '');
    if (a.parter.some(p => p.roll === part.roll && n(p.idnr) === n(part.idnr) && partLage(p) !== 'TIDIGARE')) return;
    a.parter.push({ id: crypto.randomUUID(), ...part });
    a.logg.push({ tid: nu(), av, handelse: `${PARTROLLER[part.roll].text} tillagd: ${part.namn}`, falt: 'Parter', efter: part.namn, arende });
    spara();
  }

  /**
   * Genomför en godkänd ändring från ett ändringsärende (specifikationen 5.5). Varje ändrat fält loggas med
   * före, efter, ärende, anmälare och vem som beslutade. Parter avslutas med slutdatum, inte genom att tas bort.
   */
  public genomforAndring(id: string, andring: Andring, meta: { av: string; arende: string; anmalare: string }): number {
    const a = this.hamta(id);
    if (!a) throw new Error('Anläggningen finns inte');
    const logg = (falt: string, fore: string, efter: string) =>
      a.logg.push({ tid: nu(), av: meta.av, handelse: `Ändring genomförd (anmälare: ${meta.anmalare})`, falt, fore, efter, arende: meta.arende });
    let antal = 0;
    const enkel = (falt: keyof Anlaggning, namn: string) => {
      const ny = andring[falt as keyof Andring] as unknown;
      if (ny === undefined || JSON.stringify(ny) === JSON.stringify(a[falt])) return;
      if (falt === 'namn' && typeof ny === 'string') a.tidigareNamn.push({ namn: a.namn, till: nu().slice(0, 10) });
      logg(namn, String(a[falt] ?? ''), String(ny ?? ''));
      (a as unknown as Record<string, unknown>)[falt] = ny;
      antal += 1;
    };
    enkel('namn', 'Namn');
    enkel('typ', 'Typ');
    if (andring.adress !== undefined && andring.adress !== a.adress) delete a.postort;
    enkel('adress', 'Adress');
    enkel('kommun', 'Kommun');
    enkel('byggar', 'Byggår');
    if (andring.lagar && JSON.stringify(andring.lagar) !== JSON.stringify(a.lagar)) {
      logg('Lag', a.lagar.join(', '), andring.lagar.join(', '));
      a.lagar = andring.lagar;
      antal += 1;
    }
    if (andring.fastigheter && JSON.stringify(andring.fastigheter) !== JSON.stringify(a.fastigheter)) {
      logg('Fastigheter', a.fastigheter.map(f => f.beteckning).join(', '), andring.fastigheter.map(f => f.beteckning).join(', '));
      a.fastigheter = andring.fastigheter;
      antal += 1;
    }
    if (andring.grund && JSON.stringify(andring.grund) !== JSON.stringify(a.grund)) {
      const text = (g: Anlaggning['grund']) => [g.bilaga.length ? `Bilagan p. ${g.bilaga.join(', ')}` : '', g.lokal ? 'Lokalt identifierad' : '', g.farlig ? 'Farlig verksamhet' : ''].filter(Boolean).join('; ') || 'Ej angiven';
      logg('Grund för tillsyn', text(a.grund), text(andring.grund));
      a.grund = andring.grund;
      antal += 1;
    }
    if (andring.avvikandeFrist !== undefined && JSON.stringify(andring.avvikandeFrist) !== JSON.stringify(a.avvikandeFrist ?? null)) {
      const text = (f: Anlaggning['avvikandeFrist']) => (f ? `${f.ar == null ? 'Ingen tillsyn' : `${f.ar} år`} (avvikande)` : 'Typens intervall');
      logg('Tillsynsfrist', text(a.avvikandeFrist), text(andring.avvikandeFrist));
      a.avvikandeFrist = andring.avvikandeFrist;
      antal += 1;
    }
    for (const p of andring.parterNya ?? []) {
      a.parter.push({ id: crypto.randomUUID(), ...p });
      logg('Parter', '', `${PARTROLLER[p.roll]?.text ?? p.roll}: ${p.namn} från ${p.fran}`);
      antal += 1;
    }
    for (const s of andring.parterAvslutade ?? []) {
      const p = a.parter.find(x => x.id === s.id);
      if (!p) continue;
      logg('Parter', `${PARTROLLER[p.roll]?.text ?? p.roll}: ${p.namn}`, `Avslutad ${s.till}`);
      p.till = s.till;
      antal += 1;
    }
    spara();
    return antal;
  }

  /** Sekretessmarkera anläggningen, eller häv markeringen (niva null). */
  public sattSekretess(id: string, s: { niva: number; skal: string; av: string; avNamn: string } | null, avNamn: string) {
    const a = this.hamta(id);
    if (!a) throw new Error('Anläggningen finns inte');
    const fore = a.sekretess ? `Nivå ${a.sekretess.niva}` : 'Ingen';
    a.sekretess = s ? { ...s, tid: nu() } : null;
    a.logg.push({ tid: nu(), av: avNamn, handelse: s ? 'Anläggningen sekretessmarkerad' : 'Sekretessmarkeringen hävd', falt: 'Sekretess', fore, efter: s ? `Nivå ${s.niva}` : 'Ingen' });
    spara();
  }

  /** En rad i anläggningens logg, till exempel när en tillsyn avslutas. */
  public logga(id: string, av: string, handelse: string, arende?: string) {
    const a = this.hamta(id);
    if (!a) return;
    a.logg.push({ tid: nu(), av, handelse, arende });
    spara();
  }

  /** Efter beslut i en tillsyn: senaste tillsyn uppdateras och nästa tillsyn räknas från den. */
  public senasteTillsyn(id: string, datum: string, av: string, arende: string) {
    const a = this.hamta(id);
    if (!a) return;
    const fore = a.senasteTillsyn ?? 'Ingen tillsyn gjord';
    a.senasteTillsyn = datum;
    a.logg.push({ tid: nu(), av, handelse: 'Tillsyn genomförd', falt: 'Senaste tillsyn', fore, efter: datum, arende });
    spara();
  }

  /** Makulera eller återöppna (punkt 5). Återöppning kan ge nytt namn; det gamla sparas som tidigare namn. */
  public status(id: string, status: 'AKTIV' | 'MAKULERAD' | 'UPPHORD', av: string, motivering: string, nyttNamn?: string) {
    const a = this.hamta(id);
    if (!a) throw new Error('Anläggningen finns inte');
    const fore = a.status;
    a.status = status;
    if (nyttNamn && nyttNamn !== a.namn) {
      a.tidigareNamn.push({ namn: a.namn, till: nu().slice(0, 10) });
      a.logg.push({ tid: nu(), av, handelse: 'Namn ändrat vid återöppning', falt: 'Namn', fore: a.namn, efter: nyttNamn });
      a.namn = nyttNamn;
    }
    a.logg.push({ tid: nu(), av, handelse: motivering, falt: 'Status', fore, efter: status });
    spara();
    return a;
  }

  /** Radera kräver särskild behörighet (punkt 5). Kopplade ärenden hindrar radering. */
  public radera(id: string) {
    const l = las();
    const a = this.hamta(id);
    if (!a) throw new Error('Anläggningen finns inte');
    if (a.arendeIds.length > 0) throw new Error('Anläggningen har kopplade ärenden och kan inte raderas. Makulera den i stället.');
    l.anlaggningar = l.anlaggningar.filter(x => x.id !== id);
    spara();
  }

  /** Ändra tillsynsintervall för en verksamhetstyp. Gäller alla anläggningar av typen som inte avviker (punkt 6). */
  public andraIntervall(typ: string, intervall: number | null, av: string): number {
    const l = las();
    const t = l.typer.find(x => x.namn === typ);
    if (!t) throw new Error('Okänd verksamhetstyp');
    const fore = t.intervall;
    t.intervall = intervall;
    let antal = 0;
    for (const a of l.anlaggningar.filter(x => x.typ === typ && !x.avvikandeFrist)) {
      antal += 1;
      a.logg.push({ tid: nu(), av, handelse: `Tillsynsintervall för ${typ} ändrat för alla anläggningar av typen`, falt: 'Tillsynsfrist', fore: fore == null ? 'Ingen tillsyn' : `${fore} år`, efter: intervall == null ? 'Ingen tillsyn' : `${intervall} år` });
    }
    spara();
    return antal;
  }

  /** Börja om med startdatan (inför en ny demo). */
  public aterstall() {
    lager = null;
    try {
      fs.unlinkSync(FIL);
    } catch {
      /* filen fanns inte */
    }
    las();
  }
}
