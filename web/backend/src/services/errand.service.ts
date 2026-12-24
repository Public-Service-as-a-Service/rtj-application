import FormData from 'form-data';
import { MUNICIPALITY_ID, RTJ_MANAGEMENT_BASE_URL, RTJ_NAMESPACE } from '@config';
import ExternalApiService, { ExternalResponse } from './external-api.service';
import {
  Attachment,
  Decision,
  EgensotningApplication,
  EgensotningDetails,
  Errand,
  FindErrandsResponse,
  Note,
  Notification,
  ProcessMessageRequest,
  RevokeRequest,
  Sotningsobjekt,
  Stakeholder,
  StatisticsResponse,
  StatusHistoryEntry,
} from '@/data-contracts/rtj-management/data-contracts';

export interface UploadFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

/** The two typed attachments an egensotning application must include. */
export interface ApplicationAttachments {
  brandskyddskontroll: UploadFile;
  utbildningsintyg: UploadFile;
}

const namespace = () => RTJ_NAMESPACE || 'EGENSOTNING';

/** Tillstånd för brandfarlig och explosiv vara: sökväg för ansökan och typens egna delresurser i rtj-management. */
export type TillstandSlag = 'explosiv-vara' | 'brandfarlig-vara';
export const TILLSTAND_TYPER: Record<string, { slag: TillstandSlag; details: string; goods: string }> = {
  EXPLOSIV_VARA: { slag: 'explosiv-vara', details: 'explosiv-vara-details', goods: 'explosiv-goods' },
  BRANDFARLIG_VARA: { slag: 'brandfarlig-vara', details: 'brandfarlig-vara-details', goods: 'hazardous-goods' },
};
export const ARTILLSTANDSSLAG = (s: string): s is TillstandSlag => s === 'explosiv-vara' || s === 'brandfarlig-vara';

/**
 * Talks to the rtj-management egensotning API (separate Dokploy service, no WSO2 token).
 */
export class ErrandService {
  private readonly api = new ExternalApiService(RTJ_MANAGEMENT_BASE_URL || '');

  private nsBase(): string {
    return `/${MUNICIPALITY_ID}/${namespace()}`;
  }
  private base(): string {
    return `${this.nsBase()}/errands`;
  }

  // ---- Single-call application submission ----

  /**
   * Submit a complete egensotning application in one atomic multipart call:
   * the JSON `application` part + the two typed file parts `brandskyddskontroll`
   * and `utbildningsintyg` (the server tags them with the matching category).
   * Returns the new errand id.
   */
  public async submitApplication(application: EgensotningApplication, attachments: ApplicationAttachments): Promise<string> {
    const form = new FormData();
    form.append('application', JSON.stringify(application), { contentType: 'application/json' });
    const append = (field: 'brandskyddskontroll' | 'utbildningsintyg', file: UploadFile) =>
      form.append(field, file.buffer, { filename: file.originalname, contentType: file.mimetype });
    append('brandskyddskontroll', attachments.brandskyddskontroll);
    append('utbildningsintyg', attachments.utbildningsintyg);
    const res = await this.api.post<void>(`${this.nsBase()}/egensotning/applications`, form, {
      headers: form.getHeaders(),
    });
    const id = (res.location ?? '').split('/').filter(Boolean).pop();
    if (!id) {
      throw new Error('Application created but no id returned in Location header');
    }
    return id;
  }

  /**
   * Skicka in en ansökan om tillstånd för explosiv eller brandfarlig vara: JSON-delen `application`
   * och bilagorna som `files`. Ärendetjänsten skapar ärendet och startar processen. Returnerar ärendets id.
   */
  public async submitTillstand(slag: TillstandSlag, application: Record<string, unknown>, files: UploadFile[]): Promise<string> {
    const form = new FormData();
    form.append('application', JSON.stringify(application), { contentType: 'application/json' });
    for (const file of files) form.append('files', file.buffer, { filename: file.originalname, contentType: file.mimetype });
    const res = await this.api.post<void>(`${this.nsBase()}/${slag}/applications`, form, { headers: form.getHeaders() });
    const id = (res.location ?? '').split('/').filter(Boolean).pop();
    if (!id) {
      throw new Error('Application created but no id returned in Location header');
    }
    return id;
  }

  /** Typens egna uppgifter och varor för ett tillståndsärende (tomt för andra ärendetyper). */
  public async getTillstand(errandId: string, typeSlug?: string): Promise<{ details: unknown; goods: unknown[] } | null> {
    const typ = typeSlug ? TILLSTAND_TYPER[typeSlug] : undefined;
    if (!typ) return null;
    const [details, goods] = await Promise.all([
      this.api.get<unknown>(`${this.base()}/${errandId}/${typ.details}`).then(r => r.data ?? null).catch(() => null),
      this.api.get<unknown[]>(`${this.base()}/${errandId}/${typ.goods}`).then(r => r.data ?? []).catch(() => []),
    ]);
    return { details, goods };
  }

  // ---- Reads ----

  public async findErrands(params: { filter?: string; q?: string; page?: number; size?: number; sort?: string }): Promise<FindErrandsResponse> {
    // axios serialises `params` with encodeURIComponent (UTF-8), which is what
    // rtj/Tomcat expects — sending Latin-1 here would 500 on å/ä/ö.
    const res = await this.api.get<FindErrandsResponse>(this.base(), {
      params: {
        ...(params.filter ? { filter: params.filter } : {}),
        ...(params.q ? { q: params.q } : {}),
        page: params.page ?? 0,
        size: params.size ?? 20,
        ...(params.sort ? { sort: params.sort } : {}),
      },
    });
    return res.data;
  }

  public async getErrand(errandId: string): Promise<Errand> {
    const res = await this.api.get<Errand>(`${this.base()}/${errandId}`);
    return res.data;
  }

  public async getStakeholders(errandId: string): Promise<Stakeholder[]> {
    const res = await this.api.get<Stakeholder[]>(`${this.base()}/${errandId}/stakeholders`);
    return res.data;
  }

  public async getDetails(errandId: string): Promise<EgensotningDetails> {
    const res = await this.api.get<EgensotningDetails>(`${this.base()}/${errandId}/egensotning-details`);
    return res.data;
  }

  public async getSotningsobjekt(errandId: string): Promise<Sotningsobjekt[]> {
    const res = await this.api.get<Sotningsobjekt[]>(`${this.base()}/${errandId}/sotningsobjekt`);
    return res.data;
  }

  public async getStatusHistory(errandId: string): Promise<StatusHistoryEntry[]> {
    const res = await this.api.get<StatusHistoryEntry[]>(`${this.base()}/${errandId}/status-history`);
    return res.data;
  }

  public async getDecisions(errandId: string): Promise<Decision[]> {
    const res = await this.api.get<Decision[]>(`${this.base()}/${errandId}/decisions`);
    return res.data;
  }

  // ---- Attachments ----

  public async listAttachments(errandId: string): Promise<Attachment[]> {
    const res = await this.api.get<Attachment[]>(`${this.base()}/${errandId}/attachments`);
    return res.data;
  }

  /** Add a single attachment (multipart, field name "file") to an existing errand. */
  public async addAttachment(errandId: string, file: UploadFile, category?: string): Promise<void> {
    const form = new FormData();
    form.append('file', file.buffer, { filename: file.originalname, contentType: file.mimetype });
    await this.api.post(`${this.base()}/${errandId}/attachments`, form, {
      headers: form.getHeaders(),
      ...(category ? { params: { category } } : {}),
    });
  }

  /** Store a rendered decision document as an attachment (named "Beslut-<nr>.pdf"). */
  public async addDecisionPdf(errandId: string, errandNumber: string, pdf: Buffer): Promise<void> {
    await this.addAttachment(
      errandId,
      { buffer: pdf, originalname: `Beslut-${errandNumber}.pdf`, mimetype: 'application/pdf' },
      'DECISION',
    );
  }

  public async getAttachmentFile(errandId: string, attachmentId: string): Promise<ExternalResponse<ArrayBuffer>> {
    return this.api.get<ArrayBuffer>(`${this.base()}/${errandId}/attachments/${attachmentId}/file`, {
      responseType: 'arraybuffer',
    });
  }

  // ---- Notifications ----

  public async getNotificationsByOwner(ownerId: string): Promise<Notification[]> {
    const res = await this.api.get<Notification[]>(`${this.nsBase()}/notifications`, { params: { ownerId } });
    return res.data;
  }

  public async acknowledgeNotifications(errandId: string): Promise<void> {
    await this.api.put<void>(`${this.base()}/${errandId}/notifications/acknowledged`);
  }

  // ---- Notes (audit trail of who did what) ----

  public async getNotes(errandId: string): Promise<Note[]> {
    const res = await this.api.get<Note[]>(`${this.base()}/${errandId}/notes`);
    return res.data;
  }

  public async addNote(errandId: string, note: { body: string; author?: string }): Promise<void> {
    await this.api.post(`${this.base()}/${errandId}/notes`, note);
  }

  // ---- Assignment ----

  /** Assign a handläggare and optionally move the errand to a new status. */
  public async assignErrand(errandId: string, assignedUserId: string, status?: string): Promise<void> {
    await this.api.patch(`${this.base()}/${errandId}`, { assignedUserId, ...(status ? { status } : {}) });
  }

  // ---- Revoke (handläggare) ----

  /** Revoke a granted egensotning (sets revokedAt/revocationReason server-side). */
  public async revokeEgensotning(errandId: string, reason: string): Promise<void> {
    await this.api.post<void, RevokeRequest>(`${this.base()}/${errandId}/egensotning-details/revoke`, { reason });
  }

  // ---- Process messages (handläggare actions) ----

  public async sendProcessMessage(errandId: string, body: ProcessMessageRequest): Promise<void> {
    await this.api.post<void, ProcessMessageRequest>(`${this.base()}/${errandId}/process-messages`, body);
  }

  // ---- Statistics (workflow overview) ----

  /** Aggregated statistics, optionally scoped to an errand type and a date range. */
  public async getStatistics(params: { typeSlug?: string; from?: string; to?: string }): Promise<StatisticsResponse> {
    const res = await this.api.get<StatisticsResponse>(`${this.nsBase()}/statistics`, {
      params: {
        ...(params.typeSlug ? { typeSlug: params.typeSlug } : {}),
        ...(params.from ? { from: params.from } : {}),
        ...(params.to ? { to: params.to } : {}),
      },
    });
    return res.data;
  }
}
