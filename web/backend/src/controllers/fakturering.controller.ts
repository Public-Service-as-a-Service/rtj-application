import { Body, Controller, Delete, Get, Param, Post, Put, QueryParams, Req, Res, UseBefore } from 'routing-controllers';
import { Request, Response } from 'express';

import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService } from '@services/errand.service';
import { TillstandService } from '@services/tillstand.service';
import { FaktureringService, Kontering, Mottagare, tjanster } from '@services/fakturering.service';
import { arChef } from '@services/behorighet.service';
import { forbund } from '@/config/forbund';
import { FAKTURERBARA } from '@/config/verksamhet';

/**
 * Fakturering (Nytt i tjänsten), byggd efter MEX-drakens fakturering: fakturaunderlag per ärende med
 * mottagare, tjänster, kontering och specifikationer, godkännande, översikt och underlag till Raindance.
 */
type Formular = {
  mottagare?: Mottagare;
  rader?: { tjanstId: string; antal: number; aPris?: number; beskrivning?: string; utokad?: string[]; kontering?: Partial<Kontering> }[];
  varReferens?: string; kundensReferens?: string; aviseringsdatum?: string; avitext?: string;
};
const idag = () => new Date().toISOString().slice(0, 10);

@Controller()
export class FaktureringController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly f = new FaktureringService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, ''), groups: u.groups };
  }
  /** Samma regler som MEX-draken: mottagare med adress, minst en tjänst, vår referens, aviseringsdatum och avitext. */
  private kontrollera(b: Formular, typeSlug: string) {
    const fel = (m: string) => { throw new HttpException(400, m); };
    const m = b?.mottagare;
    if (!m?.namn?.trim()) fel('Välj fakturamottagare');
    if (!m!.addressDetails?.street?.trim() || !m!.addressDetails?.postalCode?.trim() || !m!.addressDetails?.city?.trim()) fel('Fakturamottagaren behöver gatuadress, postnummer och ort');
    if (!(b.rader ?? []).length) fel('Lägg till minst en tjänst');
    for (const r of b.rader!) {
      const t = tjanster().find(x => x.id === r.tjanstId);
      if (!t || !t.arendetyper.includes(typeSlug)) fel('Välj en tjänst som hör till ärendetypen');
      if (!(Number(r.antal) > 0)) fel(`Ange antal för ${t!.namn}`);
      if (!t!.fastPris && !(Number(r.aPris ?? t!.aPris) >= 0)) fel(`Ange pris för ${t!.namn}`);
    }
    if (!b.varReferens?.trim()) fel('Ange vår referens');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b.aviseringsdatum ?? '')) fel('Ange aviseringsdatum');
    if (!b.avitext?.trim()) fel('Ange avitext: vad fakturan avser och vilken period den gäller');
  }
  private async arende(id: string) {
    const e = await this.errands.getErrand(id);
    if (!FAKTURERBARA.includes(e.typeSlug ?? '')) throw new HttpException(400, 'Ärendetypen faktureras inte');
    return e;
  }
  /** I prototypen faktureras ärendet efter beslutet, så att besluten kan testas utan fakturering. */
  private async beslutat(id: string) {
    const d = (await this.errands.getDecisions(id).catch(() => [])).filter(x => !String(x.decisionType ?? '').startsWith('OVERKLAGAN'));
    return d.length > 0;
  }
  private async logga(errandId: string, text: string, av: string) {
    await this.arenden.handelse(errandId, { typ: 'FAKTURERING' as never, text } as never, text, av).catch(() => undefined);
  }

  @Get('/admin/errands/:id/fakturering')
  @UseBefore(authMiddleware, adminMiddleware)
  async forArende(@Param('id') id: string) {
    const e = await this.arende(id);
    const sh = await this.errands.getStakeholders(id).catch(() => []);
    const s = sh.find(x => x.role === 'APPLICANT');
    const sokande = s ? { namn: s.organizationName ?? [s.firstName, s.lastName].filter(Boolean).join(' '), idnr: s.externalId } : undefined;
    return {
      poster: this.f.poster(id),
      mottagare: await this.f.mottagare(e, sokande),
      via: (forbund().fakturering.via ?? []).map(v => ({ part: v.part, namn: v.kortnamn })),
      tjanster: tjanster().filter(t => t.arendetyper.includes(e.typeSlug ?? '')),
      ingenDebitering: this.f.ingenDebitering(id),
      klar: this.f.klarForAvslut(id),
      beslutat: await this.beslutat(id),
    };
  }

  @Post('/admin/errands/:id/fakturor')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async skapa(@Param('id') id: string, @Req() req: Request, @Body() b: Formular) {
    const e = await this.arende(id);
    if (!(await this.beslutat(id))) throw new HttpException(409, 'Fakturering blir möjlig när beslutet är fattat');
    this.kontrollera(b, e.typeSlug ?? '');
    const u = this.user(req);
    const p = this.f.spara(this.f.bygg(e, b as Required<Formular>, u.namn));
    await this.logga(id, `Fakturaunderlag skapat: ${p.invoice.totalAmount.toLocaleString('sv-SE')} kr till ${p.recipient.namn}.`, u.namn);
    return p;
  }

  /** Redigera: ett nytt underlag, eller ett godkänt till dagen före aviseringsdatumet (blir då Ny igen). */
  @Put('/admin/fakturor/:fid')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async redigera(@Param('fid') fid: string, @Req() req: Request, @Body() b: Formular) {
    const p = this.f.hamta(fid);
    if (!p) throw new HttpException(404, 'Fakturaunderlaget finns inte');
    if (!(p.status === 'NEW' || (p.status === 'APPROVED' && idag() < p.transferDate))) throw new HttpException(409, 'Underlaget kan inte ändras längre. Det kan ändras till dagen före aviseringsdatumet.');
    const e = await this.errands.getErrand(p.extraParameters.errandId);
    this.kontrollera(b, e.typeSlug ?? '');
    const u = this.user(req);
    const ny = this.f.spara(this.f.bygg(e, b as Required<Formular>, u.namn, p));
    await this.logga(e.id!, `Fakturaunderlag ändrat${p.status === 'APPROVED' ? ' och behöver godkännas igen' : ''}: ${ny.invoice.totalAmount.toLocaleString('sv-SE')} kr.`, u.namn);
    return ny;
  }

  @Delete('/admin/fakturor/:fid')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async taBort(@Param('fid') fid: string, @Req() req: Request) {
    const p = this.f.hamta(fid);
    if (!p) throw new HttpException(404, 'Fakturaunderlaget finns inte');
    if (p.status !== 'NEW') throw new HttpException(409, 'Bara nya underlag kan tas bort');
    this.f.taBort(fid);
    await this.logga(p.extraParameters.errandId, 'Fakturaunderlag borttaget.', this.user(req).namn);
    return { ok: true };
  }

  @Post('/admin/fakturor/:fid/godkann')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async godkann(@Param('fid') fid: string, @Req() req: Request) {
    const p = this.f.hamta(fid);
    if (!p) throw new HttpException(404, 'Fakturaunderlaget finns inte');
    if (p.status !== 'NEW') throw new HttpException(409, 'Bara nya underlag kan godkännas');
    const u = this.user(req);
    p.status = 'APPROVED';
    p.approvedBy = u.namn;
    p.approved = new Date().toISOString();
    p.modified = p.approved;
    this.f.spara(p);
    await this.logga(p.extraParameters.errandId, `Fakturaunderlag godkänt av ${u.namn}: ${p.invoice.totalAmount.toLocaleString('sv-SE')} kr, avisering ${p.transferDate}.`, u.namn);
    return p;
  }

  /** Chefen avslår ett underlag i översikten, med motivering. */
  @Post('/admin/fakturor/:fid/avsla')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async avsla(@Param('fid') fid: string, @Req() req: Request, @Body() b: { motivering?: string }) {
    const u = this.user(req);
    if (!arChef(u.groups)) throw new HttpException(403, 'Bara chef kan avslå fakturaunderlag');
    const p = this.f.hamta(fid);
    if (!p) throw new HttpException(404, 'Fakturaunderlaget finns inte');
    if (p.status === 'INVOICED') throw new HttpException(409, 'Underlaget är redan fakturerat');
    if (!b?.motivering?.trim()) throw new HttpException(400, 'Motivering saknas');
    p.status = 'REJECTED';
    p.rejectionReason = b.motivering.trim();
    p.modified = new Date().toISOString();
    this.f.spara(p);
    await this.logga(p.extraParameters.errandId, `Fakturaunderlag avslaget av ${u.namn}: ${p.rejectionReason}`, u.namn);
    return p;
  }

  /** Ärendet debiteras inte, med motivering (punkt 24). Tom motivering tar bort markeringen. */
  @Post('/admin/errands/:id/ingen-debitering')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async ingenDebitering(@Param('id') id: string, @Req() req: Request, @Body() b: { motivering?: string | null }) {
    await this.arende(id);
    if (!(await this.beslutat(id))) throw new HttpException(409, 'Fakturering blir möjlig när beslutet är fattat');
    const u = this.user(req);
    const m = (b?.motivering ?? '').trim();
    this.f.sattIngenDebitering(id, m || null, u.namn);
    await this.logga(id, m ? `Ärendet debiteras inte: ${m}` : 'Markeringen att ärendet inte debiteras är borttagen.', u.namn);
    return { ok: true };
  }

  /** Översikt över alla fakturaunderlag, med filter och summor. */
  @Get('/admin/fakturering')
  @UseBefore(authMiddleware, adminMiddleware)
  async oversikt(@QueryParams() q: { status?: string; kommun?: string; manad?: string }) {
    let p = this.f.poster();
    if (q.status) p = p.filter(x => x.status === q.status);
    if (q.kommun) p = p.filter(x => x.extraParameters.kommun === q.kommun);
    if (q.manad) p = p.filter(x => x.transferDate.startsWith(q.manad!));
    const summa = (s: string) => p.filter(x => x.status === s).reduce((t, x) => t + x.invoice.totalAmount, 0);
    return {
      poster: [...p].sort((a, b) => b.modified.localeCompare(a.modified)),
      summor: { NEW: summa('NEW'), APPROVED: summa('APPROVED'), INVOICED: summa('INVOICED'), REJECTED: summa('REJECTED') },
      batcher: this.f.batcher(),
    };
  }

  /** Underlag till Raindance (punkt 25, simulerat): godkända underlag blir en fil och markeras som fakturerade. */
  @Post('/admin/fakturering/raindance')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async raindance(@Req() req: Request, @Body() b: { tom?: string }) {
    const u = this.user(req);
    if (!arChef(u.groups)) throw new HttpException(403, 'Bara chef kan skapa underlag till Raindance');
    const batch = this.f.skapaRaindance(u.namn, b?.tom || undefined);
    if (!batch) throw new HttpException(409, 'Det finns inga godkända underlag att skicka');
    for (const pid of batch.poster) {
      const p = this.f.hamta(pid)!;
      await this.logga(p.extraParameters.errandId, `Fakturerat: underlaget skickat till Raindance i ${batch.id} (simulerat).`, u.namn);
    }
    const { innehall: _i, ...ut } = batch;
    return ut;
  }

  @Get('/admin/fakturering/raindance/:bid/fil')
  @UseBefore(authMiddleware, adminMiddleware)
  async raindanceFil(@Param('bid') bid: string, @Res() res: Response) {
    const b = this.f.batch(bid);
    if (!b) throw new HttpException(404, 'Underlaget finns inte');
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${b.id}.csv"`);
    return res.send('\uFEFF' + b.innehall);
  }
}
