import { CITIZEN_PERSONS, MUNICIPALITY_ID, RTJ_NAMESPACE } from '@config';
import { arendetjanst } from '@services/arendetjanst';
import { EngagementService } from './engagement.service';
import { HANDELSE_MARKOR, Handling } from './tillstand.service';
import { Errand, Note } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Tillsyn enligt LSO och LBE (Nytt i tjänsten), enligt specifikationen 5.2.
 *
 * Tillsynen är ett ärende i ärendetjänsten med typen TILLSYN. Protokoll, brister, kommunicering och
 * beslutsunderlag sparas som händelser (anteckningar) i ärendet, på samma sätt som för tillstånden.
 * I den riktiga lösningen blir tillsynen en egen modul med processmodell i ärendetjänsten.
 */
export const TILLSYN_TYP = 'TILLSYN';

export type TillsynUtfall =
  | 'AVSKRIVNING_INGA_BRISTER'
  | 'AVSKRIVNING_ATGARDADE'
  | 'AVSKRIVNING_NASTA_TILLSYN'
  | 'FORELAGGANDE'
  | 'FORBUD'
  | 'ATERKALLELSE';
export const TILLSYNSUTFALL: Record<TillsynUtfall, { text: string; granskas: boolean; uppfoljning: boolean; baraLbe?: boolean }> = {
  AVSKRIVNING_INGA_BRISTER: { text: 'Avskrivning – inga brister', granskas: false, uppfoljning: false },
  AVSKRIVNING_ATGARDADE: { text: 'Avskrivning – bristerna åtgärdade inom kommuniceringsfristen', granskas: false, uppfoljning: false },
  AVSKRIVNING_NASTA_TILLSYN: { text: 'Avskrivning – följs upp vid nästa tillsyn', granskas: false, uppfoljning: false },
  FORELAGGANDE: { text: 'Föreläggande', granskas: true, uppfoljning: true },
  FORBUD: { text: 'Förbud', granskas: true, uppfoljning: true },
  ATERKALLELSE: { text: 'Återkallelse av tillstånd', granskas: true, uppfoljning: false, baraLbe: true },
};

export const SUBTYPER: Record<string, string> = {
  REGELBUNDEN: 'Regelbunden',
  HANDELSEBASERAD: 'Händelsebaserad',
  TEMATILLSYN: 'Tematillsyn',
  VID_ANMALAN_18A: 'Vid anmälan enligt 18 a §',
  UTGANGET_TILLSTAND: 'Utgånget eller återkallat tillstånd',
  // MRF:s riktlinje LBE 3.8.1 och 3.8.3: tillsyn parallellt med tillståndsärendet, och efter brister vid avsyning.
  VID_TILLSTANDSARENDE: 'Regelbunden vid tillståndsärende',
  EFTER_AVSYNING: 'Brister vid avsyning',
};

/**
 * Checklistor. LSO: de fem områdena i MSBFS 2021:8 10 §, med tekniska och organisatoriska punkter.
 * Punkterna är vårt förslag (punkt 16, fråga till verksamheten). LBE: grundläggande kontrollpunkter.
 */
export const CHECKLISTA: Record<'LSO' | 'LBE', { omrade: string; punkter: { id: string; text: string; slag: 'Teknisk' | 'Organisatorisk' }[] }[]> = {
  LSO: [
    { omrade: 'Utrymning', punkter: [
      { id: 'u1', text: 'Utrymningsvägar är fria och tillräckliga', slag: 'Teknisk' },
      { id: 'u2', text: 'Vägledande markering och nödbelysning fungerar', slag: 'Teknisk' },
      { id: 'u3', text: 'Dörrar i utrymningsväg går att öppna utan nyckel', slag: 'Teknisk' },
      { id: 'u4', text: 'Utrymningsplan finns och utrymning övas', slag: 'Organisatorisk' },
    ] },
    { omrade: 'Skydd mot att brand uppstår', punkter: [
      { id: 'b1', text: 'Rutiner för heta arbeten finns och följs', slag: 'Organisatorisk' },
      { id: 'b2', text: 'El- och värmekällor är säkra och placerade rätt', slag: 'Teknisk' },
      { id: 'b3', text: 'Brandfarlig vara förvaras rätt', slag: 'Teknisk' },
    ] },
    { omrade: 'Skydd mot brandspridning inom byggnad', punkter: [
      { id: 'i1', text: 'Brandcellsgränser och branddörrar är intakta och stänger', slag: 'Teknisk' },
      { id: 'i2', text: 'Genomföringar i brandcellsgränser är tätade', slag: 'Teknisk' },
      { id: 'i3', text: 'Brandlarm och sprinkler underhålls och provas', slag: 'Organisatorisk' },
    ] },
    { omrade: 'Skydd mot brandspridning mellan byggnader', punkter: [
      { id: 'm1', text: 'Avstånd eller brandväggar mot närliggande byggnader', slag: 'Teknisk' },
      { id: 'm2', text: 'Inga upplag av brännbart material intill fasad', slag: 'Organisatorisk' },
    ] },
    { omrade: 'Möjlighet till räddningsinsats', punkter: [
      { id: 'r1', text: 'Räddningsfordon kommer fram och kan uppställas', slag: 'Teknisk' },
      { id: 'r2', text: 'Brandposter och stigarledningar fungerar', slag: 'Teknisk' },
      { id: 'r3', text: 'Nyckelskåp och insatsplan finns', slag: 'Organisatorisk' },
      { id: 'r4', text: 'Systematiskt brandskyddsarbete är dokumenterat', slag: 'Organisatorisk' },
    ] },
  ],
  LBE: [
    { omrade: 'Hantering av brandfarliga och explosiva varor', punkter: [
      { id: 'l1', text: 'Föreståndare är utsedd och känd av personalen', slag: 'Organisatorisk' },
      { id: 'l2', text: 'Mängder och förvaring stämmer med tillståndet', slag: 'Teknisk' },
      { id: 'l3', text: 'Skyltning och märkning finns', slag: 'Teknisk' },
      { id: 'l4', text: 'Skyddsavstånd hålls', slag: 'Teknisk' },
      { id: 'l5', text: 'Släckutrustning finns och är kontrollerad', slag: 'Teknisk' },
      { id: 'l6', text: 'Explosionsfarliga områden är klassade och dokumenterade', slag: 'Organisatorisk' },
      { id: 'l7', text: 'Riskutredning och förteckning över varor finns', slag: 'Organisatorisk' },
    ] },
  ],
};

export interface Brist {
  id: string;
  /** Kontrollpunkten bristen kommer från, om den skapades från protokollet. */
  punktId?: string;
  beskrivning: string;
  omrade?: string;
  lagrum?: string;
  bilagor?: Handling[];
  tid: string;
  av?: string;
}
export interface TillsynHandelse {
  typ: string;
  tid: string;
  av?: string;
  avNamn?: string;
  datum?: string;
  text?: string;
  lagar?: string[];
  subtyp?: string;
  anlaggningId?: string;
  punkter?: { id: string; resultat: 'OK' | 'BRIST' | 'EJ_AKTUELLT'; anteckning?: string }[];
  narvarande?: string;
  brist?: Omit<Brist, 'tid'>;
  bristId?: string;
  frist?: string;
  bilagor?: Handling[];
  utfallKod?: TillsynUtfall;
  motivering?: string;
  krav?: { bristId: string; krav: string; atgardstid: string }[];
  godkand?: boolean;
  granskare?: string;
  belopp?: string;
  /** Skälet till att beslutet fattas utan att verksamheten har fått yttra sig (25 § förvaltningslagen). */
  utanKommunicering?: string;
  /** Föreskrifter och allmänna råd som beslutet bygger på, utöver lagen. */
  stod?: string;
  sammanhang?: string;
}

/** Uppföljningen av en brist efter föreläggande eller förbud. */
export interface BristUppfoljning {
  bristId: string;
  krav?: string;
  atgardstid?: string;
  passerad: boolean;
  /** OPPEN: inget inskickat. INSKICKAD: verksamheten har åtgärdat och väntar på bedömning. GODKAND / EJ_GODTAGEN: handläggarens bedömning. */
  lage: 'OPPEN' | 'INSKICKAD' | 'GODKAND' | 'EJ_GODTAGEN';
  atgard?: TillsynHandelse | null;
  bedomning?: TillsynHandelse | null;
}

export interface TillsynLage {
  start: TillsynHandelse | null;
  lagar: string[];
  platsbesok: { bokat: string | null; utanBesok: string | null };
  protokoll: TillsynHandelse | null;
  brister: Brist[];
  kommunicering: TillsynHandelse | null;
  yttranden: TillsynHandelse[];
  forslag: TillsynHandelse | null;
  senasteGranskning: TillsynHandelse | null;
  beslut: TillsynHandelse | null;
  uppfoljning: BristUppfoljning[];
  vitesforslag: TillsynHandelse | null;
  avslut: TillsynHandelse | null;
  kommuniceringPasserad: boolean;
  /** Brister som har lagts till eller ändrats efter den senaste kommuniceringen. */
  okommunicerade: string[];
  /** Vad som hindrar föreläggande, förbud och återkallelse, i klartext. */
  beslutshinder: string | null;
  /** Hur det senaste beslutet nådde verksamheten. */
  utskick: TillsynHandelse | null;
  checklista: typeof CHECKLISTA.LSO;
  utfall: typeof TILLSYNSUTFALL;
}

export function lasTillsynshandelser(notes: Note[]): TillsynHandelse[] {
  const ut: TillsynHandelse[] = [];
  for (const n of notes) {
    const forsta = (n.body ?? '').split('\n')[0];
    if (!forsta.startsWith(HANDELSE_MARKOR)) continue;
    try {
      ut.push({ tid: n.created ?? '', ...JSON.parse(forsta.slice(HANDELSE_MARKOR.length)) });
    } catch {
      /* trasig rad hoppas över */
    }
  }
  return ut.sort((a, b) => a.tid.localeCompare(b.tid));
}

type Kommuniceringslage = Pick<TillsynLage, 'brister' | 'kommunicering' | 'kommuniceringPasserad' | 'okommunicerade'>;
/**
 * Föreläggande, förbud och återkallelse kräver minst en brist, och att verksamheten har fått yttra sig över alla
 * brister under hela fristen (processbeskrivningen LSO 3.7 och riktlinjen LBE 3.8.1).
 */
function beslutshinderFor(l: Kommuniceringslage): string | null {
  if (l.brister.length === 0) return 'Registrera minst en brist innan beslutet';
  if (!l.kommunicering) return 'Kommunicera bristerna med verksamheten innan beslutet';
  if (l.okommunicerade.length > 0) return 'Brister har lagts till eller ändrats efter kommuniceringen. Kommunicera dem innan beslutet';
  if (!l.kommuniceringPasserad) return `Verksamheten kan yttra sig till och med ${l.kommunicering.frist}. Beslutet kan fattas dagen efter`;
  return null;
}
/** Hindret för ett visst utfall. Med ett skäl går det att besluta utan kommunicering, men aldrig utan brister. */
export function hinderForUtfall(lage: TillsynLage, utfall: TillsynUtfall, utanKommunicering?: string): string | null {
  if (!TILLSYNSUTFALL[utfall].granskas) return null;
  return lage.brister.length > 0 && utanKommunicering?.trim() ? null : lage.beslutshinder;
}

const LAGTEXT: Record<'LSO' | 'LBE', string> = {
  LSO: 'Lag (2003:778) om skydd mot olyckor',
  LBE: 'Lag (2010:1011) om brandfarliga och explosiva varor',
};
/** Lagen som en brist hör till, efter kontrollområdet. Okänd när området saknas. */
const lagForBrist = (b: Brist) => (['LSO', 'LBE'] as const).find(l => CHECKLISTA[l].some(o => o.omrade === b.omrade));

/**
 * Lagarna som ett beslut bygger på: de som bristerna hör till, annars alla som tillsynen gäller. Under dem står de
 * föreskrifter och allmänna råd som handläggaren har angett.
 */
export function lagrumFor(utfall: TillsynUtfall | 'VITE', lagar: string[], brister: Brist[], stod?: string): string {
  const alla = (['LSO', 'LBE'] as const).filter(l => lagar.includes(l));
  const krav = utfall === 'VITE' || TILLSYNSUTFALL[utfall].uppfoljning;
  const traffade = brister.map(lagForBrist);
  const valda = krav && brister.length > 0 && !traffade.includes(undefined) ? alla.filter(l => traffade.includes(l)) : alla;
  const paragrafer = (l: 'LSO' | 'LBE') => (l === 'LSO' ? (krav ? '2 kap. 2 § och 5 kap. 2 §' : '2 kap. 2 §') : krav ? '6 och 25 §§' : '21 §');
  const rader = utfall === 'ATERKALLELSE' ? [`${LAGTEXT.LBE}, 20 §`] : valda.map(l => `${LAGTEXT[l]}, ${paragrafer(l)}`);
  if (utfall === 'VITE') rader.push('Lag (1985:206) om viten');
  return [...rader, stod?.trim()].filter(Boolean).join('\n');
}

export function tillsynLage(notes: Note[]): TillsynLage {
  const h = lasTillsynshandelser(notes);
  const senaste = (typ: string) => [...h].reverse().find(x => x.typ === typ) ?? null;
  const start = senaste('TILLSYN_START');
  const lagar = start?.lagar ?? ['LSO'];
  // Brister: senaste versionen per brist, minus borttagna. En brist kan sparas om (till exempel med nytt foto).
  const borttagna = new Map(h.filter(x => x.typ === 'BRIST_BORTTAGEN').map(x => [x.bristId, x.tid]));
  const perId = new Map<string, Brist>();
  for (const x of h.filter(y => y.typ === 'BRIST' && y.brist)) {
    const forsta = perId.get(x.brist!.id);
    perId.set(x.brist!.id, { ...x.brist!, tid: forsta?.tid ?? x.tid });
  }
  const brister = [...perId.values()].filter(b => {
    const bort = borttagna.get(b.id);
    const senast = [...h].reverse().find(y => y.typ === 'BRIST' && y.brist?.id === b.id)?.tid ?? '';
    return !bort || senast > bort;
  });
  const forslag = senaste('BESLUTSFORSLAG');
  const granskning = senaste('KVALITETSGRANSKNING');
  const kommunicering = senaste('KOMMUNICERING');
  const beslut = senaste('BESLUT');
  const idag = new Date().toISOString().slice(0, 10);
  // När bristen fick sin nuvarande lydelse. Ett nytt foto ändrar inte det.
  const lydelse = new Map<string, { text: string; tid: string }>();
  for (const x of h.filter(y => y.typ === 'BRIST' && y.brist)) {
    if (lydelse.get(x.brist!.id)?.text !== x.brist!.beskrivning) lydelse.set(x.brist!.id, { text: x.brist!.beskrivning, tid: x.tid });
  }
  const kommuniceringslage: Kommuniceringslage = {
    brister,
    kommunicering,
    kommuniceringPasserad: !!kommunicering?.frist && kommunicering.frist < idag,
    okommunicerade: kommunicering ? brister.filter(b => (lydelse.get(b.id)?.tid ?? '') > kommunicering.tid).map(b => b.id) : [],
  };
  const uppfoljning: BristUppfoljning[] = (beslut?.krav ?? []).map(k => {
    const atgard = [...h].reverse().find(x => x.typ === 'ATGARD' && x.bristId === k.bristId) ?? null;
    const bedomning = [...h].reverse().find(x => x.typ === 'BRIST_BEDOMD' && x.bristId === k.bristId) ?? null;
    const lage: BristUppfoljning['lage'] = bedomning && (!atgard || bedomning.tid > atgard.tid)
      ? (bedomning.godkand ? 'GODKAND' : 'EJ_GODTAGEN')
      : atgard ? 'INSKICKAD' : 'OPPEN';
    return { bristId: k.bristId, krav: k.krav, atgardstid: k.atgardstid, passerad: lage !== 'GODKAND' && !!k.atgardstid && k.atgardstid < idag, lage, atgard, bedomning };
  });
  return {
    uppfoljning,
    vitesforslag: senaste('VITESFORSLAG'),
    avslut: senaste('AVSLUT'),
    ...kommuniceringslage,
    beslutshinder: beslutshinderFor(kommuniceringslage),
    utskick: senaste('UTSKICK'),
    start,
    lagar,
    platsbesok: { bokat: senaste('PLATSBESOK_BOKAT')?.datum ?? null, utanBesok: senaste('UTAN_PLATSBESOK')?.text ?? null },
    protokoll: senaste('PROTOKOLL'),
    yttranden: h.filter(x => x.typ === 'YTTRANDE'),
    forslag: forslag && (!granskning || forslag.tid > granskning.tid) ? forslag : null,
    senasteGranskning: granskning,
    beslut,
    checklista: lagar.flatMap(l => CHECKLISTA[l as 'LSO' | 'LBE'] ?? []),
    utfall: TILLSYNSUTFALL,
  };
}

/** Frist för kommunicering: två veckor för LSO, tio arbetsdagar för LBE (specifikationen). */
export function kommuniceringsfrist(lagar: string[], fran = new Date()): string {
  const d = new Date(fran);
  if (lagar.includes('LBE')) {
    let kvar = 10;
    while (kvar > 0) {
      d.setDate(d.getDate() + 1);
      if (d.getDay() !== 0 && d.getDay() !== 6) kvar -= 1;
    }
  } else {
    d.setDate(d.getDate() + 14);
  }
  return d.toISOString().slice(0, 10);
}

export class TillsynService {
  private readonly api = arendetjanst();
  private bas() {
    return `/${MUNICIPALITY_ID}/${RTJ_NAMESPACE || 'EGENSOTNING'}/errands`;
  }

  /** Skapa ett ärende av en typ som ärendetjänsten inte har egen modul för (tillsyn, brandskyddskontroll). */
  public async skapaArende(e: Partial<Errand> & { typeSlug: string; title: string }): Promise<string> {
    const res = await this.api.post<void>(this.bas(), { status: 'REGISTERED', ...e });
    const id = (res.location ?? '').split('/').filter(Boolean).pop();
    if (!id) throw new Error('Ärendet skapades men id saknas');
    return id;
  }

  public async laggTillPart(errandId: string, part: Record<string, unknown>) {
    await this.api.post(`${this.bas()}/${errandId}/stakeholders`, part);
  }

  /** E-postadressen till verksamheten. Kommuniceringen och besluten skickas dit. */
  public async sattEpost(errandId: string, epost: string) {
    await this.api.patch(`${this.bas()}/${errandId}`, { applicantEmail: epost });
  }

  public async aterkallaTillstand(errandId: string, permitId: string) {
    await this.api.post(`${this.bas()}/${errandId}/permits/${permitId}/revoke`, {});
  }

  /**
   * Vem som ser tillsynen på Mina sidor: privatpersonen själv, eller i demon den testperson som är
   * firmatecknare för företaget. I den riktiga lösningen styrs det av ombud och behörighet för företaget.
   */
  public async mottagare(part: { typ: 'PERSON' | 'ORG'; idnr: string } | undefined): Promise<string | undefined> {
    if (!part) return undefined;
    const n = part.idnr.replace(/\D/g, '');
    if (part.typ === 'PERSON') return `medborgare-${n}`;
    for (const p of CITIZEN_PERSONS) {
      const eng = await new EngagementService().getEngagements(p.personNumber).catch(() => []);
      if (eng.some(e => (e.organizationNumber ?? '').replace(/\D/g, '') === n)) return `medborgare-${p.personNumber}`;
    }
    return undefined;
  }
}
