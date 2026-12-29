import { Controller, Get, Res } from 'routing-controllers';
import { Response } from 'express';
import { appMode } from '@config';
import { HttpException } from '@exceptions/HttpException';
import { forbund, kommunnamn, logotypfil } from '@/config/forbund';

/** Förbundets uppgifter till webbsidan. Hämtas före inloggningen och innehåller bara det som ändå syns på sidorna. */
@Controller()
export class ForbundController {
  @Get('/forbund')
  uppgifter() {
    const { namn, formelltNamn, inloggningsknapp, logotyp, sotningsfrister } = forbund();
    return { namn, formelltNamn, inloggningsknapp, kommuner: kommunnamn(), logotyp: !!logotyp, sotningsfrister, demo: appMode() === 'demo' };
  }

  @Get('/forbund/logotyp')
  async logotyp(@Res() res: Response) {
    const fil = logotypfil();
    if (!fil) throw new HttpException(404, 'Förbundet har ingen egen logotyp');
    await new Promise<void>((klar, fel) => res.sendFile(fil, { maxAge: '1h' }, e => (e ? fel(e) : klar())));
    return res;
  }
}
