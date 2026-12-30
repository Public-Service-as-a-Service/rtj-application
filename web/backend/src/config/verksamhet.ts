import type { Forbund } from './forbund';

/** Förbundets regler i verksamheten: remisser, giltighetstider, sotningsfrister och fakturering. Beskrivs i docs/FORBUND.md. */
export interface Remissregel {
  mottagare: string;
  /** Ska alla tillståndsärenden i kommunen på remiss? */
  allaArenden: boolean;
  /** Ska kommunen ha en kopia av beviljade tillstånd? */
  kopiaAvBeslut: boolean;
  /** Vad kommunen vill ha, som fortsättning på "Kommunen: ". */
  anvisning: string;
}
export interface Giltighet {
  /** År. 0 = tills vidare. */
  egenSotning: number;
  brandfarligVara: number;
  explosivVara: number;
  /** Fasta slutdatum (MM-DD). Tom lista: på dagen. */
  slutdatum: string[];
}
export interface Sotningsfrister {
  kalla?: { text: string; adress: string };
  grupper: { rubrik: string; objekt: { namn: string; frist: string }[] }[];
}
export interface Fakturering {
  kategori: string;
  timtaxa: number;
  konto: { ansvar: string; underkonto: string; verksamhet: string; aktivitet: string };
  tjanster: { id: string; namn: string; beskrivning: string; pris?: number; aktivitet?: string; objekt?: string; arendetyper: string[] }[];
  /** Parter som faktureras via någon annan, till exempel en kommun via sitt fastighetsbolag. */
  via?: { part: string; namn: string; kortnamn: string; orgnr: string; gatuadress: string; postnummer: string; ort: string }[];
}

export const FAKTURERBARA = ['TILLSYN', 'BRANDFARLIG_VARA', 'EXPLOSIV_VARA'];

const text = (v: unknown) => typeof v === 'string' && v.trim() !== '';
const heltal = (v: unknown, min: number, max = Infinity) => Number.isInteger(v) && (v as number) >= min && (v as number) <= max;
const belopp = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v > 0;
const datum = (v: unknown) => /^\d{2}-\d{2}$/.test(String(v)) && new Date(`2024-${v}T00:00:00Z`).toJSON()?.slice(5, 10) === v;
const lista = (v: unknown): Record<string, unknown>[] => (Array.isArray(v) ? v.map(x => (x ?? {}) as Record<string, unknown>) : []);

/** Fälten som saknas eller är fel, med sin plats i filen. */
export function felIVerksamheten(f: Partial<Forbund>): string[] {
  const fel: string[] = [];
  const krav = (ok: boolean, falt: string) => { if (!ok) fel.push(falt); };
  const texter = (o: object | null | undefined, falt: string[], plats: string) =>
    falt.forEach(n => krav(text((o as Record<string, unknown> | null | undefined)?.[n]), `${plats}.${n}`));

  lista(f.kommuner).forEach((k, i) => {
    const r = k.remiss as Remissregel | undefined;
    texter(r, ['mottagare', 'anvisning'], `kommuner[${i}].remiss`);
    krav(typeof r?.allaArenden === 'boolean', `kommuner[${i}].remiss.allaArenden`);
    krav(typeof r?.kopiaAvBeslut === 'boolean', `kommuner[${i}].remiss.kopiaAvBeslut`);
  });

  const g = f.giltighet;
  krav(heltal(g?.egenSotning, 0), 'giltighet.egenSotning');
  krav(heltal(g?.brandfarligVara, 1), 'giltighet.brandfarligVara');
  krav(heltal(g?.explosivVara, 1, 3), 'giltighet.explosivVara');
  krav(Array.isArray(g?.slutdatum) && g!.slutdatum.every(datum), 'giltighet.slutdatum');

  const s = f.sotningsfrister;
  if (s?.kalla !== undefined) krav(text(s.kalla?.text) && /^https:\/\//.test(String(s.kalla?.adress)), 'sotningsfrister.kalla');
  krav(lista(s?.grupper).length > 0, 'sotningsfrister.grupper');
  lista(s?.grupper).forEach((grupp, i) => {
    texter(grupp, ['rubrik'], `sotningsfrister.grupper[${i}]`);
    krav(lista(grupp.objekt).length > 0, `sotningsfrister.grupper[${i}].objekt`);
    lista(grupp.objekt).forEach((o, j) => texter(o, ['namn', 'frist'], `sotningsfrister.grupper[${i}].objekt[${j}]`));
  });

  const b = f.fakturering;
  texter(b, ['kategori'], 'fakturering');
  krav(belopp(b?.timtaxa), 'fakturering.timtaxa');
  texter(b?.konto, ['ansvar', 'underkonto', 'verksamhet', 'aktivitet'], 'fakturering.konto');
  krav(lista(b?.tjanster).length > 0, 'fakturering.tjanster');
  const id = lista(b?.tjanster).map(t => t.id);
  lista(b?.tjanster).forEach((t, i) => {
    const plats = `fakturering.tjanster[${i}]`;
    krav(text(t.id) && id.indexOf(t.id) === i, `${plats}.id`);
    texter(t, ['namn', 'beskrivning'], plats);
    for (const falt of ['aktivitet', 'objekt']) krav(t[falt] === undefined || text(t[falt]), `${plats}.${falt}`);
    krav(t.pris === undefined || belopp(t.pris), `${plats}.pris`);
    krav(Array.isArray(t.arendetyper) && t.arendetyper.length > 0 && t.arendetyper.every(a => FAKTURERBARA.includes(a)), `${plats}.arendetyper`);
  });
  krav(b?.via === undefined || Array.isArray(b.via), 'fakturering.via');
  lista(b?.via).forEach((v, i) => texter(v, ['part', 'namn', 'kortnamn', 'orgnr', 'gatuadress', 'postnummer', 'ort'], `fakturering.via[${i}]`));
  return fel;
}

const RAKNEORD = ['noll', 'ett', 'två', 'tre', 'fyra', 'fem', 'sex', 'sju', 'åtta', 'nio', 'tio', 'elva', 'tolv'];
export const arText = (n: number) => `${RAKNEORD[n] ?? n} år`;
/** " till nästa fasta datum", eller tomt när förbundet inte har några. */
export const fastaDatumText = (g: Giltighet) => (g.slutdatum.length > 0 ? ' till nästa fasta datum' : '');
/** Hur länge ett tillstånd för explosiv vara gäller. Vid tre år, lagens gräns, flyttas slutdatumet aldrig fram. */
export const explosivTidText = (g: Giltighet) => `högst ${arText(g.explosivVara)}${g.explosivVara < 3 ? fastaDatumText(g) : ''} (19 b § LBE)`;

const rada = (l: string[]) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} och ${l[l.length - 1]}`);
/** Vilka kommuner som får alla ärenden på remiss och vilka som gör ett urval. */
export function remissText(f: Forbund): string {
  const alla = f.kommuner.filter(k => k.remiss.allaArenden).map(k => k.namn);
  const urval = f.kommuner.filter(k => !k.remiss.allaArenden).map(k => k.namn);
  return [alla.length > 0 && `i ${rada(alla)} alltid till miljökontoret`, urval.length > 0 && `i ${rada(urval)} enligt miljökontorets urval`].filter(Boolean).join(', ');
}
