import { Body, Controller, Get, Param, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';
import multer from 'multer';

import { API_BASE_URL } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, UploadFile } from '@services/errand.service';
import { TemplatingService } from '@services/templating.service';
import { Handling, TillstandService } from '@services/tillstand.service';
import { AnlaggningService } from '@services/anlaggning.service';
import { lasTillsynshandelser, TillsynService } from '@services/tillsyn.service';
import { TillsynController } from '@controllers/tillsyn.controller';
import { logger } from '@utils/logger';

/**
 * Remissyttrande, tips och dokumentation (Nytt i tjänsten), specifikationen 5.3–5.4 och gapanalysen
 * punkt 14, 19, 44 och 48. Alla tre är ärenden i ärendetjänsten och kopplas till anläggningen.
 */
export const REMISS_TYP = 'REMISSYTTRANDE';
export const TIPS_TYP = 'TIPS';
export const DOK_TYP = 'DOKUMENTATION';

const REMISSTYPER: Record<string, string> = {
  SERVERINGSTILLSTAND: 'Serveringstillstånd',
  BYGGLOV: 'Bygglov',
  OFFENTLIG_TILLSTALLNING: 'Offentlig tillställning',
  LANSSTYRELSEN: 'Remiss från Länsstyrelsen',
  OVRIGT: 'Övrig remiss',
};
const YTTRANDEN: Record<string, string> = {
  INGEN_ERINRAN: 'Ingen erinran',
  TILLSTYRKER: 'Tillstyrker',
  TILLSTYRKER_MED_VILLKOR: 'Tillstyrker med villkor',
  AVSTYRKER: 'Avstyrker',
};
const HANDELSER: Record<string, string> = {
  TIPS: 'Tips om brister i brandskyddet',
  RADDNINGSINSATS: 'Bedömning efter räddningsinsats',
  SAMTAL: 'Samtal',
  IAKTTAGELSE: 'Iakttagelse',
  SAMRAD: 'Samråd',
  OVRIGT: 'Övrigt',
};
const filer = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, defParamCharset: 'utf8' }).array('files', 10);
const filerI = (req: Request) => ((req.files as UploadFile[] | undefined) ?? []);
const falt = (req: Request, n: string) => (typeof req.body?.[n] === 'string' ? (req.body[n] as string).trim() : '');
const idag = () => new Date().toISOString().slice(0, 10);

@Controller()
export class RemissController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly tillsyn = new TillsynService();
  private readonly templating = new TemplatingService();
  private readonly register = new AnlaggningService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '') };
  }
  private anlaggning(id: string) {
    const a = this.register.hamta(id);
    if (!a) throw new HttpException(404, 'Anläggningen finns inte');
    return a;
  }
  private async uppladda(id: string, req: Request): Promise<Handling[]> {
    const ut: Handling[] = [];
    for (const f of filerI(req)) ut.push(await this.arenden.laddaUpp(id, f));
    return ut;
  }
  private async arende(id: string, typ: string) {
    const e = await this.errands.getErrand(id);
    if (e.typeSlug !== typ) throw new HttpException(400, 'Fel ärendetyp');
    if (e.status === 'CLOSED') throw new HttpException(409, 'Ärendet är avslutat');
    return e;
  }
  private async skapa(anlId: string, typ: string, titel: string, beskrivning: string, assigned: string, dueDate?: string) {
    const id = await this.tillsyn.skapaArende({ typeSlug: typ, title: titel, description: beskrivning, assignedUserId: assigned, ...(dueDate ? { dueDate } : {}) } as never);
    const nr = await this.errands.getErrand(id).then(e => e.errandNumber).catch(() => '');
    this.register.koppla(anlId, id, 'Handläggare', `${titel} registrerad (${nr})`);
    return id;
  }

  // ---- Remissyttrande ----

  /** Registrera en inkommen remiss på anläggningen, med underlag (punkt 14, 44). */
  @Post('/admin/anlaggningar/:anlId/remiss')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async registreraRemiss(@Param('anlId') anlId: string, @Req() req: Request) {
    const a = this.anlaggning(anlId);
    const u = this.user(req);
    const subtyp = REMISSTYPER[falt(req, 'subtyp')] ? falt(req, 'subtyp') : 'OVRIGT';
    const remittent = falt(req, 'remittent');
    if (!remittent) throw new HttpException(400, 'Remittent saknas');
    const svarSenast = falt(req, 'svarSenast');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(svarSenast)) throw new HttpException(400, 'Ange svar senast');
    const id = await this.skapa(anlId, REMISS_TYP, `Remiss: ${REMISSTYPER[subtyp]} – ${a.namn}`, falt(req, 'beskrivning'), u.id);
    const bilagor = await this.uppladda(id, req);
    await this.arenden.handelse(id, { typ: 'REMISS_START' as never, subtyp, remittent, remittentArende: falt(req, 'remittentArende'), svarSenast, anlaggningId: anlId, bilagor, aot: false } as never,
      `Remiss från ${remittent} registrerad av ${u.namn}${svarSenast ? `. Svar senast ${svarSenast}` : ''}.`, u.namn);
    return { id };
  }

  /** Hämta remiss från Alkohol och tobaks ärende (simulerat): remittent, ärendenummer och underlag fylls i. */
  @Post('/admin/anlaggningar/:anlId/remiss-aot')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async hamtaAot(@Param('anlId') anlId: string, @Req() req: Request) {
    const a = this.anlaggning(anlId);
    const u = this.user(req);
    const aot = a.andraSystem.find(s => /alkohol/i.test(s.system));
    const nr = aot?.arende ?? `AOT-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    const svarSenast = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
    const beskrivning = `Ansökan om ändrat serveringstillstånd: serveringstid till kl. 03 och högst 220 gäster. ${aot?.text ? `Nuvarande: ${aot.text}.` : ''}`;
    const id = await this.skapa(anlId, REMISS_TYP, `Remiss: Serveringstillstånd – ${a.namn}`, beskrivning, u.id);
    await this.arenden.handelse(id, { typ: 'REMISS_START' as never, subtyp: 'SERVERINGSTILLSTAND', remittent: 'Alkohol och tobak, Sundsvalls kommun', remittentArende: nr, svarSenast, anlaggningId: anlId, bilagor: [], aot: true } as never,
      `Remiss hämtad från Alkohol och tobaks ärende ${nr} (simulerat). Svar senast ${svarSenast}.`, u.namn);
    return { id };
  }

  @Post('/admin/remiss/:id/platsbesok')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async platsbesok(@Param('id') id: string, @Req() req: Request) {
    await this.arende(id, REMISS_TYP);
    const u = this.user(req);
    const text = falt(req, 'text');
    if (!text) throw new HttpException(400, 'Beskriv vad som noterades');
    const bilagor = await this.uppladda(id, req);
    await this.arenden.handelse(id, { typ: 'PLATSBESOK_GENOMFORT', text, datum: falt(req, 'datum') || idag(), bilagor, av: u.id, avNamn: u.namn } as never, `Platsbesök: ${text}`, u.namn);
    return { ok: true };
  }

  /** Yttrandet med fyra utfall, villkor och motivering. Svaret blir en PDF och går till remittenten. */
  @Post('/admin/remiss/:id/yttrande')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async yttrande(@Param('id') id: string, @Req() req: Request, @Body() body: { utfall?: string; villkor?: string; motivering?: string }) {
    const e = await this.arende(id, REMISS_TYP);
    const u = this.user(req);
    if (!body?.utfall || !YTTRANDEN[body.utfall]) throw new HttpException(400, 'Välj utfall');
    const motivering = (body.motivering ?? '').trim();
    if (!motivering) throw new HttpException(400, 'Motivering saknas');
    const villkor = body.utfall === 'TILLSTYRKER_MED_VILLKOR' ? (body.villkor ?? '').trim() : '';
    if (body.utfall === 'TILLSTYRKER_MED_VILLKOR' && !villkor) throw new HttpException(400, 'Ange villkor');
    const h = lasTillsynshandelser(await this.errands.getNotes(id)) as unknown as { typ: string; remittent?: string; remittentArende?: string; subtyp?: string; anlaggningId?: string; aot?: boolean }[];
    const start = [...h].reverse().find(x => x.typ === 'REMISS_START');
    const a = start?.anlaggningId ? this.register.hamta(start.anlaggningId) : undefined;
    let bilaga: Handling | undefined;
    try {
      const pdf = await this.templating.renderTillstandPdf({
        rubrik: `Yttrande: ${REMISSTYPER[start?.subtyp ?? 'OVRIGT']}`,
        till: `${start?.remittent ?? ''}${start?.remittentArende ? ` (ert ärende ${start.remittentArende})` : ''}`,
        diarienummer: e.errandNumber ?? id,
        anlaggning: a ? `${a.namn}, ${a.adress}` : '',
        yttrande: YTTRANDEN[body.utfall],
        villkor,
        motivering,
        handlaggare: u.namn,
        datum: idag(),
      });
      bilaga = await this.arenden.laddaUppPdf(id, `Yttrande ${e.errandNumber ?? ''}.pdf`, pdf);
    } catch (err) {
      logger.warn(`Yttrandet kunde inte skapas som PDF: ${(err as Error).message}`);
    }
    await this.arenden.besluta(id, { decisionType: body.utfall, value: body.utfall === 'AVSTYRKER' ? 'REJECTED' : 'APPROVED', description: [motivering, villkor ? `Villkor: ${villkor}` : ''].filter(Boolean).join('\n\n'), createdBy: u.namn });
    // Remiss från Alkohol och tobak: svaret går direkt till deras ärende (simulerat i demon).
    let skickatTill = start?.remittent ?? 'remittenten';
    if (start?.aot && start.remittentArende) {
      await fetch(`${API_BASE_URL}/aot/remisser/${encodeURIComponent(start.remittentArende)}/svar`, {
        method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ utfall: body.utfall, villkor, motivering }),
      }).catch(err => logger.warn(`Svaret till Alkohol och tobak kunde inte skickas: ${(err as Error).message}`));
      skickatTill = `Alkohol och tobaks ärende ${start.remittentArende}`;
    }
    await this.arenden.handelse(id, { typ: 'YTTRANDE_SKICKAT' as never, utfall: body.utfall, villkor, motivering, bilagor: bilaga ? [bilaga] : [], text: skickatTill, av: u.id, avNamn: u.namn } as never,
      `Yttrande (${YTTRANDEN[body.utfall].toLowerCase()}) skickat till ${skickatTill} av ${u.namn}.`, u.namn);
    await this.arenden.status(id, 'CLOSED').catch(() => undefined);
    return { ok: true };
  }

  // ---- Tips, bedömning efter räddningsinsats och dokumentation ----

  /**
   * Dokumentera en händelse från anläggningen. Tips och räddningsinsats blir egna ärenden som måste
   * bedömas (punkt 19, 48). Övriga händelser samlas i anläggningens dokumentationsärende och ändrar
   * aldrig anläggningens uppgifter.
   */
  @Post('/admin/anlaggningar/:anlId/handelse')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async handelse(@Param('anlId') anlId: string, @Req() req: Request) {
    const a = this.anlaggning(anlId);
    const u = this.user(req);
    const kategori = HANDELSER[falt(req, 'kategori')] ? falt(req, 'kategori') : 'OVRIGT';
    const text = falt(req, 'text');
    if (!text) throw new HttpException(400, 'Beskriv händelsen');
    const datum = falt(req, 'datum') || idag();
    if (kategori === 'TIPS' || kategori === 'RADDNINGSINSATS') {
      const id = await this.skapa(anlId, TIPS_TYP, `${HANDELSER[kategori]} – ${a.namn}`, text, u.id);
      const bilagor = await this.uppladda(id, req);
      await this.arenden.handelse(id, { typ: 'TIPS_START' as never, subtyp: kategori, datum, text, inkomVia: falt(req, 'inkomVia'), uppgiftslamnare: falt(req, 'uppgiftslamnare'), insatsrapport: falt(req, 'insatsrapport'), anlaggningId: anlId, bilagor } as never,
        `${HANDELSER[kategori]} registrerat av ${u.namn}.`, u.namn);
      return { id };
    }
    // Ett öppet dokumentationsärende per anläggning
    const befintliga = await Promise.all(a.arendeIds.map(eid => this.errands.getErrand(eid).catch(() => null)));
    let dok = befintliga.find(e => e?.typeSlug === DOK_TYP && e.status !== 'CLOSED')?.id;
    if (!dok) dok = await this.skapa(anlId, DOK_TYP, `Dokumentation – ${a.namn}`, 'Händelser som dokumenteras på anläggningen.', u.id);
    const bilagor = await this.uppladda(dok, req);
    await this.arenden.handelse(dok, { typ: 'DOK_HANDELSE' as never, subtyp: kategori, datum, text, bilagor, av: u.id, avNamn: u.namn } as never, `${HANDELSER[kategori]} ${datum}: ${text}`, u.namn);
    return { id: dok };
  }

  /** Insatsrapport från Daedalos (simulerad i demon). */
  @Get('/admin/insatsrapporter/:nr')
  @UseBefore(authMiddleware, adminMiddleware)
  async insatsrapport(@Param('nr') nr: string) {
    const r = await fetch(`${API_BASE_URL}/daedalos/insatsrapport/${encodeURIComponent(nr)}`).catch(() => null);
    if (!r?.ok) throw new HttpException(404, 'Insatsrapporten hittades inte');
    return r.json();
  }

  /**
   * Bedömning av tips eller räddningsinsats: Tillsyn inleds (kopplad händelsebaserad tillsyn) eller
   * Avslutas med motivering. Ärendet kan inte avslutas utan bedömning.
   */
  @Post('/admin/tips/:id/bedomning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async bedomning(@Param('id') id: string, @Req() req: Request, @Body() body: { utfall?: 'TILLSYN_INLEDS' | 'AVSLUTAS'; motivering?: string; lagar?: string[] }) {
    const e = await this.arende(id, TIPS_TYP);
    const u = this.user(req);
    const motivering = (body?.motivering ?? '').trim();
    if (!motivering) throw new HttpException(400, 'Motivering saknas');
    const h = lasTillsynshandelser(await this.errands.getNotes(id)) as unknown as { typ: string; anlaggningId?: string; subtyp?: string }[];
    const start = [...h].reverse().find(x => x.typ === 'TIPS_START');
    let tillsynId: string | undefined;
    if (body?.utfall === 'TILLSYN_INLEDS') {
      if (!start?.anlaggningId) throw new HttpException(409, 'Ärendet saknar anläggning');
      const a = this.anlaggning(start.anlaggningId);
      const r = await new TillsynController().starta(start.anlaggningId, req, {
        lagar: body.lagar?.length ? body.lagar : a.lagar,
        subtyp: 'HANDELSEBASERAD',
        anledning: `${start.subtyp === 'RADDNINGSINSATS' ? 'Efter räddningsinsats' : 'Efter tips'} (${e.errandNumber ?? ''}): ${motivering}`,
      });
      tillsynId = r.id;
    } else if (body?.utfall !== 'AVSLUTAS') {
      throw new HttpException(400, 'Välj Tillsyn inleds eller Avslutas');
    }
    const tillsynNr = tillsynId ? await this.errands.getErrand(tillsynId).then(x => x.errandNumber).catch(() => '') : '';
    await this.arenden.besluta(id, { decisionType: body.utfall, value: body.utfall === 'TILLSYN_INLEDS' ? 'APPROVED' : 'DISMISSED', description: motivering, createdBy: u.namn });
    await this.arenden.handelse(id, { typ: 'BEDOMNING' as never, utfall: body.utfall, text: motivering, tillsynId, tillsynNr, av: u.id, avNamn: u.namn } as never,
      body.utfall === 'TILLSYN_INLEDS' ? `Bedömt av ${u.namn}: händelsebaserad tillsyn inleds (${tillsynNr}).` : `Bedömt av ${u.namn}: avslutas. ${motivering}`, u.namn);
    await this.arenden.status(id, 'CLOSED').catch(() => undefined);
    return { ok: true, tillsynId };
  }

  /** Avsluta dokumentationsärendet. En ny händelse startar ett nytt ärende. */
  @Post('/admin/dokumentation/:id/avsluta')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async avslutaDok(@Param('id') id: string, @Req() req: Request) {
    await this.arende(id, DOK_TYP);
    await this.arenden.handelse(id, { typ: 'DOK_AVSLUT' as never } as never, `Dokumentationsärendet avslutat av ${this.user(req).namn}.`, this.user(req).namn);
    await this.arenden.status(id, 'CLOSED').catch(() => undefined);
    return { ok: true };
  }
}
