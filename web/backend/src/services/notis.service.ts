import { MUNICIPALITY_ID, RTJ_NAMESPACE, testHandlaggare } from '@config';
import { roleForGroups } from '@utils/saml';
import { HttpException } from '@exceptions/HttpException';
import { logger } from '@utils/logger';
import { arendetjanst } from '@services/arendetjanst';
import { Notification } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Notiser och besked (Nytt i tjänsten).
 *
 * Notiser sparas i ärendetjänstens notismodul, en per mottagare. Handläggare är mottagare med sitt
 * användarnamn, den sökande med ärendets anmälar-id. E-post till den sökande skickas av ärendetjänsten, på det sätt
 * som förbundet har valt. Mottagare av "nytt ärende" är i prototypen alla handläggare med
 * skrivbehörighet; i den riktiga lösningen styrs det av behörigheten per sakområde (punkt 13).
 */
export type NotisTyp = 'CREATE' | 'UPDATE';
export type NotisDel = 'ERRAND' | 'DECISION' | 'ATTACHMENT';

export class NotisService {
  private readonly api = arendetjanst();

  private bas() {
    return `/${MUNICIPALITY_ID}/${RTJ_NAMESPACE || 'EGENSOTNING'}`;
  }

  /** Handläggare med skrivbehörighet (prototypens testanvändare). */
  public handlaggare(): string[] {
    return testHandlaggare()
      .filter(h => roleForGroups(h.groups) === 'editor')
      .map(h => h.loginName);
  }

  /** Skapa en notis. Fel loggas men stoppar aldrig handläggningen. */
  public async skapa(errandId: string, ownerId: string | undefined, beskrivning: string, av: string, typ: NotisTyp = 'UPDATE', del: NotisDel = 'ERRAND') {
    if (!ownerId) return;
    try {
      await this.api.post(`${this.bas()}/errands/${errandId}/notifications`, {
        ownerId,
        createdBy: av,
        type: typ,
        subType: del,
        description: beskrivning.slice(0, 500),
      });
    } catch (e) {
      logger.warn(`Notis till ${ownerId} kunde inte skapas för ${errandId}: ${(e as Error).message}`);
    }
  }

  /** Samma notis till flera mottagare, utom den som utförde åtgärden. */
  public async skapaTill(errandId: string, mottagare: (string | undefined)[], beskrivning: string, av: string, typ: NotisTyp = 'UPDATE', del: NotisDel = 'ERRAND') {
    const unika = [...new Set(mottagare.filter((m): m is string => !!m && m !== av))];
    await Promise.all(unika.map(m => this.skapa(errandId, m, beskrivning, av, typ, del)));
  }

  public async forMottagare(ownerId: string): Promise<Notification[]> {
    return (await this.api.get<Notification[]>(`${this.bas()}/notifications`, { params: { ownerId } })).data ?? [];
  }

  /** Kvittera en mottagares notiser i ett ärende (bara hens egna, inte andras). */
  public async kvittera(errandId: string, ownerId: string): Promise<void> {
    const mina = (await this.forMottagare(ownerId)).filter(n => n.errandId === errandId && !n.acknowledged && n.id);
    await Promise.all(mina.map(n => this.api.patch(`${this.bas()}/errands/${errandId}/notifications/${n.id}`, { acknowledged: true }).catch(() => undefined)));
  }

  /** E-post som måste komma iväg, med bilagor. Kastar ett fel om den inte gick att skicka. */
  public async skickaEpost(till: string, amne: string, text: string, bilagor: { namn: string; innehall: Buffer }[] = []): Promise<void> {
    try {
      await this.api.post(`${this.bas()}/emails`, {
        emailAddress: till, subject: amne, message: text,
        ...(bilagor.length && { attachments: bilagor.map(b => ({ name: b.namn, contentType: 'application/pdf', content: b.innehall.toString('base64') })) }),
      });
    } catch (e) {
      throw new HttpException(502, `E-posten kunde inte skickas: ${(e as Error).message}`);
    }
  }

  /** E-post till den sökande. Ärendetjänsten sätter avsändaren, och byter mottagaren utanför produktion. */
  public async epost(till: string | undefined, amne: string, text: string): Promise<void> {
    if (!till) return;
    try {
      await this.skickaEpost(till, amne, text);
    } catch (e) {
      logger.warn(`E-post till sökanden kunde inte skickas: ${(e as Error).message}`);
    }
  }
}
