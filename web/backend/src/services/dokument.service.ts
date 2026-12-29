import { MUNICIPALITY_ID, RTJ_MANAGEMENT_BASE_URL, RTJ_NAMESPACE } from '@config';
import { maskPersonNumber } from '@utils/util';
import ExternalApiService from './external-api.service';
import { Decision, EgensotningDetails, Errand, Sotningsobjekt, Stakeholder } from '@/data-contracts/rtj-management/data-contracts';

/** Everything needed to render an egensotning decision document. */
export interface DecisionContext {
  errand: Errand;
  details: EgensotningDetails | null;
  sotningsobjekt: Sotningsobjekt[];
  stakeholders: Stakeholder[];
  decisions?: Decision[];
  approved: boolean;
  decisionText?: string;
  decidedBy?: string;
}

/**
 * Uppgifterna som den gemensamma mallen raddningstjansten-tillstand-beslut visar. Tomma uppgifter visas inte.
 * En ny uppgift måste läggas till även i mallen, i rtj-management/src/main/resources/documents. Det kontrolleras
 * av test/dokument.test.ts.
 */
export type DokumentUppgifter = { rubrik: string; diarienummer: string } & Partial<
  Record<
    | 'adressat' | 'anlaggning' | 'arende' | 'atgardade' | 'avsyning' | 'bakgrund' | 'beslut' | 'bilagor' | 'brister'
    | 'datum' | 'ejUppfyllda' | 'forslag' | 'forvaring' | 'frist' | 'fullstandig' | 'giltigt' | 'godkandaPersoner'
    | 'grund' | 'handlaggare' | 'handlaggningstid' | 'hanteringsplats' | 'klagande' | 'krav' | 'kvalitetsgranskare'
    | 'lagrum' | 'meddelande' | 'motivering' | 'overklagan' | 'overklagatBeslut' | 'slag' | 'sokande' | 'till'
    | 'tillsynsdatum' | 'varor' | 'villkor' | 'yttrande',
    string
  >
>;

/**
 * Skapar beslut och brev. Mallarna och PDF:erna finns i ärendetjänsten (rtj-management), så att alla dokument
 * görs på samma sätt oavsett om de skapas av handläggaren eller av processen.
 */
export class DokumentService {
  private readonly api = new ExternalApiService(RTJ_MANAGEMENT_BASE_URL || '');

  private applicantName(stakeholders: Stakeholder[]): string {
    const a = stakeholders.find(s => s.role === 'APPLICANT') ?? stakeholders[0];
    if (!a) return '';
    return a.organizationName || `${a.firstName ?? ''} ${a.lastName ?? ''}`.trim();
  }

  /** Assemble the template parameters (personnummer is always masked). */
  public buildDecisionParams(ctx: DecisionContext): Record<string, unknown> {
    const { errand, details, sotningsobjekt, stakeholders, decisions, approved, decisionText, decidedBy } = ctx;
    const latestDecision = (decisions ?? [])
      .slice()
      .sort((a, b) => (b.created ?? '').localeCompare(a.created ?? ''))[0];
    const decisionDateSource = latestDecision?.created ?? errand.modified;
    const decisionDate = new Date(decisionDateSource ?? Date.now()).toLocaleDateString('sv-SE');
    const pnSource = details?.personnummer ?? stakeholders.find(s => s.externalIdType === 'PERSON')?.externalId;

    return {
      decisionDate,
      errandNumber: errand.errandNumber ?? errand.id ?? '',
      decisionId: latestDecision?.id ?? errand.id ?? '',
      applicantName: this.applicantName(stakeholders),
      personnummer: maskPersonNumber(pnSource) ?? '',
      fastighetsbeteckning: details?.fastighetsbeteckning ?? '',
      propertyAddress: details?.propertyAddress ?? '',
      approved,
      sotningsobjekt: sotningsobjekt.map(o => ({
        typ: o.typ ?? '',
        fabrikat: o.fabrikat ?? '',
        tillverkningsar: o.tillverkningsar ?? '',
        bransleslag: o.bransleslag ?? '',
        branslemangd: o.branslemangd ?? '',
        sotningsintervallVeckor: o.sotningsintervallVeckor ?? '',
      })),
      decisionText: decisionText ?? details?.motivering ?? '',
      decidedBy: decidedBy ?? errand.assignedUserId ?? '',
    };
  }

  private async render(format: 'html' | 'pdf', template: string, parameters: Record<string, unknown>): Promise<Buffer> {
    const res = await this.api.post<ArrayBuffer>(
      `/${MUNICIPALITY_ID}/${RTJ_NAMESPACE || 'EGENSOTNING'}/documents/${format}`,
      { template, parameters },
      {
        responseType: 'arraybuffer',
        headers: { Accept: `${format === 'pdf' ? 'application/pdf' : 'text/html'}, application/problem+json` },
      },
    );
    return Buffer.from(res.data);
  }

  /** Rendered decision as an HTML string (for the preview dialog). */
  public async renderHtml(ctx: DecisionContext): Promise<string> {
    return (await this.render('html', 'egensotning-beslut', this.buildDecisionParams(ctx))).toString('utf8');
  }

  /** Rendered decision as a PDF buffer. */
  public async renderPdf(ctx: DecisionContext): Promise<Buffer> {
    return this.render('pdf', 'egensotning-beslut', this.buildDecisionParams(ctx));
  }

  /** Beslut och brev i övriga flöden: tillstånd, tillsyn, remiss, överklagande och återkallelse. */
  public async renderTillstandPdf(uppgifter: DokumentUppgifter): Promise<Buffer> {
    return this.render('pdf', 'raddningstjansten-tillstand-beslut', uppgifter);
  }
}
