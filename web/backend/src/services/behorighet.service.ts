import fs from 'fs';
import path from 'path';
import { CHEF_GROUP, MUNICIPALITY_ID, RTJ_NAMESPACE, testHandlaggare, VIEWER_GROUP } from '@config';
import { forbund, kommunnamn } from '@/config/forbund';
import { Errand, Note } from '@/data-contracts/rtj-management/data-contracts';
import { lasTillsynshandelser } from './tillsyn.service';
import { AnlaggningService } from './anlaggning.service';
import { harGrupp } from '@utils/grupper';
import { logger } from '@utils/logger';

/**
 * Behörighet per sakområde (punkt 13), organisation (flera räddningstjänster) och sekretess (punkt 12).
 * I prototypen sparas behörigheterna i en fil bredvid anläggningsregistret. I den riktiga lösningen kommer
 * de från kommunens behörighetssystem och grupperna i AD.
 */
export type Sakomrade = 'LSO' | 'BRANDFARLIG' | 'EXPLOSIV';
export const SAKOMRADEN: Record<Sakomrade, string> = { LSO: 'Skydd mot olyckor (LSO)', BRANDFARLIG: 'Brandfarlig vara', EXPLOSIV: 'Explosiv vara' };
const ALLA: Sakomrade[] = ['LSO', 'BRANDFARLIG', 'EXPLOSIV'];

/** Organisationen: räddningstjänsten och dess kommuner. Varje räddningstjänst har en egen installation. */
export const organisation = () => ({
  namn: forbund().formelltNamn,
  kortnamn: forbund().kortnamn,
  kommuner: kommunnamn(),
  namnrymd: RTJ_NAMESPACE || 'EGENSOTNING',
  kommunkod: MUNICIPALITY_ID,
});

const FIL = path.join(path.dirname(process.env.ANLAGGNING_DATA || path.join(process.cwd(), 'data', 'anlaggningar.json')), 'behorigheter.json');
type Lager = Record<string, { sakomraden: Sakomrade[]; andrad?: string; av?: string }>;
let lager: Lager | null = null;

/** Startvärden: chef och handläggare har alla sakområden, Vera (läsbehörighet) bara LSO. */
function start(): Lager {
  const ut: Lager = {};
  for (const h of testHandlaggare()) ut[h.loginName] = { sakomraden: h.loginName === 'rtj-viewer' ? ['LSO'] : [...ALLA] };
  return ut;
}
function las(): Lager {
  if (lager) return lager;
  try {
    lager = JSON.parse(fs.readFileSync(FIL, 'utf8')) as Lager;
  } catch {
    lager = start();
    spara();
  }
  return lager!;
}
function spara() {
  try {
    fs.mkdirSync(path.dirname(FIL), { recursive: true });
    fs.writeFileSync(FIL, JSON.stringify(lager, null, 2));
  } catch (e) {
    logger.warn(`Behörigheterna kunde inte sparas: ${(e as Error).message}`);
  }
}

/** Chef är den som har någon av grupperna i CHEF_GROUP. */
export const arChef = (groups?: string[]) => harGrupp(groups, CHEF_GROUP);

export function sakomraden(username: string, groups?: string[]): Sakomrade[] {
  if (arChef(groups)) return [...ALLA];
  return las()[username]?.sakomraden ?? [...ALLA];
}

export function sattSakomraden(username: string, lista: Sakomrade[], av: string) {
  las()[username] = { sakomraden: lista.filter(s => ALLA.includes(s)), andrad: new Date().toISOString(), av };
  spara();
}

export function allaBehorigheter() {
  const l = las();
  return testHandlaggare().map(h => ({
    username: h.loginName, namn: `${h.givenname} ${h.lastname}`, chef: arChef(h.groups), las: harGrupp(h.groups, VIEWER_GROUP),
    sakomraden: arChef(h.groups) ? [...ALLA] : l[h.loginName]?.sakomraden ?? [...ALLA], andrad: l[h.loginName]?.andrad, av: l[h.loginName]?.av,
  }));
}

/** Återställ behörigheterna till startvärdena (nollställning av demodata). */
export function aterstallBehorigheter() {
  lager = start();
  spara();
}

/** Vilka sakområden ett ärende hör till. Den som har något av dem får se ärendet. */
export function sakomradeFor(e: Errand): Sakomrade[] {
  const t = `${e.title ?? ''}`.toLowerCase();
  switch (e.typeSlug) {
    case 'EXPLOSIV_VARA': return ['EXPLOSIV'];
    case 'BRANDFARLIG_VARA': return ['BRANDFARLIG'];
    case 'TILLSYN': return /lbe/.test(t) ? (/lso/.test(t) ? ['LSO', 'BRANDFARLIG', 'EXPLOSIV'] : ['BRANDFARLIG', 'EXPLOSIV']) : ['LSO'];
    case 'ANDRING':
    case 'OVERKLAGAN':
      if (/explosiv|18 a/.test(t)) return ['EXPLOSIV'];
      if (/brandfarlig/.test(t)) return ['BRANDFARLIG'];
      return ['LSO'];
    default: return ['LSO'];
  }
}

export function harSakomrade(e: Errand, username: string, groups?: string[]) {
  const mina = sakomraden(username, groups);
  return sakomradeFor(e).some(s => mina.includes(s));
}

export interface Sekretess { niva: number; skal: string; av: string; avNamn?: string; tid: string; kalla: 'ARENDE' | 'ANLAGGNING' }

/** Gällande sekretess för ett ärende: ärendets egen markering eller anläggningens, den högsta nivån gäller. */
export function sekretessFor(e: Errand, notes: Note[]): Sekretess | null {
  const h = lasTillsynshandelser(notes) as unknown as { typ: string; tid: string; niva?: number | null; text?: string; av?: string; avNamn?: string }[];
  const s = [...h].reverse().find(x => x.typ === 'SEKRETESS');
  const egen: Sekretess | null = s && s.niva ? { niva: s.niva, skal: s.text ?? '', av: s.av ?? '', avNamn: s.avNamn, tid: s.tid, kalla: 'ARENDE' } : null;
  const anl = e.id ? new AnlaggningService().forArende(e.id) : undefined;
  const a = anl?.sekretess ? { ...anl.sekretess, kalla: 'ANLAGGNING' as const } : null;
  if (egen && a) return egen.niva >= a.niva ? egen : a;
  return egen ?? a;
}

/** Den som markerade, den som handlägger och chefen får se ett sekretessmarkerat ärende. */
export function farSeSekretess(e: Errand, sek: Sekretess | null, username: string, groups?: string[]) {
  if (!sek) return true;
  return arChef(groups) || sek.av === username || e.assignedUserId === username;
}
