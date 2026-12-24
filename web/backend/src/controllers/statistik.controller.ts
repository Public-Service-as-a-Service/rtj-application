import { Controller, Get, QueryParams, Req, Res, UseBefore } from 'routing-controllers';
import { Request, Response } from 'express';

import { testHandlaggare } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import { ErrandService, TILLSTAND_TYPER } from '@services/errand.service';
import { raknaLage } from '@services/tillstand.service';
import { lasTillsynshandelser } from '@services/tillsyn.service';
import { AnlaggningService } from '@services/anlaggning.service';
import { FaktureringService } from '@services/fakturering.service';
import { AVSLUTADE } from '@services/arendefunktioner.service';
import { arChef, harSakomrade } from '@services/behorighet.service';
import { Decision, Errand, Note } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Statistik och uppföljning (Nytt i tjänsten), punkt 29, 31, 32 och 33. Måtten är ett antagande byggt på
 * de strukturerade besluten och ska stämmas av mot dagens Power BI-rapport. Underlaget per ärende kan laddas
 * ner som CSV till kommunens statistikverktyg.
 */
const TYPNAMN: Record<string, string> = {
  EGENSOTNING: 'Egen sotning', EXPLOSIV_VARA: 'Explosiv vara', BRANDFARLIG_VARA: 'Brandfarlig vara', TILLSYN: 'Tillsyn', REMISSYTTRANDE: 'Remiss',
  TIPS: 'Tips och bedömning', DOKUMENTATION: 'Dokumentation', ANDRING: 'Ändring', OVERKLAGAN: 'Överklagande',
};
const BESLUT: Record<string, string> = {
  APPROVED: 'Beviljad', REJECTED: 'Avslagen', BIFALL: 'Bifall', BIFALL_MED_VILLKOR: 'Bifall med villkor', AVSLAG: 'Avslag', AVSLAG_MED_FORBUD: 'Avslag med förbud', AVSKRIVS: 'Avskrivs',
  AVSKRIVNING_INGA_BRISTER: 'Avskrivning, inga brister', AVSKRIVNING_ATGARDADE: 'Avskrivning, åtgärdade', AVSKRIVNING_NASTA_TILLSYN: 'Avskrivning, nästa tillsyn',
  FORELAGGANDE: 'Föreläggande', FORBUD: 'Förbud', ATERKALLELSE: 'Återkallelse', AVSKRIVNING_EFTER_UPPFOLJNING: 'Avskrivning efter uppföljning',
  INGEN_ERINRAN: 'Ingen erinran', TILLSTYRKER: 'Tillstyrker', TILLSTYRKER_MED_VILLKOR: 'Tillstyrker med villkor', AVSTYRKER: 'Avstyrker',
  TILLSYN_INLEDS: 'Tillsyn inleds', AVSLUTAS: 'Avslutas', ANDRING_GODKAND: 'Ändring godkänd', ANDRING_AVSLAGEN: 'Ändring avslagen',
};
const DAG = 86400000;
/** Handläggarens namn i stället för inloggningsnamnet. */
const namnFor = (username: string) => {
  const h = testHandlaggare().find(x => x.loginName === username);
  return h ? `${h.givenname} ${h.lastname}` : username;
};
type Rad = { e: Errand; notes: Note[]; decisions: Decision[]; kommun: string; anlaggning?: string };

@Controller()
export class StatistikController {
  private readonly errands = new ErrandService();
  private readonly register = new AnlaggningService();

  private async underlag(req: Request, q: { kommun?: string }): Promise<Rad[]> {
    const u = req.session.user!;
    const sok = await this.errands.findErrands({ size: 500 }).catch(() => ({ errands: [] as Errand[] }));
    const lista = (sok.errands ?? []).filter(e => harSakomrade(e, u.username ?? '', u.groups));
    const rader = await Promise.all(lista.map(async e => {
      const [notes, decisions] = await Promise.all([this.errands.getNotes(e.id!).catch(() => []), this.errands.getDecisions(e.id!).catch(() => [])]);
      const anl = this.register.forArende(e.id!);
      return { e, notes, decisions, kommun: anl?.kommun ?? 'Okänd', anlaggning: anl?.namn };
    }));
    return q.kommun ? rader.filter(r => r.kommun === q.kommun) : rader;
  }

  @Get('/admin/statistik')
  @UseBefore(authMiddleware, adminMiddleware)
  async statistik(@Req() req: Request, @QueryParams() q: { fran?: string; till?: string; kommun?: string }) {
    const idag = new Date().toISOString().slice(0, 10);
    const fran = q.fran || `${idag.slice(0, 4)}-01-01`;
    const till = q.till || idag;
    const iPerioden = (d?: string) => !!d && d.slice(0, 10) >= fran && d.slice(0, 10) <= till;
    const rader = await this.underlag(req, q);

    // Beslut i perioden (överklaganden räknas för sig)
    const beslut = rader.flatMap(r => r.decisions.filter(d => iPerioden(d.created) && !String(d.decisionType ?? '').startsWith('OVERKLAGAN')).map(d => ({ r, d })));
    const beslutstyper: Record<string, number> = {};
    for (const { d } of beslut) {
      const namn = BESLUT[d.decisionType ?? ''] ?? BESLUT[d.value ?? ''] ?? d.decisionType ?? 'Övrigt';
      beslutstyper[namn] = (beslutstyper[namn] ?? 0) + 1;
    }

    // Tillsyner per månad och kommun (efter när tillsynen startades), och tillsyner med föreläggande eller förbud
    const tillsyner = rader.filter(r => r.e.typeSlug === 'TILLSYN' && iPerioden(r.e.created));
    const kommuner = [...new Set(rader.map(r => r.kommun))].sort();
    const manader: Record<string, Record<string, number>> = {};
    for (const r of tillsyner) {
      const m = (r.e.created ?? '').slice(0, 7);
      manader[m] ??= {};
      manader[m][r.kommun] = (manader[m][r.kommun] ?? 0) + 1;
    }
    const medForelaggande = rader.filter(r => r.e.typeSlug === 'TILLSYN' && r.decisions.some(d => ['FORELAGGANDE', 'FORBUD'].includes(d.decisionType ?? '') && iPerioden(d.created))).length;

    // Tillstånd: brandfarlig respektive explosiv vara
    const tillstand = ['BRANDFARLIG_VARA', 'EXPLOSIV_VARA'].map(typ => {
      const t = rader.filter(r => r.e.typeSlug === typ);
      return {
        typ, namn: TYPNAMN[typ],
        inkomna: t.filter(r => iPerioden(r.e.created)).length,
        beviljade: t.filter(r => r.decisions.some(d => ['BIFALL', 'BIFALL_MED_VILLKOR'].includes(d.decisionType ?? '') && iPerioden(d.created))).length,
        avslag: t.filter(r => r.decisions.some(d => ['AVSLAG', 'AVSLAG_MED_FORBUD'].includes(d.decisionType ?? '') && iPerioden(d.created))).length,
        pagaende: t.filter(r => !AVSLUTADE.includes(r.e.status ?? '')).length,
      };
    });

    // Handläggningstiden, tre månader (17 § FBE, punkt 31): andel beslut inom fristen, och öppna ärenden som riskerar att passera
    let inom = 0;
    let utanfor = 0;
    const riskerar: { id: string; errandNumber?: string; title?: string; frist: string; dagarKvar: number; handlaggare?: string }[] = [];
    for (const r of rader.filter(x => TILLSTAND_TYPER[x.e.typeSlug ?? ''])) {
      const l = raknaLage(r.e, r.notes, [], []);
      if (!l.fristDatum) continue;
      const d = r.decisions.find(x => !String(x.decisionType ?? '').startsWith('OVERKLAGAN'));
      if (d?.created && iPerioden(d.created)) {
        if (d.created.slice(0, 10) <= l.fristDatum) inom += 1; else utanfor += 1;
      } else if (!d && !AVSLUTADE.includes(r.e.status ?? '')) {
        const kvar = Math.round((new Date(l.fristDatum).getTime() - new Date(idag).getTime()) / DAG);
        if (kvar <= 21) riskerar.push({ id: r.e.id!, errandNumber: r.e.errandNumber, title: r.e.title, frist: l.fristDatum, dagarKvar: kvar, handlaggare: r.e.assignedUserId ? namnFor(r.e.assignedUserId) : undefined });
      }
    }

    // Chefsvy (punkt 32): per handläggare. Bara chef.
    const chef = arChef(req.session.user?.groups);
    const perHandlaggare = chef ? Object.values(rader.reduce<Record<string, { handlaggare: string; oppna: number; beslut: number; minuter: number; dagar: number[] }>>((acc, r) => {
      const h = r.e.assignedUserId ?? 'Ingen handläggare';
      acc[h] ??= { handlaggare: h, oppna: 0, beslut: 0, minuter: 0, dagar: [] };
      if (!AVSLUTADE.includes(r.e.status ?? '')) acc[h].oppna += 1;
      const b = r.decisions.filter(d => iPerioden(d.created) && !String(d.decisionType ?? '').startsWith('OVERKLAGAN'));
      acc[h].beslut += b.length;
      if (b[0]?.created && r.e.created) acc[h].dagar.push((new Date(b[0].created).getTime() - new Date(r.e.created).getTime()) / DAG);
      for (const x of lasTillsynshandelser(r.notes) as unknown as { typ: string; tid: string; minuter?: number }[]) if (x.typ === 'TID' && iPerioden(x.tid)) acc[h].minuter += Number(x.minuter ?? 0);
      return acc;
    }, {})).filter(x => x.oppna || x.beslut || x.minuter).map(x => ({ handlaggare: namnFor(x.handlaggare), oppna: x.oppna, beslut: x.beslut, timmar: Math.round((x.minuter / 60) * 10) / 10, snittDagar: x.dagar.length ? Math.round(x.dagar.reduce((s, d) => s + d, 0) / x.dagar.length) : null })) : null;

    // Fakturerat per kommun och bolag (punkt 33): godkända och fakturerade underlag med aviseringsdatum i perioden
    const poster = new FaktureringService().poster().filter(p => (p.status === 'INVOICED' || p.status === 'APPROVED') && iPerioden(p.transferDate) && (!q.kommun || p.extraParameters.kommun === q.kommun));
    const summera = (nyckel: (p: typeof poster[number]) => string) => Object.entries(poster.reduce<Record<string, { fakturerat: number; godkant: number }>>((acc, p) => {
      const k = nyckel(p);
      acc[k] ??= { fakturerat: 0, godkant: 0 };
      if (p.status === 'INVOICED') acc[k].fakturerat += p.invoice.totalAmount; else acc[k].godkant += p.invoice.totalAmount;
      return acc;
    }, {})).map(([namn, v]) => ({ namn, ...v })).sort((a, b) => b.fakturerat + b.godkant - (a.fakturerat + a.godkant));

    return {
      period: { fran, till },
      nyckeltal: {
        oppna: rader.filter(r => !AVSLUTADE.includes(r.e.status ?? '')).length,
        inkomna: rader.filter(r => iPerioden(r.e.created)).length,
        beslut: beslut.length,
        andelInom90: inom + utanfor > 0 ? Math.round((inom / (inom + utanfor)) * 100) : null,
        fakturerat: poster.filter(p => p.status === 'INVOICED').reduce((s, p) => s + p.invoice.totalAmount, 0),
      },
      tillsyner: { totalt: tillsyner.length, medForelaggande, kommuner, perManad: Object.entries(manader).sort().map(([manad, k]) => ({ manad, ...k })) },
      tillstand,
      beslutstyper: Object.entries(beslutstyper).map(([namn, antal]) => ({ namn, antal })).sort((a, b) => b.antal - a.antal),
      frist90: { inom, utanfor, riskerar: riskerar.sort((a, b) => a.dagarKvar - b.dagarKvar) },
      perHandlaggare,
      fakturerat: { perKommun: summera(p => p.extraParameters.kommun ?? 'Okänd'), perBolag: summera(p => p.recipient.namn) },
    };
  }

  /** Underlaget per ärende som CSV, till kommunens statistikverktyg. */
  @Get('/admin/statistik/underlag.csv')
  @UseBefore(authMiddleware, adminMiddleware)
  async csv(@Req() req: Request, @Res() res: Response, @QueryParams() q: { kommun?: string }) {
    const rader = await this.underlag(req, q);
    const ut = ['ARENDENUMMER;TYP;STATUS;KOMMUN;ANLAGGNING;INKOM;HANDLAGGARE;BESLUT;BESLUTSDATUM;FRIST_90'];
    for (const r of rader) {
      const d = r.decisions.filter(x => !String(x.decisionType ?? '').startsWith('OVERKLAGAN')).slice(-1)[0];
      const frist = TILLSTAND_TYPER[r.e.typeSlug ?? ''] ? raknaLage(r.e, r.notes, [], []).fristDatum ?? '' : '';
      ut.push([r.e.errandNumber, TYPNAMN[r.e.typeSlug ?? ''] ?? r.e.typeSlug, r.e.status, r.kommun, (r.anlaggning ?? '').replace(/;/g, ','), (r.e.created ?? '').slice(0, 10), r.e.assignedUserId ? namnFor(r.e.assignedUserId) : '',
        d ? BESLUT[d.decisionType ?? ''] ?? BESLUT[d.value ?? ''] ?? d.decisionType : '', (d?.created ?? '').slice(0, 10), frist].join(';'));
    }
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="statistikunderlag.csv"');
    return res.send('\uFEFF' + ut.join('\n'));
  }
}
