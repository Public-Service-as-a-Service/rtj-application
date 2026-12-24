import { Body, Controller, Param, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';
import multer from 'multer';

import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, UploadFile } from '@services/errand.service';
import { Handling, TillstandService } from '@services/tillstand.service';
import { NotisService } from '@services/notis.service';
import { AVSLUTADE } from '@services/arendefunktioner.service';
import { aterkallaEgenSotning } from '@services/aterkallelse.service';

/**
 * Sprintens restlista (Nytt i tjänsten): bilagor efter inskick (I7) och bevakning med förslag om
 * automatisk återkallelse av egen sotning (R6).
 */
const filer = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, defParamCharset: 'utf8' }).array('files', 10);
const ANSOKNINGAR = ['EGENSOTNING', 'EXPLOSIV_VARA', 'BRANDFARLIG_VARA'];
const ORSAKER: Record<string, string> = {
  FLYTT: 'Den sökande är inte längre folkbokförd på fastigheten',
  BSK_UNDERKAND: 'Brandskyddskontrollen har underkänts',
};

@Controller()
export class EgensotningController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly notiser = new NotisService();

  /**
   * Bilagor efter inskick (I7): den sökande kan lägga till bilagor tills en handläggare har tagit ärendet.
   * Uppgifterna i ansökan kan inte ändras; den sökande skriver till räddningstjänsten i stället.
   */
  @Post('/citizen/errands/:id/bilagor')
  @UseBefore(authMiddleware, filer)
  async bilagor(@Param('id') id: string, @Req() req: Request) {
    const user = req.session.user!;
    const e = await this.errands.getErrand(id);
    if (user.type !== 'citizen' || e.reporterUserId !== `medborgare-${user.personNumber}`) throw new HttpException(403, 'FORBIDDEN');
    if (!ANSOKNINGAR.includes(e.typeSlug ?? '')) throw new HttpException(400, 'Det går inte att lägga till bilagor i det här ärendet');
    if (e.assignedUserId || AVSLUTADE.includes(e.status ?? '')) throw new HttpException(409, 'En handläggare har tagit ärendet. Skicka bilagan som meddelande i stället.');
    const lista = (req.files as UploadFile[] | undefined) ?? [];
    if (lista.length === 0) throw new HttpException(400, 'Välj minst en fil');
    const bilagor: Handling[] = [];
    for (const f of lista) bilagor.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'HANDLINGAR', sammanhang: 'KOMPLETTERING', bilagor }, `Den sökande lade till bilagor efter inskick: ${bilagor.map(b => b.namn).join(', ')}`, 'Sökande');
    await this.notiser.skapaTill(id, this.notiser.handlaggare(), `Nya bilagor i ${e.errandNumber ?? 'en ansökan'} innan den tagits`, e.reporterUserId ?? 'sokande');
    return { ok: true };
  }

  /**
   * Bevakning (R6, vårt förslag): flytt eller underkänd brandskyddskontroll ger ett förslag om återkallelse
   * som handläggaren bekräftar. I den riktiga lösningen kommer händelserna från folkbokföringen (Citizen) och
   * sotarens brandskyddskontroll; i demon simuleras de med en knapp.
   */
  @Post('/admin/egensotning/:id/bevakning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async bevakning(@Param('id') id: string, @Req() req: Request, @Body() b: { handelse?: string }) {
    const e = await this.errands.getErrand(id);
    if (e.typeSlug !== 'EGENSOTNING') throw new HttpException(400, 'Gäller bara egen sotning');
    const orsak = ORSAKER[b?.handelse ?? ''];
    if (!orsak) throw new HttpException(400, 'Okänd händelse');
    const d = await this.errands.getDetails(id).catch(() => null) as { validUntil?: string; revokedAt?: string } | null;
    if (!d?.validUntil || d.revokedAt) throw new HttpException(409, 'Det finns inget gällande medgivande att återkalla');
    await this.arenden.handelse(id, { typ: 'ATERKALLELSE_FORSLAG' as never, text: orsak, datum: new Date().toISOString().slice(0, 10) } as never, `Bevakning: ${orsak}. Förslag om återkallelse (simulerat i demon).`, 'Systemet');
    await this.notiser.skapaTill(id, e.assignedUserId ? [e.assignedUserId] : this.notiser.handlaggare(), `Förslag om återkallelse av egen sotning ${e.errandNumber ?? ''}: ${orsak.toLowerCase()}`, 'systemet');
    return { ok: true };
  }

  /** Handläggaren bekräftar återkallelsen (med besked till den sökande) eller avfärdar förslaget. */
  @Post('/admin/egensotning/:id/bevakning/beslut')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async beslut(@Param('id') id: string, @Req() req: Request, @Body() b: { bekrafta?: boolean; motivering?: string }) {
    const e = await this.errands.getErrand(id);
    const motivering = (b?.motivering ?? '').trim();
    if (!motivering) throw new HttpException(400, 'Motivering saknas');
    const u = req.session.user!;
    const namn = (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '');
    if (b?.bekrafta) {
      await aterkallaEgenSotning(e, motivering, { id: u.username ?? namn, namn });
    } else {
      await this.arenden.handelse(id, { typ: 'ATERKALLELSE_BESLUT' as never, godkand: false, text: motivering, avNamn: namn } as never, `Förslaget om återkallelse avfärdat av ${namn}: ${motivering}`, namn);
    }
    return { ok: true };
  }
}
