import { Controller, Get, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';

import { appMode, MUNICIPALITY_ID, RTJ_MANAGEMENT_BASE_URL, RTJ_NAMESPACE } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService } from '@services/errand.service';
import { AnlaggningService } from '@services/anlaggning.service';
import { arChef as harChefsgrupp, aterstallBehorigheter } from '@services/behorighet.service';
import { FaktureringService } from '@services/fakturering.service';
import ExternalApiService from '@services/external-api.service';
import { logger } from '@utils/logger';

/**
 * Nollställ demodata (bara i prototypen). Chefen tömmer alla ärenden och återställer anläggningsregistret
 * till startdatan inför ett nytt test. Ärendetjänsten tar själv bort parter, bilagor, beslut, remisser och
 * tillstånd när ett ärende tas bort. Notiser till borttagna ärenden filtreras bort i notislistorna.
 */
const arChef = (req: Request) => harChefsgrupp(req.session.user?.groups);

@Controller()
export class DemoController {
  private readonly errands = new ErrandService();
  private readonly api = new ExternalApiService(RTJ_MANAGEMENT_BASE_URL || '');

  /** Om knappen ska visas: bara i demoläget och bara för chef. */
  @Get('/admin/demo')
  @UseBefore(authMiddleware, adminMiddleware)
  async info(@Req() req: Request) {
    return { kanNollstalla: appMode() === 'demo' && arChef(req) };
  }

  /**
   * Nollställning från prototypens startsida, innan någon har loggat in. Finns bara i demoläget; sidan
   * ligger bakom prototypens lösenord. Ersätter den nattliga rensningen, som är avstängd.
   */
  @Get('/demo/info')
  async publikInfo() {
    return { kanNollstalla: appMode() === 'demo' };
  }

  @Post('/demo/nollstall')
  async nollstallFranStartsidan(@Req() req: Request) {
    if (appMode() !== 'demo') throw new HttpException(403, 'Nollställning finns bara i utvecklingsmiljön');
    return this.gor('startsidan');
  }

  @Post('/admin/demo/nollstall')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async nollstall(@Req() req: Request) {
    if (appMode() !== 'demo') throw new HttpException(403, 'Nollställning finns bara i utvecklingsmiljön');
    if (!arChef(req)) throw new HttpException(403, 'Bara chef kan nollställa demodata');
    return this.gor(req.session.user?.username ?? 'chef');
  }

  private async gor(vem: string) {
    let borttagna = 0;
    let misslyckade = 0;
    // Hämta och ta bort i omgångar tills inga ärenden finns kvar (eller inget mer går att ta bort).
    for (let varv = 0; varv < 20; varv++) {
      const sok = await this.errands.findErrands({ size: 200 }).catch(() => ({ errands: [] }));
      const lista = sok.errands ?? [];
      if (lista.length === 0) break;
      let iVarvet = 0;
      for (const e of lista) {
        try {
          await this.api.delete(`/${MUNICIPALITY_ID}/${RTJ_NAMESPACE || 'EGENSOTNING'}/errands/${e.id}`);
          borttagna += 1;
          iVarvet += 1;
        } catch (err) {
          misslyckade += 1;
          logger.warn(`Ärende ${e.id} kunde inte tas bort: ${(err as Error).message}`);
        }
      }
      if (iVarvet === 0) break;
    }
    new AnlaggningService().aterstall();
    aterstallBehorigheter();
    new FaktureringService().aterstall();
    logger.info(`Demodata nollställd (${vem}): ${borttagna} ärenden borttagna, registret, behörigheterna och faktureringen återställda`);
    return { borttagna, misslyckade };
  }
}
