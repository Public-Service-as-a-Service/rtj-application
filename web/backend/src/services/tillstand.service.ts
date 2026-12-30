import FormData from 'form-data';
import { MUNICIPALITY_ID, RTJ_NAMESPACE } from '@config';
import { arendetjanst } from '@services/arendetjanst';
import { UploadFile } from './errand.service';
import { Decision, Errand, Note } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Handläggning av tillstånd för brandfarlig och explosiv vara (Nytt i tjänsten).
 *
 * Ärendetjänsten har redan remiss, tillstånd (med giltighetstid) och beslut. Det som saknas där,
 * fullständighet och handläggningstid (tre månader, 17 § FBE), kopplad tillsyn, beslutsförslag och kvalitetsgranskning, sparas här
 * som anteckningar i ärendet. Första raden är maskinläsbar (#tillstand {json}), resten är text för
 * tidslinjen. Läget räknas fram ur anteckningarna. I den riktiga lösningen ligger stegen i processmotorn.
 */
export const HANDELSE_MARKOR = '#tillstand ';

export type HandelseTyp =
  | 'FULLSTANDIG'
  | 'KOMPLETTERING'
  | 'PLATSBESOK_BOKAT'
  | 'PLATSBESOK_GENOMFORT'
  | 'BESLUTSFORSLAG'
  | 'KVALITETSGRANSKNING'
  | 'KOMPLETTERING_INKOMMEN'
  | 'HANDLINGAR'
  | 'ANSOKAN_TILLAGG'
  | 'PROVNING'
  | 'BESLUT'
  | 'AVSYNING'
  | 'NATEV'
  | 'REMISS_UTSKICK' // processen har lämnat remissen till mottagarens system
  // Enligt MRF:s riktlinje LBE (rev. 2026):
  | 'FORELAGGANDE_KOMPLETTERING' // 3.6.2: formellt föreläggande med sista datum
  | 'FORLANGNING' // 3.7.1: handläggningstiden förlängs en gång med tre månader
  | 'TILLSYN_KOPPLAD' // 3.8.1: tillsyn enligt 21 § LBE parallellt vid befintlig anläggning
  | 'TILLSYN_UNDANTAG' // 3.8.1: undantag, till exempel mindre ändring av mängder
  | 'BESLUTSDOKUMENT'; // dokumentet till ett visst beslut (godkännande, avslag per person, återkallelse)

/** Beslutets utfall enligt specifikationen (5.1). */
export type Utfall = 'BIFALL' | 'BIFALL_MED_VILLKOR' | 'AVSLAG' | 'AVSLAG_MED_FORBUD' | 'AVSKRIVS';
export const UTFALL: Record<Utfall, { text: string; varde: 'APPROVED' | 'REJECTED' | 'DISMISSED'; status: 'DECIDED' | 'REJECTED' }> = {
  BIFALL: { text: 'Bifall', varde: 'APPROVED', status: 'DECIDED' },
  BIFALL_MED_VILLKOR: { text: 'Bifall med villkor', varde: 'APPROVED', status: 'DECIDED' },
  AVSLAG: { text: 'Avslag', varde: 'REJECTED', status: 'REJECTED' },
  AVSLAG_MED_FORBUD: { text: 'Avslag med förbud', varde: 'REJECTED', status: 'REJECTED' },
  AVSKRIVS: { text: 'Avskrivs', varde: 'DISMISSED', status: 'REJECTED' },
};
export const arBifall = (u?: string) => u === 'BIFALL' || u === 'BIFALL_MED_VILLKOR';
/** Kvalitetsgranskning krävs vid avslag (specifikationen). KVALITETSGRANSKNING=ALLA ger granskning av alla beslut. */
export const kraverGranskning = (u: Utfall) => (process.env.KVALITETSGRANSKNING ?? '').toUpperCase() === 'ALLA' || u === 'AVSLAG' || u === 'AVSLAG_MED_FORBUD';

/** Ansökans uppgifter som ärendetjänsten inte har fält för ännu (punkt 37–41). */
export interface AnsokanTillagg {
  subtyp?: 'NY_ANLAGGNING' | 'FORNYAT' | 'ANDRING' | 'OVERFORING';
  koordinater?: { n: string; e: string };
  forvaring?: 'FAST' | 'FLYTTBART';
  varor?: { productName: string; typ?: string; pyrokategori?: string; nettovikt?: number; samhanteringsgrupp?: string }[];
}

/**
 * Lagrum som beslutet hänvisar till (punkt 43), enligt MRF:s riktlinje och processbeskrivning LBE (rev. 2026).
 * MCFFS 2026:5 (tillståndsbeslutets innehåll) kommer från RT-Drakens underlag och stäms av med verksamheten.
 */
export const LAGRUM: Record<string, string[]> = {
  EXPLOSIV_VARA: [
    'Lag (2010:1011) om brandfarliga och explosiva varor (LBE), 16–19 b §§',
    'Förordning (2010:1075) om brandfarliga och explosiva varor (FBE), 14, 16 och 17 §§',
    'MCFFS 2026:5',
  ],
  BRANDFARLIG_VARA: [
    'Lag (2010:1011) om brandfarliga och explosiva varor (LBE), 16–19 §§',
    'Förordning (2010:1075) om brandfarliga och explosiva varor (FBE), 14, 16 och 17 §§',
    'MSBFS 2013:3, eller motsvarande gällande föreskrift',
    'MCFFS 2026:5',
  ],
};

/**
 * Mängder per kategori för brandfarliga varor (punkt 35, 3 § MCFFS 2026:5 enligt RT-Drakens underlag): fem kategorier med
 * flampunktsgränsen 30 °C. Vätgas och acetylen redovisas särskilt och brandreaktiva varor per sort.
 */
export function mangderPerKategori(varor: { productName?: string; category?: string; flashPoint?: number; quantity?: number; quantityUnit?: string }[]) {
  const KAT = ['Brandfarlig gas', 'Brandfarlig vätska med flampunkt 30 °C eller lägre', 'Brandfarlig vätska med flampunkt över 30 °C', 'Extremt brandfarliga eller brandfarliga aerosoler', 'Brandreaktiva varor'];
  const ENH: Record<string, string> = { L: 'liter', KG: 'kg', M3: 'm³', STK: 'st' };
  const summa: Record<string, Record<string, number>> = {};
  const sarskilt: string[] = [];
  for (const v of varor) {
    const kat =
      v.category === 'GAS' ? KAT[0]
      : v.category === 'LIQUID' ? (v.flashPoint != null && v.flashPoint > 30 ? KAT[2] : KAT[1])
      : v.category === 'AEROSOL' ? KAT[3]
      : KAT[4];
    const enhet = ENH[v.quantityUnit ?? ''] ?? v.quantityUnit ?? '';
    if (/vätgas|acetylen/i.test(v.productName ?? '') || v.category === 'REACTIVE') {
      sarskilt.push(`${v.productName}: ${v.quantity ?? '–'} ${enhet}`);
    }
    summa[kat] = summa[kat] ?? {};
    summa[kat][enhet] = (summa[kat][enhet] ?? 0) + (v.quantity ?? 0);
  }
  return {
    kategorier: KAT.filter(k => summa[k]).map(k => ({ kategori: k, mangd: Object.entries(summa[k]).map(([e, m]) => `${m.toLocaleString('sv-SE')} ${e}`).join(' och ') })),
    sarskilt,
  };
}

/** En handling (bilaga) i ett sammanhang: med en remiss, ett remissvar, ett platsbesök eller tillagd av handläggaren. */
export interface Handling {
  id: string;
  namn: string;
}
export type Sammanhang = 'REMISS' | 'REMISSVAR' | 'PLATSBESOK' | 'KOMPLETTERING' | 'EGEN' | 'MOTTAGNINGSBEVIS' | 'AVSYNING' | 'BESLUTSBILAGA';
export const HANDLINGSTYPER: Record<string, string> = {
  TJANSTEANTECKNING: 'Tjänsteanteckning',
  MEJL: 'Sparat mejl',
  RITNING: 'Ritning eller situationsplan',
  PROTOKOLL: 'Protokoll',
  FOTO: 'Foto',
  YTTRANDE: 'Yttrande',
  OVRIGT: 'Övrigt',
};

export interface Handelse {
  typ: HandelseTyp;
  tid: string;
  av?: string;
  avNamn?: string;
  datum?: string;
  text?: string;
  utfall?: string;
  villkor?: string;
  motivering?: string;
  godkand?: boolean;
  sammanhang?: Sammanhang;
  remissId?: string;
  handlingstyp?: string;
  bilagor?: Handling[];
  tillagg?: AnsokanTillagg;
  personId?: string;
  personNamn?: string;
  roll?: string;
  avsynKravs?: boolean;
  referens?: string;
  utfallKod?: Utfall;
  granskare?: string;
  /** Föreläggande om komplettering: sista datum för handlingarna. */
  sistaDatum?: string;
  /** Kopplad tillsyn: tillsynsärendets id och nummer. */
  tillsynId?: string;
  tillsynNummer?: string;
  /** Beslutsdokument: vilket beslut dokumentet hör till. */
  beslutId?: string;
  /** Avsyning: utfall enligt riktlinjen 3.8.3. */
  avsynUtfall?: 'INGA_BRISTER' | 'BRISTER' | 'ALLVARLIGA';
  /** Beslut: handläggaren har bedömt att personer som inte godkänts inte påverkar tillståndet. */
  paverkarInte?: boolean;
}

export interface Remiss {
  id?: string;
  instans?: string;
  recipient?: string;
  sentAt?: string;
  dueAt?: string;
  responseText?: string;
  status?: string;
  /** Handlingar som skickades med remissen och som kom med svaret. */
  bilagor?: Handling[];
  svarBilagor?: Handling[];
  utskick?: Utskick;
}

/** REGISTRERAD: remissen finns i ärendet, men inget system har kvitterat den. SIMULERAD: kopplingen är simulerad och inget har skickats. */
export type Utskick = 'REGISTRERAD' | 'SIMULERAD' | 'SKICKAD';
/** De simulerade kopplingarna i processmotorn inleder alla sina referenser så här. */
const SIMULERAD = 'SIMULERAD-';

/** Referensen visar om just den här remissen har skickats, så märkningen försvinner när mottagaren får en riktig koppling. */
export function utskickFor(r: Remiss, notes: Note[]): Utskick {
  const referens = lasHandelser(notes).find(x => x.typ === 'REMISS_UTSKICK' && x.remissId === r.id)?.referens
    // Ärenden från före märkningen har bara texten, utan remissens id.
    ?? notes.map(n => n.body ?? '').find(b => b.startsWith(`Remissen till ${r.recipient} är skickad.`))?.split('Referens: ')[1];
  if (!referens) return 'REGISTRERAD';
  return referens.startsWith(SIMULERAD) ? 'SIMULERAD' : 'SKICKAD';
}

export interface Permit {
  id?: string;
  permitType?: string;
  validFrom?: string;
  validUntil?: string;
  conditions?: string;
  status?: string;
}

export interface TillstandLage {
  /** Dag då ansökan bedömdes fullständig; handläggningstiden (tre månader, 17 § FBE) räknas härifrån. */
  fullstandigDatum: string | null;
  /** Förlängd handläggningstid (en gång, tre månader), med skäl. */
  forlangning: { datum: string; text: string } | null;
  /** Föreläggande om komplettering som väntar, med sista datum och om det har passerat. */
  forelaggandeKomplettering: { text: string; sistaDatum: string; passerat: boolean } | null;
  /** Ny anläggning (ingen pågående hantering) eller befintlig anläggning (riktlinjen 3.8). */
  anlaggning: 'NY' | 'BEFINTLIG';
  /** Tillsyn enligt 21 § LBE som inletts parallellt, eller skäl till undantag (befintlig anläggning). */
  koppladTillsyn: { id: string; nummer?: string; status?: string; beslutad?: boolean; protokoll?: boolean; utfall?: string } | null;
  tillsynUndantag: string | null;
  fristDatum: string | null;
  dagarKvar: number | null;
  kompletteringBegard: boolean;
  remisser: Remiss[];
  platsbesok: { bokat: string | null; genomfort: boolean; text?: string; bilagor: Handling[] };
  /** Senaste begäran om komplettering, om den väntar på sökanden. */
  komplettering: { text: string; begard: string } | null;
  /** Senaste kompletteringen från sökanden. */
  kompletteringInkom: string | null;
  /** Bilagans id -> vad den är och var den hör hemma. */
  handlingar: Record<string, { sammanhang: Sammanhang; typ?: string; remissId?: string }>;
  tillagg: AnsokanTillagg | null;
  /** Senaste lämplighetsprövningen per person (partens id). */
  provningar: Record<string, Handelse>;
  beslut: Handelse | null;
  uppfoljning: { avsynKravs: boolean; avsyning: Handelse | null; natev: Handelse | null };
  /** Beslutsdokument per beslut (beslutets id -> dokumentet). */
  beslutsdokument: Record<string, Handling>;
  kraverGranskningVid: string[];
  forslag: Handelse | null;
  senasteGranskning: Handelse | null;
  tillstand: Permit[];
  /** Vad som måste vara klart innan bifall kan beslutas (riktlinjen 3.4.1, 3.7 och 3.9.3). Tom när inget saknas. */
  saknasForBifall: string[];
  beslutad: boolean;
  handelser: Handelse[];
}

const DAG = 24 * 60 * 60 * 1000;
const iso = (d: Date) => d.toISOString().slice(0, 10);
/** Lägg till månader till ett datum (ÅÅÅÅ-MM-DD). */
export const plusManader = (datum: string, n: number) => {
  const d = new Date(`${datum}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return iso(d);
};
/** Ny anläggning när ansökan gäller en ny anläggning; annars pågår hanteringen (riktlinjen 3.8). */
export const arNyAnlaggning = (subtyp?: string) => subtyp === 'NY_ANLAGGNING';

export function lasHandelser(notes: Note[]): Handelse[] {
  const ut: Handelse[] = [];
  for (const n of notes) {
    const forsta = (n.body ?? '').split('\n')[0];
    if (!forsta.startsWith(HANDELSE_MARKOR)) continue;
    try {
      ut.push({ tid: n.created ?? '', ...JSON.parse(forsta.slice(HANDELSE_MARKOR.length)) });
    } catch {
      /* en trasig rad hoppas över */
    }
  }
  return ut.sort((a, b) => a.tid.localeCompare(b.tid));
}

/** Tidslinjens text för en anteckning: den maskinläsbara raden tas bort. */
export const anteckningstext = (body?: string) =>
  (body ?? '').startsWith(HANDELSE_MARKOR) ? (body ?? '').split('\n').slice(1).join('\n') : (body ?? '');

/**
 * Bifall förutsätter att ansökan är fullständig, och för explosiv vara att polisen har yttrat sig. Alla remisser till
 * polisen ska vara besvarade, eftersom en ny remiss kan gälla personer som den förra inte omfattade.
 */
function saknasForBifall(errand: Errand, fullstandig: boolean, remisser: Remiss[]): string[] {
  const polisen = remisser.filter(r => r.instans === 'POLIS');
  const polisenHarSvarat = polisen.length > 0 && polisen.every(r => r.status === 'RESPONDED');
  return [
    ...(fullstandig ? [] : ['bedömning att ansökan är fullständig']),
    ...(errand.typeSlug === 'EXPLOSIV_VARA' && !polisenHarSvarat ? ['polisens yttrande'] : []),
  ];
}

export function raknaLage(errand: Errand, notes: Note[], remisser: Remiss[], tillstand: Permit[], idag = new Date()): TillstandLage {
  const h = lasHandelser(notes);
  const senaste = (typ: HandelseTyp) => [...h].reverse().find(x => x.typ === typ) ?? null;
  const komplettering = senaste('KOMPLETTERING');
  const fullstandig = senaste('FULLSTANDIG');
  const fullstandigGaller = fullstandig && (!komplettering || fullstandig.tid > komplettering.tid) ? fullstandig : null;
  const fullstandigDatum = fullstandigGaller?.datum ?? null;
  // Tre månader från fullständig ansökan, och tre månader till om handläggningstiden har förlängts (17 § FBE).
  const forlangning = fullstandigGaller ? h.filter(x => x.typ === 'FORLANGNING' && x.tid > fullstandigGaller.tid).slice(-1)[0] ?? null : null;
  const frist = fullstandigDatum ? new Date(`${plusManader(fullstandigDatum, forlangning ? 6 : 3)}T00:00:00Z`) : null;
  const forel = senaste('FORELAGGANDE_KOMPLETTERING');
  const tillagg = senaste('ANSOKAN_TILLAGG')?.tillagg ?? null;
  const koppling = senaste('TILLSYN_KOPPLAD');
  const beslutsdokument: Record<string, Handling> = {};
  for (const x of h.filter(y => y.typ === 'BESLUTSDOKUMENT')) if (x.beslutId && x.bilagor?.[0]) beslutsdokument[x.beslutId] = x.bilagor[0];
  const bokat = senaste('PLATSBESOK_BOKAT');
  const genomfort = senaste('PLATSBESOK_GENOMFORT');
  const forslag = senaste('BESLUTSFORSLAG');
  const granskning = senaste('KVALITETSGRANSKNING');
  const forslagAktivt = forslag && (!granskning || forslag.tid > granskning.tid) ? forslag : null;
  const inkom = senaste('KOMPLETTERING_INKOMMEN');
  const handlingsHandelser = h.filter(x => x.typ === 'HANDLINGAR');
  const handlingar: TillstandLage['handlingar'] = {};
  for (const x of handlingsHandelser) {
    // En handling behåller sitt ursprung (till exempel en komplettering) även om den senare skickas med en remiss.
    for (const b of x.bilagor ?? []) {
      if (handlingar[b.id] && x.sammanhang === 'REMISS') continue;
      handlingar[b.id] = { sammanhang: x.sammanhang ?? 'EGEN', typ: x.handlingstyp, remissId: x.remissId };
    }
  }
  const bilagorFor = (s: Sammanhang, remissId?: string) =>
    handlingsHandelser.filter(x => x.sammanhang === s && (!remissId || x.remissId === remissId)).flatMap(x => x.bilagor ?? []);
  const vantarKomplettering = errand.status === 'AWAITING_SUPPLEMENTATION' && komplettering && (!inkom || komplettering.tid > inkom.tid);
  const provningar: Record<string, Handelse> = {};
  for (const x of h.filter(y => y.typ === 'PROVNING')) if (x.personId) provningar[x.personId] = x;
  const beslut = senaste('BESLUT');
  const inkomEfterForel = forel && inkom && inkom.tid > forel.tid;
  return {
    forlangning: forlangning ? { datum: forlangning.tid.slice(0, 10), text: forlangning.text ?? '' } : null,
    forelaggandeKomplettering: forel && !fullstandigGaller && !inkomEfterForel && forel.sistaDatum
      ? { text: forel.text ?? '', sistaDatum: forel.sistaDatum, passerat: forel.sistaDatum < iso(idag) } : null,
    anlaggning: arNyAnlaggning(tillagg?.subtyp) ? 'NY' : 'BEFINTLIG',
    koppladTillsyn: koppling?.tillsynId ? { id: koppling.tillsynId, nummer: koppling.tillsynNummer } : null,
    tillsynUndantag: senaste('TILLSYN_UNDANTAG')?.text ?? null,
    beslutsdokument,
    tillagg,
    provningar,
    beslut,
    uppfoljning: { avsynKravs: !!beslut?.avsynKravs, avsyning: senaste('AVSYNING'), natev: senaste('NATEV') },
    kraverGranskningVid: (Object.keys(UTFALL) as Utfall[]).filter(kraverGranskning),
    komplettering: vantarKomplettering ? { text: komplettering!.text ?? '', begard: komplettering!.tid } : null,
    kompletteringInkom: inkom && (!komplettering || inkom.tid > komplettering.tid) ? inkom.tid : null,
    handlingar,
    fullstandigDatum,
    fristDatum: frist ? iso(frist) : null,
    dagarKvar: frist ? Math.ceil((frist.getTime() - idag.getTime()) / DAG) : null,
    kompletteringBegard: !!komplettering && !fullstandigGaller && errand.status === 'AWAITING_SUPPLEMENTATION',
    remisser: remisser.map(r => ({ ...r, bilagor: bilagorFor('REMISS', r.id), svarBilagor: bilagorFor('REMISSVAR', r.id), utskick: utskickFor(r, notes) })),
    platsbesok: {
      bokat: bokat?.datum ?? null,
      genomfort: !!genomfort && (!bokat || genomfort.tid > bokat.tid),
      text: genomfort?.text,
      bilagor: bilagorFor('PLATSBESOK'),
    },
    forslag: forslagAktivt,
    senasteGranskning: granskning,
    tillstand,
    saknasForBifall: saknasForBifall(errand, !!fullstandigDatum, remisser),
    beslutad: errand.status === 'DECIDED' || errand.status === 'REJECTED',
    handelser: h,
  };
}

export class TillstandService {
  private readonly api = arendetjanst();

  private bas(id: string) {
    return `/${MUNICIPALITY_ID}/${RTJ_NAMESPACE || 'EGENSOTNING'}/errands/${id}`;
  }

  public async remisser(id: string): Promise<Remiss[]> {
    return (await this.api.get<Remiss[]>(`${this.bas(id)}/remisser`)).data ?? [];
  }
  public async tillstand(id: string): Promise<Permit[]> {
    return (await this.api.get<Permit[]>(`${this.bas(id)}/permits`)).data ?? [];
  }
  /** Skicka en remiss. Returnerar remissens id. */
  public async skickaRemiss(id: string, r: Remiss): Promise<string | undefined> {
    const res = await this.api.post<void>(`${this.bas(id)}/remisser`, r);
    return (res.location ?? '').split('/').filter(Boolean).pop();
  }
  /** Ladda upp ett dokument som prototypen skapat (till exempel mottagningsbevis). */
  public async laddaUppPdf(id: string, namn: string, pdf: Buffer): Promise<Handling> {
    return this.laddaUpp(id, { buffer: pdf, originalname: namn, mimetype: 'application/pdf' } as UploadFile);
  }
  /** Ladda upp en bilaga på ärendet. Returnerar bilagans id. */
  public async laddaUpp(id: string, fil: UploadFile): Promise<Handling> {
    const form = new FormData();
    form.append('file', fil.buffer, { filename: fil.originalname, contentType: fil.mimetype });
    const res = await this.api.post<void>(`${this.bas(id)}/attachments`, form, { headers: form.getHeaders(), params: { category: 'OTHER' } });
    return { id: (res.location ?? '').split('/').filter(Boolean).pop() ?? '', namn: fil.originalname };
  }
  public async svaraRemiss(id: string, remissId: string, responseText: string): Promise<void> {
    await this.api.post(`${this.bas(id)}/remisser/${remissId}/response`, { responseText });
  }
  /** Återkalla alla tillstånd på ärendet (20 § LBE). */
  public async aterkallaTillstand(id: string): Promise<void> {
    await this.api.post(`${this.bas(id)}/permits/revoke`, {});
  }
  public async utfarda(id: string, p: Permit): Promise<void> {
    await this.api.post(`${this.bas(id)}/permits`, p);
  }
  public async besluta(id: string, d: Decision): Promise<void> {
    await this.api.post(`${this.bas(id)}/decisions`, d);
  }
  public async status(id: string, status: string): Promise<void> {
    await this.api.patch(`${this.bas(id)}`, { status });
  }
  public async tilldela(id: string, assignedUserId: string): Promise<void> {
    await this.api.patch(`${this.bas(id)}`, { assignedUserId });
  }
  /** Spara ett handläggningssteg som anteckning: maskinläsbar rad och text för tidslinjen. */
  public async handelse(id: string, h: Omit<Handelse, 'tid'>, text: string, author: string): Promise<void> {
    await this.api.post(`${this.bas(id)}/notes`, {
      body: `${HANDELSE_MARKOR}${JSON.stringify(h)}\n${text}`,
      author: author.slice(0, 64),
    });
  }
}
