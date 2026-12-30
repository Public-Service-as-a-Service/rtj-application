import { ErrandService } from '@services/errand.service';
import { plusManader } from '@services/tillstand.service';
import { logger } from '@utils/logger';

/** Avsändare i ärendets historik, samma som processmotorn använder. */
export const PROCESSMOTORN = 'Processmotorn';

const PAMINNELSE_DAGAR = 14;
const plusDagar = (datum: string, n: number) => new Date(Date.parse(`${datum}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const register = (explosiv: boolean) => (explosiv ? 'NATEV och DAEDALOS' : 'DAEDALOS');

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

  /** Handläggaren har begärt komplettering. Då är första kontrollen gjord, och en tidigare frist gäller inte. */
  public async kompletteringBegard(id: string): Promise<void> {
    await this.meddela(id, 'komplettering-begard', { forstaKontrollKlar: true, fristDatum: '' });
  }

  /** Beslut senast `fristDatum`, när ansökan är fullständig och när tiden förlängs. Processen påminner två veckor före. */
  public async handlaggningstidSatt(id: string, fristDatum: string): Promise<void> {
    await this.meddela(id, 'handlaggningstid-satt', { forstaKontrollKlar: true, fristDatum, paminnelseDatum: plusDagar(fristDatum, -PAMINNELSE_DAGAR) });
  }

  public async avslagit(id: string): Promise<void> {
    await this.meddela(id, 'beslut-fattat', { beviljat: false });
  }

  /** Processen registrerar tillståndet, och skickar en kopia av beslutet till `kopiaTill` om den är angiven. */
  public async beviljat(id: string, t: { explosiv: boolean; giltigtTill?: string; kopiaTill?: string }): Promise<void> {
    const giltigtTill = t.giltigtTill ?? plusManader(new Date().toISOString().slice(0, 10), t.explosiv ? 36 : 60);
    const kopiaTill = t.kopiaTill ?? '';
    await this.meddela(id, 'beslut-fattat', { beviljat: true, giltigtTill, kopiaTill },
      `Processen kunde inte ta hand om det beviljade tillståndet. Gör det här för hand: registrera i ${register(t.explosiv)}${kopiaTill ? `, och skicka en kopia av beslutet till ${kopiaTill}` : ''}.`);
  }

  public async tillstandAterkallat(id: string, explosiv: boolean): Promise<void> {
    await this.meddela(id, 'tillstand-aterkallat', {}, `Det återkallade tillståndet kunde inte tas bort automatiskt. Ta bort det ur ${register(explosiv)} för hand.`);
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
