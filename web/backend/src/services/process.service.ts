import { ErrandService } from '@services/errand.service';
import { logger } from '@utils/logger';

/** Avsändare i ärendets historik, samma som processmotorn använder. */
export const PROCESSMOTORN = 'Processmotorn';

type Arendetjanst = Pick<ErrandService, 'sendProcessMessage' | 'addNote'>;

/**
 * Berättar för ärendets process vad som har hänt. Handläggarvyn styr och har redan sparat steget, så ett fel här
 * stoppar aldrig handläggaren. Behöver någon göra processens del för hand skrivs `vidFel` i ärendets historik.
 */
export class ProcessService {
  constructor(private readonly arendetjanst: Arendetjanst = new ErrandService()) {}

  public async remissSkickad(id: string, remiss: { instans: string; recipient: string; dueAt: string; remissId: string }): Promise<void> {
    await this.meddela(id, 'remiss-skickad', remiss, `Remissen till ${remiss.recipient} kunde inte skickas automatiskt. Skicka den för hand.`);
  }

  public async kompletteringInkommen(id: string): Promise<void> {
    await this.meddela(id, 'komplettering-received', {});
  }

  /** `registreras`: tillståndet ska registreras i NATEV av processen. */
  public async beslutFattat(id: string, beviljat: boolean, registreras: boolean): Promise<void> {
    await this.meddela(id, 'beslut-fattat', { beviljat },
      registreras ? 'Tillståndet kunde inte registreras i NATEV automatiskt. Registrera det under Uppföljning.' : undefined);
  }

  private async meddela(id: string, messageName: string, variables: Record<string, unknown>, vidFel?: string): Promise<void> {
    try {
      await this.arendetjanst.sendProcessMessage(id, { messageName, variables });
    } catch (e) {
      logger.error(`Processen för ${id} fick inte meddelandet ${messageName}: ${(e as Error).message}`);
      if (!vidFel) return;
      await this.arendetjanst
        .addNote(id, { author: PROCESSMOTORN, body: vidFel })
        .catch(f => logger.error(`Kunde inte skriva i historiken för ${id}: ${(f as Error).message}`));
    }
  }
}

/** Så länge får processen på sig att registrera i NATEV innan handläggaren kan göra det för hand. */
const NATEV_VANTETID_MS = 60_000;

/** Varför tillståndet inte kan registreras i NATEV för hand just nu, annars null. */
export function natevHinder(registrerad: { referens?: string } | null, beslutat: string | undefined, nu: number = Date.now()): string | null {
  if (registrerad) return `Tillståndet är redan registrerat i NATEV (${registrerad.referens ?? 'utan referens'}). Ladda om sidan.`;
  if (beslutat && nu - new Date(beslutat).getTime() < NATEV_VANTETID_MS) {
    return 'Processen registrerar tillståndet i NATEV. Vänta en minut och ladda om sidan.';
  }
  return null;
}
