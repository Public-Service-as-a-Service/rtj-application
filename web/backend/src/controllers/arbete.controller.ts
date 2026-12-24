import { Body, Controller, Get, Param, Post, QueryParams, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';
import multer from 'multer';

import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, UploadFile } from '@services/errand.service';
import { Handling, TillstandService } from '@services/tillstand.service';
import { NotisService } from '@services/notis.service';
import { AnlaggningService } from '@services/anlaggning.service';
import { AVSLUTADE, narmasteFrist } from '@services/arendefunktioner.service';
import { farSeSekretess, harSakomrade, sekretessFor } from '@services/behorighet.service';
import { Errand } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Arbetet med ärendena (Nytt i tjänsten): gemensam arbetskö för alla ärendetyper (sprinten I3, Ö1),
 * status Ny (I1), svar senast (punkt 15), tidsregistrering (R5) och meddelanden med sökanden (punkt 22, R1).
 */
const filer = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, defParamCharset: 'utf8' }).array('files', 10);
const filerI = (req: Request) => ((req.files as UploadFile[] | undefined) ?? []);
const falt = (req: Request, n: string) => (typeof req.body?.[n] === 'string' ? (req.body[n] as string).trim() : '');
const TYPNAMN: Record<string, string> = {
  EGENSOTNING: 'Egen sotning', EXPLOSIV_VARA: 'Explosiv vara', BRANDFARLIG_VARA: 'Brandfarlig vara', TILLSYN: 'Tillsyn', REMISSYTTRANDE: 'Remiss',
  TIPS: 'Tips och bedömning', DOKUMENTATION: 'Dokumentation', ANDRING: 'Ändring', OVERKLAGAN: 'Överklagande',
};

@Controller()
export class ArbeteController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly notiser = new NotisService();
  private readonly register = new AnlaggningService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '') };
  }

  /**
   * Arbetskön: öppna ärenden av alla typer, sorterade på närmaste frist. Filter på typ, tilldelning
   * (mina, ej tilldelade, alla) och sökning på nummer, rubrik och anläggning.
   */
  @Get('/admin/arbetsko')
  @UseBefore(authMiddleware, adminMiddleware)
  async arbetsko(@Req() req: Request, @QueryParams() q: { typ?: string; visa?: string; q?: string; avslutade?: string }) {
    const jag = req.session.user?.username ?? '';
    const sok = await this.errands.findErrands({ size: 500 }).catch(() => ({ errands: [] as Errand[] }));
    const s = (q.q ?? '').trim().toLowerCase();
    let lista = (sok.errands ?? []).filter(e => (q.avslutade === 'ja' ? true : !AVSLUTADE.includes(e.status ?? '')));
    if (q.typ) lista = lista.filter(e => e.typeSlug === q.typ);
    if (q.visa === 'mina') lista = lista.filter(e => e.assignedUserId === jag);
    if (q.visa === 'ingen') lista = lista.filter(e => !e.assignedUserId);
    const u = req.session.user!;
    lista = lista.filter(e => harSakomrade(e, u.username ?? '', u.groups));
    const rader = await Promise.all(
      lista.map(async e => {
        const notes = await this.errands.getNotes(e.id!).catch(() => []);
        const anl = this.register.forArende(e.id!);
        const sek = sekretessFor(e, notes);
        if (sek && !farSeSekretess(e, sek, u.username ?? '', u.groups)) {
          return { id: e.id, errandNumber: e.errandNumber, title: 'Sekretessmarkerat ärende', typeSlug: e.typeSlug, typ: TYPNAMN[e.typeSlug ?? ''] ?? e.typeSlug, status: e.status, ny: false, handlaggare: e.assignedUserId ?? null, created: e.created, anlaggning: null, frist: null, sekretess: sek.niva, dold: true };
        }
        return {
          sekretess: sek?.niva ?? null,
          id: e.id, errandNumber: e.errandNumber, title: e.title, typeSlug: e.typeSlug, typ: TYPNAMN[e.typeSlug ?? ''] ?? e.typeSlug,
          status: e.status, ny: !e.assignedUserId && !AVSLUTADE.includes(e.status ?? ''), handlaggare: e.assignedUserId ?? null,
          created: e.created, anlaggning: anl ? { id: anl.id, namn: anl.namn } : null, frist: narmasteFrist(e, notes),
        };
      }),
    );
    const traffar = s ? rader.filter(r => [r.errandNumber, r.title, r.anlaggning?.namn].some(x => (x ?? '').toLowerCase().includes(s))) : rader;
    // Närmaste frist först. Ärenden utan frist sist, äldst först.
    return traffar.sort((a, b) => (a.frist?.datum ?? '9999').localeCompare(b.frist?.datum ?? '9999') || (a.created ?? '').localeCompare(b.created ?? ''));
  }

  /** Svar senast på ett ärende (punkt 15). Tomt värde tar bort datumet. */
  @Post('/admin/errands/:id/svar-senast')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async svarSenast(@Param('id') id: string, @Req() req: Request, @Body() b: { datum?: string }) {
    await this.errands.getErrand(id);
    const datum = (b?.datum ?? '').trim();
    if (datum && !/^\d{4}-\d{2}-\d{2}$/.test(datum)) throw new HttpException(400, 'Ange datum som ÅÅÅÅ-MM-DD');
    const u = this.user(req);
    await this.arenden.handelse(id, { typ: 'SVAR_SENAST' as never, datum: datum || undefined } as never, datum ? `Svar senast satt till ${datum}.` : 'Svar senast borttaget.', u.namn);
    return { ok: true };
  }

  /** Tidsregistrering (R5): nedlagd tid per tillfälle, med aktivitet. */
  @Post('/admin/errands/:id/tid')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async tid(@Param('id') id: string, @Req() req: Request, @Body() b: { datum?: string; minuter?: number; aktivitet?: string }) {
    await this.errands.getErrand(id);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(b?.datum ?? '')) throw new HttpException(400, 'Ange datum');
    const minuter = Number(b?.minuter);
    if (!Number.isFinite(minuter) || minuter <= 0 || minuter > 24 * 60) throw new HttpException(400, 'Ange tid i minuter (1–1440)');
    const aktivitet = (b?.aktivitet ?? '').trim();
    if (!aktivitet) throw new HttpException(400, 'Ange vad tiden avser');
    const u = this.user(req);
    await this.arenden.handelse(id, { typ: 'TID' as never, datum: b.datum, minuter, aktivitet, av: u.id, avNamn: u.namn } as never, `Tid registrerad: ${minuter} min, ${aktivitet} (${b.datum}).`, u.namn);
    return { ok: true };
  }

  /** Meddelande från handläggaren till den sökande, med e-post (simulerad) och notis. */
  @Post('/admin/errands/:id/meddelanden')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async meddelandeUt(@Param('id') id: string, @Req() req: Request) {
    const e = await this.errands.getErrand(id);
    if (!e.reporterUserId && !e.applicantEmail) throw new HttpException(409, 'Ärendet har ingen sökande att skicka till');
    const text = falt(req, 'text');
    if (!text) throw new HttpException(400, 'Skriv meddelandet');
    const u = this.user(req);
    const bilagor: Handling[] = [];
    for (const f of filerI(req)) bilagor.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'MEDDELANDE' as never, riktning: 'UT', text, bilagor, av: u.id, avNamn: u.namn } as never, `Meddelande till sökanden: ${text}`, u.namn);
    await this.notiser.skapa(id, e.reporterUserId, `Nytt meddelande från räddningstjänsten i ${e.errandNumber ?? 'ditt ärende'}`, u.id);
    await this.notiser.epost(e.applicantEmail, `Meddelande om ${e.errandNumber ?? 'ditt ärende'}`, `${text}\n\nSvara på Mina sidor.`);
    return { ok: true };
  }

  /** Meddelande från den sökande på Mina sidor. Bifogade filer sparas i ärendet först när handläggaren väljer det. */
  @Post('/citizen/errands/:id/meddelanden')
  @UseBefore(authMiddleware, filer)
  async meddelandeIn(@Param('id') id: string, @Req() req: Request) {
    const user = req.session.user!;
    const e = await this.errands.getErrand(id);
    if (user.type !== 'citizen' || e.reporterUserId !== `medborgare-${user.personNumber}`) throw new HttpException(403, 'FORBIDDEN');
    const text = falt(req, 'text');
    if (!text) throw new HttpException(400, 'Skriv meddelandet');
    const bilagor: Handling[] = [];
    for (const f of filerI(req)) bilagor.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'MEDDELANDE' as never, riktning: 'IN', text, bilagor, avNamn: user.name } as never, `Meddelande från sökanden: ${text}`, 'Sökande');
    await this.notiser.skapaTill(id, e.assignedUserId ? [e.assignedUserId] : this.notiser.handlaggare(), `Nytt meddelande från sökanden i ${e.errandNumber ?? 'ärendet'}`, e.reporterUserId ?? 'sokande');
    return { ok: true };
  }

  /** Handläggaren sparar en bifogad fil från ett meddelande som handling i ärendet (punkt 22). */
  @Post('/admin/errands/:id/meddelanden/spara')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async sparaBilaga(@Param('id') id: string, @Req() req: Request, @Body() b: { bilaga?: Handling; typ?: string }) {
    await this.errands.getErrand(id);
    if (!b?.bilaga?.id) throw new HttpException(400, 'Välj en fil');
    const u = this.user(req);
    await this.arenden.handelse(id, { typ: 'HANDLINGAR', sammanhang: 'EGEN', handlingstyp: b.typ || 'MEJL', bilagor: [b.bilaga] }, `Bilaga från meddelande sparad i ärendet: ${b.bilaga.namn}`, u.namn);
    return { ok: true };
  }
}
