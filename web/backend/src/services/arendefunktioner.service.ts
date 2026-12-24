import { Decision, Errand, Note } from '@/data-contracts/rtj-management/data-contracts';
import { anteckningstext, HANDELSE_MARKOR, raknaLage } from './tillstand.service';
import { lasTillsynshandelser, tillsynLage } from './tillsyn.service';
import { FaktureringService } from './fakturering.service';
import { TILLSTAND_TYPER } from './errand.service';

/**
 * Funktioner i alla ärenden (Nytt i tjänsten): svar senast (punkt 15), tidsregistrering med paus under
 * komplettering (sprinten R5), meddelanden med sökanden (punkt 22, R1), ärendelogg (punkt 21) och
 * närmaste frist för arbetskön. Allt räknas fram ur ärendets händelser och statushistorik.
 */
export const AVSLUTADE = ['CLOSED', 'DECIDED', 'REJECTED', 'REVOKED'];
/** Statusar där ärendet väntar på den sökande. Tiden räknas inte som handläggningstid. */
export const VANTAR_PA_SOKANDE = ['AWAITING_SUPPLEMENTATION', 'AWAITING_STATEMENT'];
const DAG = 86400000;

type H = Record<string, unknown> & { typ: string; tid: string; datum?: string; text?: string; minuter?: number; aktivitet?: string; riktning?: 'IN' | 'UT'; bilagor?: { id: string; namn: string }[]; av?: string; avNamn?: string };

export interface Frist { datum: string; text: string }

/** Närmaste frist för ett ärende, utifrån typen och dess händelser. */
export function narmasteFrist(e: Errand, notes: Note[]): Frist | null {
  const h = lasTillsynshandelser(notes) as unknown as H[];
  const kandidater: Frist[] = [];
  const svar = [...h].reverse().find(x => x.typ === 'SVAR_SENAST');
  if (svar?.datum) kandidater.push({ datum: svar.datum, text: 'Svar senast' });
  if (e.typeSlug && TILLSTAND_TYPER[e.typeSlug] && !AVSLUTADE.includes(e.status ?? '')) {
    const l = raknaLage(e, notes, [], []);
    if (l.fristDatum) kandidater.push({ datum: l.fristDatum, text: 'Beslut senast (tre månader)' });
  }
  if (e.typeSlug === 'REMISSYTTRANDE') {
    const s = [...h].reverse().find(x => x.typ === 'REMISS_START') as (H & { svarSenast?: string }) | undefined;
    if (s?.svarSenast) kandidater.push({ datum: s.svarSenast, text: 'Yttrande senast' });
  }
  if (e.typeSlug === 'TILLSYN') {
    const t = tillsynLage(notes);
    if (e.status === 'AWAITING_STATEMENT' && t.kommunicering?.frist) kandidater.push({ datum: t.kommunicering.frist, text: 'Kommuniceringsfrist' });
    for (const u of t.uppfoljning.filter(x => x.lage !== 'GODKAND' && x.atgardstid)) kandidater.push({ datum: u.atgardstid!, text: 'Åtgärdstid' });
  }
  return kandidater.sort((a, b) => a.datum.localeCompare(b.datum))[0] ?? null;
}

export interface Arendefunktioner {
  svarSenast: string | null;
  tid: { poster: { tid: string; datum?: string; minuter: number; aktivitet?: string; avNamn?: string }[]; totaltMinuter: number; handlaggningsdagar: number; vantedagar: number } | null;
  meddelanden: { tid: string; riktning: 'IN' | 'UT'; text: string; avNamn?: string; bilagor: { id: string; namn: string }[]; sparade: string[] }[];
  logg: { tid: string; vem: string; vad: string }[] | null;
  frist: Frist | null;
  ny: boolean;
  /** Den sökande kan lägga till bilagor tills en handläggare har tagit ärendet (sprinten I7). */
  kanLaggaTillBilagor: boolean;
  /** Förslag om återkallelse från bevakningen, som väntar på handläggarens beslut (R6). */
  aterkallelseForslag: { orsak: string; tid: string } | null;
  /** Debiteringen är klar för avslut: godkänt underlag eller motivering till att ärendet inte debiteras (punkt 24). */
  debiteringKlar: boolean;
}

export function arendefunktioner(e: Errand, notes: Note[], statusHistory: { toStatus?: string; changedAt?: string; changedBy?: string }[], decisions: Decision[], forHandlaggare: boolean): Arendefunktioner {
  const h = lasTillsynshandelser(notes) as unknown as H[];
  const svar = [...h].reverse().find(x => x.typ === 'SVAR_SENAST');
  // Sparade bilagor: bilagor i meddelanden som handläggaren har sparat som handlingar i ärendet.
  const sparade = new Set(h.filter(x => x.typ === 'HANDLINGAR').flatMap(x => (x.bilagor ?? []).map(b => b.id)));
  const meddelanden = h.filter(x => x.typ === 'MEDDELANDE').map(x => ({
    tid: x.tid, riktning: x.riktning ?? 'UT', text: x.text ?? '', avNamn: forHandlaggare ? x.avNamn : x.riktning === 'UT' ? 'Räddningstjänsten' : undefined,
    bilagor: x.bilagor ?? [], sparade: (x.bilagor ?? []).filter(b => sparade.has(b.id)).map(b => b.id),
  }));
  let tid: Arendefunktioner['tid'] = null;
  let logg: Arendefunktioner['logg'] = null;
  if (forHandlaggare) {
    const poster = h.filter(x => x.typ === 'TID').map(x => ({ tid: x.tid, datum: x.datum, minuter: Number(x.minuter ?? 0), aktivitet: x.aktivitet, avNamn: x.avNamn }));
    // Handläggningstid i kalenderdagar, med paus när ärendet väntar på den sökande (R5).
    const start = new Date(e.created ?? Date.now()).getTime();
    const slut = AVSLUTADE.includes(e.status ?? '') ? new Date(e.modified ?? Date.now()).getTime() : Date.now();
    const byten = [...statusHistory].filter(s => s.changedAt).sort((a, b) => (a.changedAt ?? '').localeCompare(b.changedAt ?? ''));
    let vantan = 0;
    for (let i = 0; i < byten.length; i++) {
      if (!VANTAR_PA_SOKANDE.includes(byten[i].toStatus ?? '')) continue;
      const fran = new Date(byten[i].changedAt!).getTime();
      const till = byten[i + 1]?.changedAt ? new Date(byten[i + 1].changedAt!).getTime() : slut;
      vantan += Math.max(0, till - fran);
    }
    tid = { poster, totaltMinuter: poster.reduce((s, p) => s + p.minuter, 0), handlaggningsdagar: Math.max(0, Math.round((slut - start - vantan) / DAG)), vantedagar: Math.round(vantan / DAG) };
    logg = [
      { tid: e.created ?? '', vem: e.reporterUserId?.startsWith('medborgare-') ? 'Sökande' : 'Räddningstjänsten', vad: 'Ärendet registrerades' },
      ...statusHistory.map(s => ({ tid: s.changedAt ?? '', vem: s.changedBy ?? 'Systemet', vad: `Status ändrad till ${s.toStatus}` })),
      ...decisions.map(d => ({ tid: d.created ?? '', vem: d.createdBy ?? '', vad: `Beslut: ${d.decisionType ?? d.value ?? ''}` })),
      ...notes.map(n => ({ tid: n.created ?? '', vem: n.author ?? '', vad: anteckningstext(n.body).split('\n')[0].slice(0, 200) })),
    ].filter(x => x.tid).sort((a, b) => b.tid.localeCompare(a.tid));
  }
  return {
    svarSenast: svar?.datum ?? null,
    tid,
    meddelanden,
    logg,
    frist: forHandlaggare ? narmasteFrist(e, notes) : null,
    ny: !e.assignedUserId && !AVSLUTADE.includes(e.status ?? ''),
    debiteringKlar: new FaktureringService().klarForAvslut(e.id ?? ''),
    kanLaggaTillBilagor: ['EGENSOTNING', 'EXPLOSIV_VARA', 'BRANDFARLIG_VARA'].includes(e.typeSlug ?? '') && !e.assignedUserId && !AVSLUTADE.includes(e.status ?? ''),
    aterkallelseForslag: (() => {
      const f = [...h].reverse().find(x => x.typ === 'ATERKALLELSE_FORSLAG');
      const b = [...h].reverse().find(x => x.typ === 'ATERKALLELSE_BESLUT');
      return forHandlaggare && f && (!b || b.tid < f.tid) ? { orsak: f.text ?? '', tid: f.tid } : null;
    })(),
  };
}

export { HANDELSE_MARKOR };
