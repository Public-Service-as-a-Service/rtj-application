import { Body, Controller, Delete, Get, Param, Post, Put, QueryParams, Req, Res, UseBefore } from 'routing-controllers';
import { Request, Response } from 'express';
import ExcelJS from 'exceljs';

import { API_BASE_URL, appMode, MUNICIPALITY_ID } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { arChef as harChefsgrupp } from '@services/behorighet.service';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, TILLSTAND_TYPER } from '@services/errand.service';
import { TillstandService } from '@services/tillstand.service';
import { Anlaggning, AnlaggningService, BILAGAN, frist, partLage, PARTROLLER, tillsynsklass } from '@services/anlaggning.service';
import { logger } from '@utils/logger';
import { Errand } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Anläggningsregistret och kundbilden (Nytt i tjänsten). Följer specifikationen avsnitt 6 och
 * gapanalysen punkt 1–7, 27 och 28. Lantmäteriet och bolagsdata hämtas från gatewayen (simulerat i demon).
 */
const nuvarande = (a: Anlaggning, roll: string) => a.parter.filter(p => p.roll === roll && partLage(p) === 'NUVARANDE');
const grundText = (a: Anlaggning) =>
  [...a.grund.bilaga.map(n => `Bilagan p. ${n}: ${BILAGAN[n]}`), a.grund.lokal ? `Lokalt identifierad: ${a.grund.lokal}` : '', a.grund.farlig ? `Farlig verksamhet, 2 kap. 4 § LSO (${a.grund.farlig})` : '']
    .filter(Boolean)
    .join('; ');

/** En rad i registerlistan och exporten (specifikationen 6.3). */
function rad(a: Anlaggning) {
  const f = frist(a);
  const nr = nuvarande(a, 'NYTTJANDERATTSHAVARE')[0];
  return {
    id: a.id,
    namn: a.namn,
    tidigareNamn: a.tidigareNamn.map(t => t.namn),
    typ: a.typ,
    adress: a.adress,
    fastighet: a.fastigheter.map(x => x.beteckning).join(', '),
    kommun: a.kommun,
    lagar: a.lagar,
    klass: tillsynsklass(a),
    grund: grundText(a),
    nyttjanderattshavare: nr?.namn ?? '',
    orgnr: nr?.idnr ?? '',
    fastighetsagare: nuvarande(a, 'FASTIGHETSAGARE').map(p => p.namn).join(', '),
    senasteTillsyn: a.senasteTillsyn,
    frist: f.text,
    skal: f.skal,
    nastaTillsyn: f.nasta,
    passerad: f.passerad,
    status: a.status,
  };
}

/** Användaren är chef: får radera anläggningar och ändra tillsynsintervall. */
const arChef = (req: Request) => harChefsgrupp(req.session.user?.groups);

@Controller()
export class AnlaggningController {
  private readonly register = new AnlaggningService();
  private readonly errands = new ErrandService();

  private namn(req: Request) {
    return (req.session.user?.name ?? req.session.user?.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '');
  }

  @Get('/admin/anlaggningar')
  @UseBefore(authMiddleware, adminMiddleware)
  async lista(@QueryParams() q: { q?: string; kommun?: string; lag?: string; klass?: string; typ?: string; status?: string }) {
    const alla = this.register.lista({ status: q.status });
    const traffar = this.register.lista(q).map(rad);
    return {
      anlaggningar: traffar,
      antalPerKlass: ['A', 'B', 'Ej angiven'].map(k => ({ klass: k, antal: traffar.filter(r => r.klass === k).length })),
      kommuner: [...new Set(alla.map(a => a.kommun))].sort(),
      typer: this.register.typer(),
      chef: false,
    };
  }

  /** Excel-export med specifikationens kolumner, för det aktuella urvalet (punkt 3). */
  @Get('/admin/anlaggningar/export')
  @UseBefore(authMiddleware, adminMiddleware)
  async exportera(@QueryParams() q: { q?: string; kommun?: string; lag?: string; klass?: string; typ?: string }, @Res() res: Response) {
    const rader = this.register.lista(q).map(rad);
    const bok = new ExcelJS.Workbook();
    const blad = bok.addWorksheet('Anläggningsregister');
    blad.columns = [
      { header: 'Anläggning', key: 'namn', width: 34 }, { header: 'Typ', key: 'typ', width: 26 }, { header: 'Adress', key: 'adress', width: 34 },
      { header: 'Fastighet', key: 'fastighet', width: 26 }, { header: 'Kommun', key: 'kommun', width: 12 }, { header: 'Lag', key: 'lag', width: 10 },
      { header: 'Tillsynsklass', key: 'klass', width: 12 }, { header: 'Grund för tillsyn', key: 'grund', width: 60 },
      { header: 'Nyttjanderättshavare', key: 'nyttjanderattshavare', width: 34 }, { header: 'Org.nummer', key: 'orgnr', width: 14 },
      { header: 'Fastighetsägare', key: 'fastighetsagare', width: 30 }, { header: 'Senaste tillsyn', key: 'senasteTillsyn', width: 16 },
      { header: 'Tillsynsfrist', key: 'frist', width: 14 }, { header: 'Skäl för tillsynsfristen', key: 'skal', width: 50 },
    ];
    blad.getRow(1).font = { bold: true };
    for (const r of rader) blad.addRow({ ...r, lag: r.lagar.join(', '), senasteTillsyn: r.senasteTillsyn ?? 'Ingen tillsyn gjord' });
    const sum = bok.addWorksheet('Antal');
    sum.addRow(['Uppgift', 'Antal']).font = { bold: true };
    for (const k of ['A', 'B', 'Ej angiven']) sum.addRow([k === 'A' ? 'Tillsynsklass A (objekt enligt bilagan)' : k === 'B' ? 'Tillsynsklass B' : 'Ej angiven', rader.filter(r => r.klass === k).length]);
    sum.addRow(['Totalt', rader.length]);
    const buf = await bok.xlsx.writeBuffer();
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="Anlaggningsregister ${new Date().toISOString().slice(0, 10)}.xlsx"`);
    res.send(Buffer.from(buf as ArrayBuffer));
    return res;
  }

  @Get('/admin/verksamhetstyper')
  @UseBefore(authMiddleware, adminMiddleware)
  async typer(@Req() req: Request) {
    return { typer: this.register.typer(), chef: arChef(req) };
  }

  /** Ändra tillsynsintervall för en verksamhetstyp i ett svep (punkt 6). Bara chef. */
  @Put('/admin/verksamhetstyper/:namn')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async andraTyp(@Param('namn') namn: string, @Req() req: Request, @Body() body: { intervall?: number | null }) {
    if (!arChef(req)) throw new HttpException(403, 'Bara chef kan ändra tillsynsintervall');
    const iv = body?.intervall;
    if (iv !== null && (typeof iv !== 'number' || iv < 1 || iv > 10)) throw new HttpException(400, 'Intervallet ska vara 1–10 år eller Ingen tillsyn');
    const antal = this.register.andraIntervall(namn, iv, this.namn(req));
    return { ok: true, antal };
  }

  @Get('/admin/anlaggningar/:id')
  @UseBefore(authMiddleware, adminMiddleware)
  async hamta(@Param('id') id: string, @Req() req: Request) {
    const a = this.register.hamta(id);
    if (!a) throw new HttpException(404, 'Anläggningen finns inte');
    // Ärenden på anläggningen, och tillstånd från dess tillståndsärenden
    const arenden = (await Promise.all(a.arendeIds.map(eid => this.errands.getErrand(eid).catch(() => null)))).filter((e): e is Errand => !!e);
    const tjanst = new TillstandService();
    const tillstand = (
      await Promise.all(arenden.filter(e => e.typeSlug && TILLSTAND_TYPER[e.typeSlug]).map(async e => (await tjanst.tillstand(e.id!).catch(() => [])).map(p => ({ ...p, errandId: e.id, errandNumber: e.errandNumber, typeSlug: e.typeSlug }))))
    ).flat();
    return {
      ...a,
      klass: tillsynsklass(a),
      grundText: grundText(a),
      frist: frist(a),
      parter: a.parter.map(p => ({ ...p, lage: partLage(p), rollText: PARTROLLER[p.roll]?.text ?? p.roll })),
      arenden: arenden.map(e => ({ id: e.id, errandNumber: e.errandNumber, title: e.title, typeSlug: e.typeSlug, status: e.status, created: e.created })),
      tillstand,
      pagaendeAndringar: arenden.filter(e => e.typeSlug === 'ANDRING' && e.status !== 'CLOSED').map(e => ({ id: e.id, errandNumber: e.errandNumber, title: e.title })),
      bilagan: BILAGAN,
      chef: arChef(req),
    };
  }

  /** Makulera, markera att verksamheten upphört eller återöppna (punkt 5). Kräver motivering. */
  @Post('/admin/anlaggningar/:id/status')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async status(@Param('id') id: string, @Req() req: Request, @Body() body: { status?: 'AKTIV' | 'MAKULERAD' | 'UPPHORD'; motivering?: string; nyttNamn?: string }) {
    if (!body?.status || !['AKTIV', 'MAKULERAD', 'UPPHORD'].includes(body.status)) throw new HttpException(400, 'Okänd status');
    const motivering = (body.motivering ?? '').trim();
    if (!motivering) throw new HttpException(400, 'Motivering saknas');
    try {
      this.register.status(id, body.status, this.namn(req), motivering, body.nyttNamn?.trim() || undefined);
    } catch (e) {
      throw new HttpException(404, (e as Error).message);
    }
    return { ok: true };
  }

  /** Radera kräver särskild behörighet (chef) och att inga ärenden är kopplade (punkt 5). */
  @Delete('/admin/anlaggningar/:id')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async radera(@Param('id') id: string, @Req() req: Request) {
    if (!arChef(req)) throw new HttpException(403, 'Bara chef kan radera anläggningar');
    try {
      this.register.radera(id);
    } catch (e) {
      throw new HttpException(409, (e as Error).message);
    }
    return { ok: true };
  }

  /** Sök fastighet hos Lantmäteriet på beteckning eller adress (simulerat i demon). */
  @Get('/admin/fastigheter/sok')
  @UseBefore(authMiddleware, adminMiddleware)
  async sokFastighet(@QueryParams() q: { q?: string }) {
    if (!q.q?.trim()) return [];
    const r = await fetch(`${API_BASE_URL}/lantmateriet/referens/fritext?beteckning=${encodeURIComponent(q.q.trim())}&status=gallande&maxHits=10`).catch(() => null);
    return r?.ok ? r.json() : [];
  }

  /** Jämför lagfarna ägare hos Lantmäteriet med anläggningens fastighetsägare (simulerat i demon). */
  @Get('/admin/anlaggningar/:id/lagfarna-agare')
  @UseBefore(authMiddleware, adminMiddleware)
  async lagfarna(@Param('id') id: string) {
    const a = this.register.hamta(id);
    if (!a) throw new HttpException(404, 'Anläggningen finns inte');
    const iRegistret = nuvarande(a, 'FASTIGHETSAGARE');
    return Promise.all(
      a.fastigheter.map(async f => {
        const r = await fetch(`${API_BASE_URL}/lantmateriet/agare?beteckning=${encodeURIComponent(f.beteckning)}`).catch(() => null);
        const lagfarna: { namn: string; idnr: string }[] = r?.ok ? await r.json() : [];
        const norm = (s: string) => s.replace(/\D/g, '');
        return {
          beteckning: f.beteckning,
          lagfarna,
          iRegistret: iRegistret.map(p => ({ namn: p.namn, idnr: p.idnr })),
          stammer: lagfarna.length > 0 && lagfarna.every(l => iRegistret.some(p => norm(p.idnr) === norm(l.idnr))) && iRegistret.every(p => lagfarna.some(l => norm(l.idnr) === norm(p.idnr))),
        };
      }),
    );
  }

  /** Organisationsvy: bolagsdata, roller och anläggningar, nuvarande och tidigare (specifikationen). */
  @Get('/admin/organisationer/:idnr')
  @UseBefore(authMiddleware, adminMiddleware)
  async organisation(@Param('idnr') idnr: string) {
    const norm = idnr.replace(/\D/g, '');
    const r = await fetch(`${API_BASE_URL}/legalentity/2.0/${MUNICIPALITY_ID}/${norm}`).catch(() => null);
    const bolag = r?.ok ? await r.json() : null;
    const anlaggningar = this.register.forPart(norm).map(a => ({
      id: a.id,
      namn: a.namn,
      typ: a.typ,
      kommun: a.kommun,
      status: a.status,
      roller: a.parter.filter(p => p.idnr.replace(/\D/g, '') === norm).map(p => ({ roll: PARTROLLER[p.roll]?.text ?? p.roll, fran: p.fran, till: p.till, lage: partLage(p) })),
    }));
    const namn = bolag?.name ?? this.register.forPart(norm)[0]?.parter.find(p => p.idnr.replace(/\D/g, '') === norm)?.namn ?? idnr;
    return { idnr, namn, bolag, anlaggningar };
  }

  /** Börja om med registrets startdata inför en ny demo. Bara chef. */
  @Post('/admin/anlaggningar/aterstall')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async aterstall(@Req() req: Request) {
    if (appMode() !== 'demo') throw new HttpException(403, 'Registret kan bara återställas i utvecklingsmiljön');
    if (!arChef(req)) throw new HttpException(403, 'Bara chef kan återställa registret');
    this.register.aterstall();
    logger.info(`Anläggningsregistret återställt av ${this.namn(req)}`);
    return { ok: true };
  }
}
