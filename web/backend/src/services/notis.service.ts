import { MUNICIPALITY_ID, RTJ_MANAGEMENT_BASE_URL, RTJ_NAMESPACE, adressera, getApiBase, testHandlaggare } from '@config';
import { forbund } from '@/config/forbund';
import { roleForGroups } from '@utils/saml';
import { logger } from '@utils/logger';
import ExternalApiService from './external-api.service';
import ApiService from './api.service';
import { Notification } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Notiser och besked (Nytt i tjänsten).
 *
 * Notiser sparas i ärendetjänstens notismodul, en per mottagare. Handläggare är mottagare med sitt
 * användarnamn, den sökande med ärendets anmälar-id. E-post till den sökande går via Messaging
 * (utanför produktion bara till en egen adress). Mottagare av "nytt ärende" är i prototypen alla handläggare med
 * skrivbehörighet; i den riktiga lösningen styrs det av behörigheten per sakområde (punkt 13).
 */
export type NotisTyp = 'CREATE' | 'UPDATE';
export type NotisDel = 'ERRAND' | 'DECISION' | 'ATTACHMENT';

export class NotisService {
  private readonly api = new ExternalApiService(RTJ_MANAGEMENT_BASE_URL || '');
  private readonly wso2 = new ApiService();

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

  /** E-post till den sökande. Utanför produktion går den i stället till EPOST_OMDIRIGERAS_TILL. */
  public async epost(till: string | undefined, amne: string, text: string): Promise<void> {
    if (!till) return;
    try {
      const epost = adressera({ till, amne });
      await this.wso2.post({
        url: `${getApiBase('messaging')}/${MUNICIPALITY_ID}/email`,
        data: { emailAddress: epost.till, subject: epost.amne, message: text, sender: { name: forbund().namn, address: forbund().avsandare } },
      });
    } catch (e) {
      logger.warn(`E-post till sökanden kunde inte skickas: ${(e as Error).message}`);
    }
  }
}
