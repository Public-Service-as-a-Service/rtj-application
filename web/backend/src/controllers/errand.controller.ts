import {
  BodyParam,
  Controller,
  Get,
  Param,
  Post,
  Put,
  QueryParam,
  Req,
  Res,
  UploadedFiles,
  UseBefore,
} from 'routing-controllers';
import { Request, Response } from 'express';
import multer from 'multer';

import { egensotningValidityWarningDays } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ARTILLSTANDSSLAG, ErrandService, TILLSTAND_TYPER } from '@services/errand.service';
import { EngagementService } from '@services/engagement.service';
import { anteckningstext, raknaLage, TillstandLage, TillstandService, Permit } from '@services/tillstand.service';
import { NotisService } from '@services/notis.service';
import { ProcessService } from '@services/process.service';
import { beslutaMedDokument } from '@utils/beslutsdokument';
import { AnlaggningService } from '@services/anlaggning.service';
import { arendefunktioner, Arendefunktioner, AVSLUTADE } from '@services/arendefunktioner.service';
import { aterkallaEgenSotning } from '@services/aterkallelse.service';
import { remissreglerFor } from '@/config/forbund';
import { lansstyrelseForArende } from '@services/lansstyrelse.service';
import { farSeSekretess, harSakomrade, organisation, Sekretess, sekretessFor } from '@services/behorighet.service';
import { lasTillsynshandelser, TILLSYN_TYP, tillsynLage, TillsynLage, TillsynHandelse } from '@services/tillsyn.service';
import { DecisionContext, DokumentService } from '@services/dokument.service';
import { SessionUser } from '@interfaces/user.interface';
import {
  Attachment,
  Decision,
  EgensotningApplication,
  EgensotningDetails,
  Errand,
  Note,
  Notification,
  Sotningsobjekt,
  Stakeholder,
  StatisticsResponse,
  StatusHistoryEntry,
} from '@/data-contracts/rtj-management/data-contracts';

import { maskPersonNumber, maskReporterUserId } from '@utils/util';
import { buildErrandFilter, parseStatuses } from '@utils/errand-filter';
import { kommunForFastighet } from '@utils/kommun';
import { logger } from '@utils/logger';

const MAX_UPLOAD_BYTES = 25 * 1024 * 1024; // 25 MB (foton från mobilen)

/** Stored decision documents are named "Beslut-<errandNumber>.pdf". */
const DECISION_FILE_PREFIX = 'Beslut-';

/** The egensotning errand type (module). Used to scope statistics to egensotning. */
const EGENSOTNING_TYPE_SLUG = 'EGENSOTNING';

/**
 * A stored decision document is now tagged category=DECISION; the filename prefix
 * is kept as a fallback for documents stored before that category existed.
 */
const isDecisionAttachment = (a: Attachment): boolean =>
  a.category === 'DECISION' || (a.fileName ?? '').startsWith(DECISION_FILE_PREFIX);

/**
 * Author used for notes recording the applicant's own actions (updates,
 * kompletteringar). It is the marker that makes a note citizen-visible — the
 * applicant never sees handläggare-authored notes.
 */
const APPLICANT_NOTE_AUTHOR = 'Sökande';

/** An errand whose decision has been made can no longer be edited by the citizen. */
const TERMINAL_STATUSES = ['DECIDED', 'REJECTED'];

interface UploadedFileType {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
}

/**
 * An egensotning application carries two typed file parts. multer's `.fields()`
 * is used (not routing-controllers' `@UploadedFile`, whose underlying `.single()`
 * would reject the second field as "Unexpected field"). Parsed parts land on
 * `req.files` keyed by field name; the JSON `application` field lands on req.body.
 */
const applicationUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  // Filnamn med å, ä, ö och tankstreck läses som UTF-8 (standard är Latin-1, som förvränger dem).
  defParamCharset: 'utf8',
}).fields([
  { name: 'brandskyddskontroll', maxCount: 1 },
  { name: 'utbildningsintyg', maxCount: 1 },
]);

/** Ansökan om tillstånd: bilagorna kommer som en lista `files`. */
const tillstandUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_UPLOAD_BYTES },
  defParamCharset: 'utf8',
}).array('files', 10);

/**
 * Egen sotning (sprintens restlista): fastigheten ska ligga i förbundets kommuner (I4), och den som inte
 * äger fastigheten ska förklara sin koppling till den (R4).
 */
function kontrolleraEgensotning(a: EgensotningApplication) {
  const { kommuner } = organisation();
  if (!kommunForFastighet(a.fastighetsbeteckning, kommuner)) {
    throw new HttpException(400, `Fastigheten ligger inte i ${kommuner.join(', ').replace(/, ([^,]*)$/, ' eller $1')}. Kontakta räddningstjänsten i den kommun där fastigheten ligger.`);
  }
  if (a.ownsProperty === false && !String(a.ownershipMotivation ?? '').trim()) {
    throw new HttpException(400, 'Beskriv din koppling till fastigheten, eftersom du inte äger den');
  }
}

/**
 * Obligatoriska uppgifter i ansökan om tillstånd (samma regler som formuläret): e-post, hanteringsplats
 * (fastighet eller koordinater, utom vid överföring), minst en vara med namn och mängd, och minst en
 * föreståndare. Alla personer ska ha namn och personnummer, eftersom de prövas.
 */
function kontrolleraTillstandsansokan(slag: string, a: Record<string, unknown>) {
  const fel = (m: string) => {
    throw new HttpException(400, m);
  };
  if (!/^\S+@\S+\.\S+$/.test(String(a.applicantEmail ?? ''))) fel('Ange en giltig e-postadress');
  const tillagg = (a.tillagg ?? {}) as { subtyp?: string; koordinater?: { n?: string; e?: string } };
  if (tillagg.subtyp !== 'OVERFORING' && !String(a.fastighetsbeteckning ?? '').trim() && !(tillagg.koordinater?.n && tillagg.koordinater?.e)) fel('Ange fastighetsbeteckning eller koordinater');
  const varor = (a.products as { productName?: string; quantity?: number }[] | undefined) ?? [];
  if (varor.length === 0) fel('Ange minst en vara');
  for (const v of varor) {
    if (!v.productName?.trim()) fel('Varje vara behöver ett namn');
    if (!(typeof v.quantity === 'number' && v.quantity > 0)) fel(`Ange mängd för ${v.productName}`);
  }
  const personer = ((slag === 'explosiv-vara' ? a.persons : a.responsiblePersons) as { role?: string; firstName?: string; lastName?: string; personnummer?: string }[] | undefined) ?? [];
  if (personer.length === 0) fel('Ange minst en föreståndare');
  for (const p of personer) {
    const namn = [p.firstName, p.lastName].filter(Boolean).join(' ').trim();
    if (!p.firstName?.trim() || !p.lastName?.trim()) fel('Varje person behöver förnamn och efternamn');
    if (!/^(\d{2})?\d{6}\d{4}$/.test(String(p.personnummer ?? '').replace(/\D/g, ''))) fel(`Ange ett giltigt personnummer för ${namn}`);
  }
  if (slag === 'explosiv-vara' && !personer.some(p => p.role === 'RESPONSIBLE_PERSON')) fel('Ansökan behöver minst en föreståndare');
}

/** Aggregated view of everything the detail pages render. */
interface ErrandDetail {
  /** Länsstyrelsen som ärendets beslut överklagas till. */
  lansstyrelse?: string;
  /** Gällande sekretessmarkering (bara till handläggare). */
  sekretess?: Sekretess | null;
  /** Svar senast, tid, meddelanden, logg och frist (tid och logg bara till handläggare). */
  arendefunktioner?: Arendefunktioner;
  /** Överklaganden av ärendets beslut. */
  overklaganden?: { id?: string; errandNumber?: string }[];
  /** Ändringsärende: anläggningen som den ser ut nu. */
  anlaggningNu?: unknown;
  /** Händelserna i remissyttrande, tips och dokumentation. */
  handelser?: TillsynHandelse[];
  /** Samråd före föreläggande: om det föreslås och skickade samråd. */
  tillsynSamrad?: { foreslas: boolean; remisser: unknown[] };
  /** Tillsynens läge (protokoll, brister, kommunicering, beslut). */
  tillsynLage?: TillsynLage | null;
  /** Anläggningen som ärendet hör till. */
  anlaggning?: { id: string; namn: string } | null;
  /** Tillstånd för brandfarlig eller explosiv vara: typens uppgifter och varor. Saknas för egen sotning. */
  tillstand?: { details: unknown; goods: unknown[] } | null;
  /** Handläggningens läge för ett tillstånd (bara till handläggare). */
  tillstandLage?: TillstandLage | null;
  /** Vart remisser skickas (bara till handläggare). */
  remissregler?: ReturnType<typeof remissreglerFor>;
  /** Utfärdade tillstånd (till handläggare och sökande). */
  tillstandBeslut?: Permit[];
  /** Begäran om komplettering som väntar på den sökande (bara till sökanden). */
  tillstandKomplettering?: { text: string; begard: string } | null;
  /** Ansökans uppgifter som ärendetjänsten saknar fält för (till sökanden; handläggaren har dem i läget). */
  tillstandTillagg?: unknown;
  /** Dokument från räddningstjänsten till sökanden, till exempel mottagningsbevis. */
  tillstandDokument?: { id?: string; fileName?: string; typ: string; datum: string | null }[];
  /** Senaste dag för beslut (tre månader från fullständig ansökan, 17 § FBE), till sökanden. */
  tillstandBeslutSenast?: string | null;
  errand: Errand;
  details: EgensotningDetails | null;
  sotningsobjekt: Sotningsobjekt[];
  stakeholders: Stakeholder[];
  attachments: Attachment[];
  statusHistory: StatusHistoryEntry[];
  decisions: Decision[];
  notes: Note[];
}

/** A citizen errand-list row, enriched with the egensotning validity window. */
interface CitizenErrandListItem extends Errand {
  validFrom?: string;
  validUntil?: string;
  revokedAt?: string;
}

@Controller()
export class ErrandController {
  private readonly errandService = new ErrandService();
  private readonly dokumentService = new DokumentService();

  private citizenUserId(user: SessionUser): string {
    return `medborgare-${user.personNumber}`;
  }

  // ---- Personal-number masking (never expose a full personnummer to the client) ----

  private sanitizeErrand(e: Errand): Errand {
    return { ...e, reporterUserId: maskReporterUserId(e.reporterUserId) };
  }

  private sanitizeDetails(d: EgensotningDetails | null): EgensotningDetails | null {
    return d ? { ...d, personnummer: maskPersonNumber(d.personnummer) } : d;
  }

  private sanitizeStakeholders(list: Stakeholder[]): Stakeholder[] {
    return list.map(s =>
      s.externalIdType === 'PERSON' ? { ...s, externalId: maskPersonNumber(s.externalId) } : s,
    );
  }

  private sanitizeNotifications(list: Notification[]): Notification[] {
    return list.map(n => ({
      ...n,
      ownerId: maskReporterUserId(n.ownerId),
      createdBy: maskReporterUserId(n.createdBy),
    }));
  }

  /** Throws unless the logged-in citizen owns the errand. */
  private async assertCitizenOwns(id: string, user: SessionUser): Promise<Errand> {
    if (user.type !== 'citizen' || !user.personNumber) {
      throw new HttpException(403, 'FORBIDDEN');
    }
    const errand = await this.errandService.getErrand(id);
    if (errand.reporterUserId !== this.citizenUserId(user)) {
      throw new HttpException(403, 'FORBIDDEN');
    }
    return errand;
  }

  /**
   * Fetch the full detail aggregate; tolerate sub-resources that fail/are empty.
   * For a citizen, handläggare identities are stripped (the applicant must not
   * see who is handling their errand).
   */
  private async buildDetail(errand: Errand, audience: 'citizen' | 'admin'): Promise<ErrandDetail> {
    const id = errand.id!;
    const [details, sotningsobjekt, stakeholders, attachments, statusHistory, decisions, notes, tillstand] =
      await Promise.all([
        // Uppgifterna om egen sotning finns bara för egen sotning; för andra typer svarar ärendetjänsten med fel.
        errand.typeSlug === EGENSOTNING_TYPE_SLUG ? this.errandService.getDetails(id).catch(() => null) : Promise.resolve(null),
        errand.typeSlug === EGENSOTNING_TYPE_SLUG ? this.errandService.getSotningsobjekt(id).catch(() => []) : Promise.resolve([]),
        this.errandService.getStakeholders(id).catch(() => []),
        this.errandService.listAttachments(id).catch(() => []),
        this.errandService.getStatusHistory(id).catch(() => []),
        this.errandService.getDecisions(id).catch(() => []),
        this.errandService.getNotes(id).catch(() => []),
        this.errandService.getTillstand(id, errand.typeSlug).catch(() => null),
      ]);

    const anl = new AnlaggningService().forArende(id);
    const overklaganden = lasTillsynshandelser(notes)
      .filter(x => x.typ === 'OVERKLAGAD')
      .map(x => ({ id: x.text, errandNumber: (x as unknown as { referens?: string }).referens }));
    const start = lasTillsynshandelser(notes).find(x => x.typ === ('OVERKLAGAN_START' as never)) as unknown as { beslutErrandId?: string; beslutTyp?: string } | undefined;
    const common = {
      // Överklagandet prövas av länsstyrelsen för det ärende som är överklagat.
      lansstyrelse: await lansstyrelseForArende(start?.beslutErrandId ? { id: start.beslutErrandId, typeSlug: start.beslutTyp } : errand),
      arendefunktioner: arendefunktioner(errand, notes, statusHistory, decisions, audience === 'admin'),
      overklaganden,
      tillstand,
      anlaggning: anl ? { id: anl.id, namn: anl.namn, kommun: anl.kommun } : null,
      details: this.sanitizeDetails(details),
      sotningsobjekt,
      stakeholders: this.sanitizeStakeholders(stakeholders),
      // The rendered decision document is surfaced via the decision endpoints,
      // not mixed in with the applicant's uploaded attachments.
      attachments: attachments.filter(a => !isDecisionAttachment(a)),
    };

    // Överklagande: händelserna (den som överklagat ser inte handläggarens anteckningar)
    if (errand.typeSlug === 'OVERKLAGAN') {
      const handelser = lasTillsynshandelser(notes);
      if (audience === 'citizen') {
        return { ...common, errand: { ...this.sanitizeErrand(errand), assignedUserId: undefined }, statusHistory: statusHistory.map(h => ({ ...h, changedBy: undefined })), decisions: decisions.map(d => ({ ...d, createdBy: undefined })), notes: [], handelser: handelser.map(x => ({ ...x, av: undefined, avNamn: undefined })) };
      }
      return { ...common, errand: this.sanitizeErrand(errand), statusHistory, decisions, notes: notes.map(n => ({ ...n, body: anteckningstext(n.body) })), handelser };
    }

    // Ändringsärende: händelserna och anläggningen som den ser ut nu (för jämförelse före och efter)
    if (errand.typeSlug === 'ANDRING') {
      const handelser = lasTillsynshandelser(notes);
      if (audience === 'citizen') {
        return { ...common, errand: { ...this.sanitizeErrand(errand), assignedUserId: undefined }, statusHistory: statusHistory.map(h => ({ ...h, changedBy: undefined })), decisions: decisions.map(d => ({ ...d, createdBy: undefined })), notes: [], handelser: handelser.filter(x => x.typ === 'ANDRING_START' || x.typ === 'ANDRING_BESLUT') };
      }
      const anlNu = anl ? new AnlaggningService().hamta(anl.id) : undefined;
      return { ...common, errand: this.sanitizeErrand(errand), statusHistory, decisions, notes: notes.map(n => ({ ...n, body: anteckningstext(n.body) })), handelser, anlaggningNu: anlNu ?? null };
    }

    // Remissyttrande, tips och dokumentation: händelserna i ärendet (bara till handläggare)
    if (['REMISSYTTRANDE', 'TIPS', 'DOKUMENTATION'].includes(errand.typeSlug ?? '')) {
      if (audience === 'citizen') throw new HttpException(403, 'FORBIDDEN');
      return { ...common, errand: this.sanitizeErrand(errand), statusHistory, decisions, notes: notes.map(n => ({ ...n, body: anteckningstext(n.body) })), handelser: lasTillsynshandelser(notes) };
    }

    // Tillsyn: protokoll, brister, kommunicering, yttranden och beslut
    if (errand.typeSlug === TILLSYN_TYP) {
      const lage = tillsynLage(notes);
      // Samråd före föreläggande föreslås när anläggningen omfattas av bilagans punkt 10–11.
      const anlFull = anl ? new AnlaggningService().hamta(anl.id) : undefined;
      const samradForeslas = !!anlFull?.grund.bilaga.some(n => n === 10 || n === 11);
      const samrad = await new TillstandService().remisser(id).catch(() => []);
      const synliga = notes.map(n => ({ ...n, body: anteckningstext(n.body) }));
      if (audience === 'citizen') {
        return {
          ...common,
          errand: { ...this.sanitizeErrand(errand), assignedUserId: undefined },
          statusHistory: statusHistory.map(h => ({ ...h, changedBy: undefined })),
          decisions: decisions.map(d => ({ ...d, createdBy: undefined })),
          notes: synliga.filter(n => n.author === APPLICANT_NOTE_AUTHOR),
          // Verksamheten ser brister och krav först när de har kommunicerats.
          tillsynLage: lage.kommunicering
            ? { ...lage, protokoll: null, forslag: null, senasteGranskning: null, beslutshinder: null, utskick: null, start: lage.start ? { ...lage.start, av: undefined } : null }
            : null,
        };
      }
      // Samråd i tillsynen har ingen koppling till mottagaren än. Det registreras bara i ärendet.
      return { ...common, errand: this.sanitizeErrand(errand), statusHistory, decisions, notes: synliga, tillsynLage: lage, tillsynSamrad: { foreslas: samradForeslas, remisser: samrad.map(r => ({ ...r, utskick: 'SIMULERAD' })) } };
    }

    // Tillstånd: remisser, utfärdade tillstånd och handläggningens läge
    if (tillstand) {
      const tjanst = new TillstandService();
      const [remisser, permits] = await Promise.all([tjanst.remisser(id).catch(() => []), tjanst.tillstand(id).catch(() => [])]);
      const lage = raknaLage(errand, notes, remisser, permits);
      // Den kopplade tillsynens läge (riktlinjen 3.8.1): protokoll och beslut.
      if (lage.koppladTillsyn && audience !== 'citizen') {
        const [te, tn] = await Promise.all([this.errandService.getErrand(lage.koppladTillsyn.id).catch(() => null), this.errandService.getNotes(lage.koppladTillsyn.id).catch(() => [])]);
        const tl = tillsynLage(tn);
        lage.koppladTillsyn = { ...lage.koppladTillsyn, status: te?.status, protokoll: !!tl.protokoll, beslutad: !!tl.beslut, utfall: (tl.beslut as { utfall?: string } | null)?.utfall };
      }
      const synligaNotes = notes.map(n => ({ ...n, body: anteckningstext(n.body) }));
      if (audience === 'citizen') {
        return {
          ...common,
          errand: { ...this.sanitizeErrand(errand), assignedUserId: undefined },
          statusHistory: statusHistory.map(h => ({ ...h, changedBy: undefined })),
          decisions: decisions.map(d => ({ ...d, createdBy: undefined })),
          notes: synligaNotes.filter(n => n.author === APPLICANT_NOTE_AUTHOR),
          tillstandBeslut: permits,
          // Den sökande ser bara begäran om komplettering och ansökans uppgifter, inte handläggningens interna läge.
          tillstandKomplettering: lage.komplettering,
          tillstandTillagg: lage.tillagg,
          // Dokument från räddningstjänsten (mottagningsbevis) och när beslut senast fattas.
          tillstandDokument: [
            ...attachments
              .filter(a => a.id && lage.handlingar[a.id]?.sammanhang === 'MOTTAGNINGSBEVIS')
              .map(a => ({ id: a.id, fileName: a.fileName, typ: 'Mottagningsbevis', datum: lage.fullstandigDatum })),
            // Föreläggande om komplettering (riktlinjen 3.6.2).
            ...lage.handelser.filter(h => h.typ === 'FORELAGGANDE_KOMPLETTERING' && h.bilagor?.length)
              .map(h => ({ id: h.bilagor![0].id, fileName: h.bilagor![0].namn, typ: 'Föreläggande om komplettering', datum: h.tid.slice(0, 10) })),
          ],
          tillstandBeslutSenast: lage.beslutad ? null : lage.fristDatum,
        };
      }
      return { ...common, errand: this.sanitizeErrand(errand), statusHistory, decisions, notes: synligaNotes, tillstandLage: lage, tillstandBeslut: permits, remissregler: remissreglerFor(anl?.kommun) };
    }

    if (audience === 'citizen') {
      // Hide who is handling the errand from the applicant. Only the applicant's
      // own notes (their updates/kompletteringar) are shown — never handläggare notes.
      // The Eneo validation reasoning is for the handläggare, not the applicant.
      return {
        ...common,
        details: common.details ? { ...common.details, documentValidationDetail: undefined } : common.details,
        errand: { ...this.sanitizeErrand(errand), assignedUserId: undefined },
        statusHistory: statusHistory.map(h => ({ ...h, changedBy: undefined })),
        decisions: decisions.map(d => ({ ...d, createdBy: undefined })),
        notes: notes.filter(n => n.author === APPLICANT_NOTE_AUTHOR),
      };
    }

    return {
      ...common,
      errand: this.sanitizeErrand(errand),
      statusHistory,
      decisions,
      notes: notes.map(n => ({ ...n, body: anteckningstext(n.body) })),
    };
  }

  // ================= Citizen =================

  /**
   * Citizen submits a complete application in one multipart call: the JSON
   * `application` field plus the two typed file parts `brandskyddskontroll`
   * and `utbildningsintyg` (both required).
   */
  @Post('/citizen/applications')
  @UseBefore(authMiddleware, applicationUpload)
  async submitApplication(
    @Req() req: Request,
    @BodyParam('application') applicationJson: string,
  ): Promise<{ id: string }> {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) {
      throw new HttpException(403, 'FORBIDDEN');
    }

    const filesByField = req.files as Record<string, UploadedFileType[]> | undefined;
    const brandskyddskontroll = filesByField?.brandskyddskontroll?.[0];
    const utbildningsintyg = filesByField?.utbildningsintyg?.[0];
    if (!brandskyddskontroll || !utbildningsintyg) {
      throw new HttpException(400, 'Både brandskyddskontroll och utbildningsintyg krävs');
    }

    let application: EgensotningApplication;
    try {
      application = JSON.parse(applicationJson);
    } catch {
      throw new HttpException(400, 'Ansökan kunde inte läsas');
    }

    // Authoritative identity from the session — never trust the client for these.
    kontrolleraEgensotning(application);
    application.personnummer = user.personNumber;
    application.reporterUserId = this.citizenUserId(user);

    const id = await this.errandService.submitApplication(application, { brandskyddskontroll, utbildningsintyg });
    // Anläggningen: ärendet kopplas till bostaden på fastigheten, annars skapas den med eldstäderna (punkt 4).
    try {
      const nummer = await this.errandService.getErrand(id).then(e => e.errandNumber).catch(() => undefined);
      new AnlaggningService().franAnsokan({
        errandId: id,
        errandNumber: nummer,
        namn: `Bostad ${application.propertyAddress ?? application.fastighetsbeteckning}`,
        typ: 'Småhus',
        lag: 'LSO',
        fastighet: application.fastighetsbeteckning,
        adress: application.propertyAddress ?? '',
        postort: application.applicantCity ?? '',
        person: { namn: [application.applicantFirstName, application.applicantLastName].filter(Boolean).join(' '), pnr: user.personNumber ?? '' },
        sotningsobjekt: (application.sotningsobjekt ?? []).map(s => String((s as { beskrivning?: string; typ?: string }).beskrivning ?? (s as { typ?: string }).typ ?? 'Eldstad')),
      });
    } catch (e) {
      logger.warn(`Anläggningen kunde inte kopplas för egen sotning ${id}: ${(e as Error).message}`);
    }
    return { id };
  }

  /**
   * Ansökan om tillstånd för explosiv eller brandfarlig vara. Sökanden är ett företag där den
   * inloggade personen är firmatecknare; det kontrolleras mot företagsengagemangen och litas inte på klienten.
   */
  @Post('/citizen/applications/:slag')
  @UseBefore(authMiddleware, tillstandUpload)
  async submitTillstand(
    @Param('slag') slag: string,
    @Req() req: Request,
    @BodyParam('application') applicationJson: string,
  ): Promise<{ id: string }> {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) {
      throw new HttpException(403, 'FORBIDDEN');
    }
    if (!ARTILLSTANDSSLAG(slag)) {
      throw new HttpException(404, 'Okänd ansökan');
    }
    let application: Record<string, unknown>;
    try {
      application = JSON.parse(applicationJson);
    } catch {
      throw new HttpException(400, 'Ansökan kunde inte läsas');
    }
    const files = (req.files as UploadedFileType[] | undefined) ?? [];
    if (files.length === 0) {
      throw new HttpException(400, 'Minst en bilaga krävs');
    }
    kontrolleraTillstandsansokan(slag, application);
    const engagemang = await new EngagementService().getEngagements(user.personNumber).catch(() => []);
    const foretag = engagemang.find(e => e.organizationNumber === application.organizationNumber && (e.isAuthorizedSignatory || e.isSoleTrader));
    if (!foretag) {
      throw new HttpException(403, 'Du kan bara söka för ett företag där du är firmatecknare');
    }
    application.companyName = foretag.name ?? application.companyName;
    application.reporterUserId = this.citizenUserId(user);
    // Uppgifter som ärendetjänsten saknar fält för (punkt 37–41) skickas inte dit utan sparas som en händelse.
    const tillagg = application.tillagg as Record<string, unknown> | undefined;
    delete application.tillagg;
    const id = await this.errandService.submitTillstand(slag, application, files);
    // Anläggningen: ärendet kopplas till befintlig anläggning på fastigheten, annars skapas en ny (punkt 4).
    // Överföring har ingen hanteringsplats och kopplas inte.
    if ((tillagg as { subtyp?: string } | undefined)?.subtyp !== 'OVERFORING') {
      try {
        const verksamhet = String(application.verksamhetstyp ?? '');
        const typ = slag === 'explosiv-vara'
          ? application.typAvHantering === 'STORAGE' ? 'Förråd explosiv vara' : 'Sprängarbetsplats'
          : ({ FUEL_STATION: 'Drivmedelsstation', RESTAURANT: 'Restaurang', RETAIL: 'Butik' } as Record<string, string>)[verksamhet] ?? 'Övrig verksamhet';
        const nummer = await this.errandService.getErrand(id).then(e => e.errandNumber).catch(() => undefined);
        new AnlaggningService().franAnsokan({
          errandId: id,
          errandNumber: nummer,
          namn: `${foretag.name ?? 'Företag'} – ${String(application.handlingLocationAddress ?? application.fastighetsbeteckning ?? '')}`,
          typ,
          lag: 'LBE',
          fastighet: String(application.fastighetsbeteckning ?? ''),
          adress: [application.handlingLocationAddress, application.handlingLocationCity].filter(Boolean).join(', '),
          postort: String(application.handlingLocationCity ?? ''),
          foretag: { namn: foretag.name ?? '', orgnr: foretag.organizationNumber ?? '' },
          koordinater: (tillagg as { koordinater?: { n: string; e: string } } | undefined)?.koordinater ?? null,
        });
      } catch (e) {
        logger.warn(`Anläggningen kunde inte kopplas för ${id}: ${(e as Error).message}`);
      }
    }
    if (tillagg) {
      await new TillstandService()
        .handelse(id, { typ: 'ANSOKAN_TILLAGG', tillagg }, 'Ansökans uppgifter om slag av ansökan, hanteringsplats och varor.', 'Ansökan')
        .catch(e => logger.warn(`Ansökans tillägg kunde inte sparas för ${id}: ${(e as Error).message}`));
    }
    logger.info(`Tillståndsansökan (${slag}) inlämnad: ${id}`);
    const notiser = new NotisService();
    const typtext = slag === 'explosiv-vara' ? 'explosiv vara' : 'brandfarlig vara';
    await notiser.skapaTill(id, notiser.handlaggare(), `Nytt ärende: ansökan om tillstånd för ${typtext} från ${foretag.name ?? 'ett företag'}`, String(application.reporterUserId), 'CREATE');
    return { id };
  }

  /** Client config for the citizen UI (e.g. when to warn about expiring beslut). */
  @Get('/citizen/config')
  @UseBefore(authMiddleware)
  citizenConfig(@Res() res: Response) {
    return res.json({ validityWarningDays: egensotningValidityWarningDays() });
  }

  /**
   * Citizen lists their own errands. Decided errands are enriched with the
   * egensotning validity window (validFrom/validUntil/revokedAt) so "Mina beslut"
   * can show it without fetching each errand's full detail.
   */
  @Get('/citizen/errands')
  @UseBefore(authMiddleware)
  async listMine(
    @Req() req: Request,
    @QueryParam('status') status?: string,
    @QueryParam('title') title?: string,
    @QueryParam('from') from?: string,
    @QueryParam('to') to?: string,
    @QueryParam('typeSlug') typeSlug?: string,
  ): Promise<CitizenErrandListItem[]> {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) {
      throw new HttpException(403, 'FORBIDDEN');
    }
    // Always scoped to the citizen's own errands; the rest is optional filtering.
    const filter = buildErrandFilter({
      reporterUserId: this.citizenUserId(user),
      statuses: parseStatuses(status),
      title,
      from,
      to,
      typeSlug,
    });
    const result = await this.errandService.findErrands({ filter, size: 50 });
    const errands = (result.errands ?? []).map(e => this.sanitizeErrand(e));

    return Promise.all(
      errands.map(async (e): Promise<CitizenErrandListItem> => {
        if (!e.id || !TERMINAL_STATUSES.includes(e.status ?? '')) return e;
        const details = await this.errandService.getDetails(e.id).catch(() => null);
        if (!details) return e;
        return { ...e, validFrom: details.validFrom, validUntil: details.validUntil, revokedAt: details.revokedAt };
      }),
    );
  }

  /** Citizen reads the full detail of their own errand. */
  @Get('/citizen/errands/:id')
  @UseBefore(authMiddleware)
  async citizenDetail(@Param('id') id: string, @Req() req: Request): Promise<ErrandDetail> {
    const errand = await this.assertCitizenOwns(id, req.session.user!);
    return this.buildDetail(errand, 'citizen');
  }

  /** Citizen downloads an attachment from their own errand. */
  @Get('/citizen/errands/:id/attachments/:attachmentId/file')
  @UseBefore(authMiddleware)
  async citizenDownload(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    await this.assertCitizenOwns(id, req.session.user!);
    return this.streamAttachment(id, attachmentId, res);
  }

  /** Citizen views/downloads the decision document (PDF) for their own errand. */
  @Get('/citizen/errands/:id/decision/pdf')
  @UseBefore(authMiddleware)
  async citizenDecisionPdf(
    @Param('id') id: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    const errand = await this.assertCitizenOwns(id, req.session.user!);
    return this.streamDecisionPdf(errand, res);
  }

  /**
   * Citizen supplements an errand that awaits completion: uploads the requested
   * document(s) and triggers a re-verification via `komplettering-received`.
   */
  @Post('/citizen/errands/:id/supplement')
  @UseBefore(authMiddleware)
  async supplement(
    @Param('id') id: string,
    @Req() req: Request,
    @UploadedFiles('files', { required: false, options: { limits: { fileSize: MAX_UPLOAD_BYTES }, defParamCharset: 'utf8' } })
    files: UploadedFileType[],
  ): Promise<{ status: string }> {
    const errand = await this.assertCitizenOwns(id, req.session.user!);
    // Ett avgjort ärende får inte granskas på nytt.
    if (AVSLUTADE.includes(errand.status ?? '')) {
      throw new HttpException(409, 'Ärendet är avgjort och kan inte kompletteras. Skicka ett meddelande i stället.');
    }
    if (!files || files.length === 0) {
      throw new HttpException(400, 'Välj minst en fil');
    }
    // Tillstånd: kompletteringen sparas med sina handlingar, ärendet går tillbaka till handläggaren och hen får en notis.
    if (errand.typeSlug && TILLSTAND_TYPER[errand.typeSlug]) {
      const tjanst = new TillstandService();
      const bilagor = [];
      for (const file of files) bilagor.push(await tjanst.laddaUpp(id, file));
      await tjanst.handelse(id, { typ: 'KOMPLETTERING_INKOMMEN' }, 'Skickade in komplettering', APPLICANT_NOTE_AUTHOR);
      await tjanst.handelse(id, { typ: 'HANDLINGAR', sammanhang: 'KOMPLETTERING', bilagor }, `Komplettering: ${bilagor.map(b => b.namn).join(', ')}`, APPLICANT_NOTE_AUTHOR);
      if (errand.status === 'AWAITING_SUPPLEMENTATION') await tjanst.status(id, 'REGISTERED').catch(e => logger.warn(`Status efter komplettering: ${(e as Error).message}`));
      const notiser = new NotisService();
      await notiser.skapaTill(id, errand.assignedUserId ? [errand.assignedUserId] : notiser.handlaggare(), `Sökanden har kompletterat ${errand.errandNumber ?? 'ärendet'}`, errand.reporterUserId ?? 'sokande');
      await new ProcessService(this.errandService).kompletteringInkommen(id);
      return { status: 'ok' };
    }
    for (const file of files) {
      await this.errandService.addAttachment(id, file);
    }
    await this.errandService.sendProcessMessage(id, { messageName: 'komplettering-received' });
    await this.errandService
      .addNote(id, { author: APPLICANT_NOTE_AUTHOR, body: 'Skickade in komplettering' })
      .catch(e => logger.error(`Could not add supplement note for ${id}: ${(e as Error).message}`));
    return { status: 'ok' };
  }

  /** Citizen lists their notifications (across errands) for badges. */
  @Get('/citizen/notifications')
  @UseBefore(authMiddleware)
  async citizenNotifications(@Req() req: Request) {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) {
      throw new HttpException(403, 'FORBIDDEN');
    }
    const notes = await this.errandService.getNotificationsByOwner(this.citizenUserId(user));
    // Berikas med ärendets nummer och rubrik, så att Mina sidor kan visa beskeden i en lista.
    const ids = [...new Set(notes.map(n => n.errandId).filter((x): x is string => !!x))];
    const arenden = new Map(
      (await Promise.all(ids.map(eid => this.errandService.getErrand(eid).catch(() => null)))).filter((e): e is Errand => !!e).map(e => [e.id, e]),
    );
    // Påminnelse när ett tillstånd går ut inom sex månader (punkt 26, vårt förslag).
    const tjanst = new TillstandService();
    const sok = await this.errandService.findErrands({ size: 500 }).catch(() => ({ errands: [] as Errand[] }));
    const mina = (sok.errands ?? []).filter(e => e.reporterUserId === this.citizenUserId(user) && e.typeSlug && TILLSTAND_TYPER[e.typeSlug]);
    const sexManader = new Date(Date.now() + 183 * 86400000).toISOString().slice(0, 10);
    const paminnelser = (
      await Promise.all(
        mina.map(async e =>
          (await tjanst.tillstand(e.id!).catch(() => []))
            .filter(p => p.status !== 'REVOKED' && p.validUntil && p.validUntil <= sexManader)
            .map(p => ({ id: `utgar-${p.id}`, errandId: e.id, description: `Ditt tillstånd går ut ${p.validUntil}. Ansök om förnyat tillstånd i god tid.`, created: new Date().toISOString(), acknowledged: false, bevakning: true, errandNumber: e.errandNumber, errandTitle: e.title, typeSlug: e.typeSlug })),
        ),
      )
    ).flat();
    const olasta = notes.filter(n => !n.acknowledged).length;
    logger.info(`Notiser till sökande ${maskReporterUserId(this.citizenUserId(user))}: ${notes.length} sparade (${olasta} olästa), ${paminnelser.length} påminnelser`);
    return [
      ...paminnelser,
      ...this.sanitizeNotifications(notes).filter(n => !n.errandId || arenden.has(n.errandId)).map(n => ({
        ...n,
        errandNumber: arenden.get(n.errandId)?.errandNumber,
        errandTitle: arenden.get(n.errandId)?.title,
        typeSlug: arenden.get(n.errandId)?.typeSlug,
      })),
    ];
  }

  /** Citizen acknowledges notifications on their own errand. */
  @Put('/citizen/errands/:id/notifications/acknowledged')
  @UseBefore(authMiddleware)
  async citizenAck(@Param('id') id: string, @Req() req: Request): Promise<{ status: string }> {
    await this.assertCitizenOwns(id, req.session.user!);
    // Bara den sökandes egna notiser, så att handläggarnas notiser i samma ärende ligger kvar.
    await new NotisService().kvittera(id, this.citizenUserId(req.session.user!));
    return { status: 'ok' };
  }

  // ================= Admin =================

  @Get('/admin/errands')
  @UseBefore(authMiddleware, adminMiddleware)
  async listAll(
    @Req() req: Request,
    @QueryParam('page') page = 0,
    @QueryParam('size') size = 200,
    @QueryParam('status') status?: string,
    @QueryParam('title') title?: string,
    @QueryParam('applicant') applicant?: string,
    @QueryParam('from') from?: string,
    @QueryParam('to') to?: string,
    @QueryParam('typeSlug') typeSlug?: string,
  ) {
    const filter = buildErrandFilter({
      statuses: parseStatuses(status),
      title,
      applicant,
      from,
      to,
      typeSlug,
    });
    const result = await this.errandService.findErrands({ filter, page, size });
    const u = req.session.user!;
    // Behörighet per sakområde: ärenden utanför handläggarens sakområden visas inte (punkt 13).
    // Sekretessmarkerade ärenden visas med dold rubrik för den som inte får se dem (punkt 12).
    const synliga = (result.errands ?? []).filter(e => harSakomrade(e, u.username ?? '', u.groups));
    const errands = await Promise.all(
      synliga.map(async e => {
        const sek = sekretessFor(e, await this.errandService.getNotes(e.id!).catch(() => []));
        const ren = this.sanitizeErrand(e);
        if (!sek) return ren;
        return farSeSekretess(e, sek, u.username ?? '', u.groups) ? { ...ren, sekretess: sek.niva } : { ...ren, title: 'Sekretessmarkerat ärende', sekretess: sek.niva, dold: true };
      }),
    );
    return { ...result, errands };
  }

  /**
   * Workflow statistics for the dashboard. Scoped to a single errand type — the
   * egensotning module by default — so it stays correct as other modules are
   * added (pass ?typeSlug=… for those). Optional ?from/&to (ISO) date range.
   */
  @Get('/admin/statistics')
  @UseBefore(authMiddleware, adminMiddleware)
  async statistics(
    @QueryParam('typeSlug') typeSlug: string,
    @QueryParam('from') from: string,
    @QueryParam('to') to: string,
  ): Promise<StatisticsResponse> {
    return this.errandService.getStatistics({
      typeSlug: typeSlug || EGENSOTNING_TYPE_SLUG,
      from: from || undefined,
      to: to || undefined,
    });
  }

  @Get('/admin/errands/:id')
  @UseBefore(authMiddleware, adminMiddleware)
  async adminDetail(@Param('id') id: string, @Req() req: Request): Promise<ErrandDetail> {
    const errand = await this.errandService.getErrand(id);
    const sekretess = await this.kontrolleraAtkomst(errand, req, true);
    return { ...(await this.buildDetail(errand, 'admin')), sekretess };
  }

  /**
   * Åtkomst för handläggare: sakområde (punkt 13) och sekretess (punkt 12). Den som får läsa ett
   * sekretessmarkerat ärende loggas, en gång per dag och person.
   */
  private async kontrolleraAtkomst(errand: Errand, req: Request, loggaLasning = false): Promise<Sekretess | null> {
    const u = req.session.user!;
    if (!harSakomrade(errand, u.username ?? '', u.groups)) {
      throw new HttpException(403, 'Du har inte behörighet till ärenden inom det här sakområdet.');
    }
    const notes = await this.errandService.getNotes(errand.id!).catch(() => []);
    const sek = sekretessFor(errand, notes);
    if (!farSeSekretess(errand, sek, u.username ?? '', u.groups)) {
      logger.warn(`Nekad läsning av sekretessmarkerat ärende ${errand.errandNumber} för ${u.username}`);
      throw new HttpException(403, `Ärendet är sekretessmarkerat (nivå ${sek!.niva}). Bara den som handlägger det och chefen kan öppna det.`);
    }
    if (sek && loggaLasning) {
      const idag = new Date().toISOString().slice(0, 10);
      const h = lasTillsynshandelser(notes) as unknown as { typ: string; tid: string; av?: string }[];
      if (!h.some(x => x.typ === 'SEKRETESS_LAST' && x.av === u.username && x.tid.slice(0, 10) === idag)) {
        const namn = (u.name ?? u.username ?? '').replace(/\s*\((admin|editor|viewer)\)\s*$/, '');
        await new TillstandService().handelse(errand.id!, { typ: 'SEKRETESS_LAST' as never, av: u.username, avNamn: namn } as never, `Sekretessmarkerat ärende läst av ${namn}.`, namn).catch(() => undefined);
      }
    }
    return sek;
  }

  /**
   * Admin assigns themselves as the handläggare. Taking on an errand also moves
   * it to status ONGOING ("Pågående"). A decided/rejected errand is terminal —
   * its handläggare can no longer be changed.
   */
  @Post('/admin/errands/:id/assign')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async assignSelf(@Param('id') id: string, @Req() req: Request): Promise<{ status: string }> {
    const user = req.session.user!;
    const userId = user.username ?? '';

    const errand = await this.errandService.getErrand(id);
    if (errand.status === 'DECIDED' || errand.status === 'REJECTED') {
      throw new HttpException(409, 'Cannot change the handläggare of a decided/rejected errand');
    }

    await this.errandService.assignErrand(id, userId, 'ONGOING');
    await this.errandService
      .addNote(id, {
        author: user.name || userId,
        body: `Tilldelade sig själv som handläggare (${userId}). Status: Pågående.`,
      })
      .catch(e => logger.error(`Could not add assignment note for ${id}: ${(e as Error).message}`));
    logger.info(`Errand ${id} assigned to ${userId} (status -> ONGOING)`);
    return { status: 'ok' };
  }

  @Get('/admin/errands/:id/attachments/:attachmentId/file')
  @UseBefore(authMiddleware, adminMiddleware)
  async adminDownload(
    @Param('id') id: string,
    @Param('attachmentId') attachmentId: string,
    @Req() req: Request,
    @Res() res: Response,
  ): Promise<Response> {
    await this.kontrolleraAtkomst(await this.errandService.getErrand(id), req);
    return this.streamAttachment(id, attachmentId, res);
  }

  /**
   * Notiser till handläggaren: de sparade notiserna och bevakningar som räknas fram för hens
   * tillståndsärenden (handläggningstid som går ut inom 14 dagar, remissvar som är sena). Berikade med ärendets
   * nummer och rubrik, olästa först.
   */
  @Get('/admin/notifications')
  @UseBefore(authMiddleware, adminMiddleware)
  async adminNotifications(@Req() req: Request) {
    const user = req.session.user!;
    const jag = user.username ?? '';
    const [sparade, sok] = await Promise.all([
      new NotisService().forMottagare(jag).catch(() => []),
      this.errandService.findErrands({ size: 500 }).catch(() => ({ errands: [] as Errand[] })),
    ]);
    const arenden = new Map((sok.errands ?? []).map(e => [e.id, e]));
    const idag = new Date().toISOString().slice(0, 10);
    const tjanst = new TillstandService();
    const mina = (sok.errands ?? []).filter(
      e => e.assignedUserId === jag && e.typeSlug && TILLSTAND_TYPER[e.typeSlug] && e.status !== 'DECIDED' && e.status !== 'REJECTED',
    );
    // Tillsyn: kommuniceringsfristen ute, och åtgärdstider som har passerat under uppföljningen.
    const minaTillsyner = (sok.errands ?? []).filter(e => e.assignedUserId === jag && e.typeSlug === TILLSYN_TYP && ['AWAITING_STATEMENT', 'ONGOING', 'FOLLOW_UP'].includes(e.status ?? ''));
    const tillsynsbevakningar = (
      await Promise.all(
        minaTillsyner.map(async e => {
          const t = tillsynLage(await this.errandService.getNotes(e.id!).catch(() => []));
          const ut: { id: string; errandId?: string; description: string; created: string; acknowledged: boolean; bevakning: true }[] = [];
          if (e.status !== 'FOLLOW_UP' && !t.beslut && !t.forslag && t.kommuniceringPasserad) {
            ut.push({ id: `komm-${e.id}`, errandId: e.id, description: `Kommuniceringsfristen gick ut ${t.kommunicering?.frist}. Gå vidare till beslut.`, created: new Date().toISOString(), acknowledged: false, bevakning: true });
          }
          const passerade = t.uppfoljning.filter(x => x.passerad);
          if (e.status === 'FOLLOW_UP' && passerade.length > 0) {
            ut.push({ id: `atg-${e.id}`, errandId: e.id, description: `Åtgärdstiden har passerat för ${passerade.length} ${passerade.length === 1 ? 'brist' : 'brister'}. Överväg förslag om vite.`, created: new Date().toISOString(), acknowledged: false, bevakning: true });
          }
          return ut;
        }),
      )
    ).flat();
    // Remisser: svar senast inom tre dagar eller passerat.
    const treDagar = new Date(Date.now() + 3 * 86400000).toISOString().slice(0, 10);
    const remissbevakningar = (
      await Promise.all(
        (sok.errands ?? []).filter(e => e.assignedUserId === jag && e.typeSlug === 'REMISSYTTRANDE' && e.status !== 'CLOSED').map(async e => {
          const h = lasTillsynshandelser(await this.errandService.getNotes(e.id!).catch(() => [])) as unknown as { typ: string; svarSenast?: string; remittent?: string }[];
          const s = [...h].reverse().find(x => x.typ === 'REMISS_START');
          if (!s?.svarSenast || s.svarSenast > treDagar) return [];
          return [{ id: `remsvar-${e.id}`, errandId: e.id, description: `Yttrande till ${s.remittent ?? 'remittenten'} ska vara klart senast ${s.svarSenast}${s.svarSenast < idag ? ' (passerat)' : ''}`, created: new Date().toISOString(), acknowledged: false, bevakning: true as const }];
        }),
      )
    ).flat();
    const bevakningar = [...remissbevakningar, ...tillsynsbevakningar, ...(
      await Promise.all(
        mina.map(async e => {
          const [notes, remisser] = await Promise.all([this.errandService.getNotes(e.id!).catch(() => []), tjanst.remisser(e.id!).catch(() => [])]);
          const lage = raknaLage(e, notes, remisser, []);
          const ut: { id: string; errandId?: string; description: string; created: string; acknowledged: boolean; bevakning: true }[] = [];
          if (lage.dagarKvar != null && lage.dagarKvar <= 14) {
            ut.push({ id: `frist-${e.id}`, errandId: e.id, description: `Beslut senast ${lage.fristDatum} (${lage.dagarKvar} dagar kvar)`, created: new Date().toISOString(), acknowledged: false, bevakning: true });
          }
          for (const r of lage.remisser.filter(r => r.status !== 'RESPONDED' && r.dueAt && r.dueAt < idag)) {
            ut.push({ id: `remiss-${r.id}`, errandId: e.id, description: `Remissvar från ${r.recipient} är sent (svar senast ${r.dueAt})${r.utskick === 'SIMULERAD' ? '. Remissen är simulerad och har inte skickats' : ''}`, created: new Date().toISOString(), acknowledged: false, bevakning: true });
          }
          return ut;
        }),
      )
    ).flat()];
    const lista = [...bevakningar, ...this.sanitizeNotifications(sparade).filter(n => !n.errandId || arenden.has(n.errandId)).map(n => ({ ...n, bevakning: false }))].map(n => ({
      ...n,
      errandNumber: arenden.get(n.errandId)?.errandNumber,
      errandTitle: arenden.get(n.errandId)?.title,
      typeSlug: arenden.get(n.errandId)?.typeSlug,
    }));
    return lista.sort((a, b) => Number(!!a.acknowledged) - Number(!!b.acknowledged) || (b.created ?? '').localeCompare(a.created ?? ''));
  }

  /** Handläggaren kvitterar sina egna notiser i ett ärende (inte andras). */
  @Put('/admin/notifications/:errandId/kvittera')
  @UseBefore(authMiddleware, adminMiddleware)
  async adminKvittera(@Param('errandId') errandId: string, @Req() req: Request): Promise<{ status: string }> {
    await new NotisService().kvittera(errandId, req.session.user!.username ?? '');
    return { status: 'ok' };
  }

  @Put('/admin/errands/:id/notifications/acknowledged')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async adminAck(@Param('id') id: string, @Req() req: Request): Promise<{ status: string }> {
    // Bara den inloggades egna notiser i ärendet.
    await new NotisService().kvittera(id, req.session.user!.username ?? '');
    return { status: 'ok' };
  }

  /**
   * Admin approves/rejects an errand in manual review. An optional free-text
   * `decisionText` (handläggarens motivering) is woven into the decision document,
   * which is rendered and stored as "Beslut-<nr>.pdf" on the errand.
   */
  @Post('/admin/errands/:id/decision')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async adminDecision(
    @Param('id') id: string,
    @BodyParam('approved') approved: boolean,
    @BodyParam('decisionText') decisionText: string,
    @Req() req: Request,
  ): Promise<{ status: string }> {
    if (typeof approved !== 'boolean') {
      throw new HttpException(400, 'Ange om ansökan beviljas eller avslås');
    }
    const user = req.session.user!;
    const decidedBy = user.name || user.username || 'handläggare';

    await beslutaMedDokument({
      rendera: async () => {
        const errand = await this.errandService.getErrand(id);
        const ctx = await this.loadDecisionContext(errand, approved, decisionText || undefined, decidedBy);
        return { pdf: await this.dokumentService.renderPdf(ctx), nummer: errand.errandNumber ?? id };
      },
      besluta: () =>
        this.errandService.sendProcessMessage(id, {
          messageName: 'manual-review-completed',
          variables: { manuelltGodkand: approved },
        }),
      spara: ({ pdf, nummer }) => this.errandService.addDecisionPdf(id, nummer, pdf),
      // Dokumentet får aldrig stoppa beslutet.
      vidFel: e => logger.error(`Could not render/store decision PDF for ${id}: ${e.message}`),
    });
    // Record who made the decision (the process decision may use a system actor).
    await this.errandService
      .addNote(id, { author: decidedBy, body: approved ? 'Godkände ärendet' : 'Avslog ärendet' })
      .catch(e => logger.error(`Could not add decision note for ${id}: ${(e as Error).message}`));

    logger.info(`Admin decision for errand ${id} by ${user.username}: manuelltGodkand=${approved}`);
    return { status: 'ok' };
  }

  /** Render the decision document as HTML for the confirmation dialog preview. */
  @Post('/admin/errands/:id/decision/preview')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async decisionPreview(
    @Param('id') id: string,
    @BodyParam('approved') approved: boolean,
    @BodyParam('decisionText') decisionText: string,
    @Req() req: Request,
  ): Promise<{ html: string }> {
    if (typeof approved !== 'boolean') {
      throw new HttpException(400, 'Ange om ansökan beviljas eller avslås');
    }
    const user = req.session.user!;
    const decidedBy = user.name || user.username || 'handläggare';
    const errand = await this.errandService.getErrand(id);
    const ctx = await this.loadDecisionContext(errand, approved, decisionText || undefined, decidedBy);
    const html = await this.dokumentService.renderHtml(ctx);
    return { html };
  }

  /** Admin views/downloads the decision document (PDF). */
  @Get('/admin/errands/:id/decision/pdf')
  @UseBefore(authMiddleware, adminMiddleware)
  async adminDecisionPdf(@Param('id') id: string, @Req() req: Request, @Res() res: Response): Promise<Response> {
    const errand = await this.errandService.getErrand(id);
    await this.kontrolleraAtkomst(errand, req);
    return this.streamDecisionPdf(errand, res);
  }

  /**
   * Revoke a granted egensotning (editor only). Records who revoked it and why
   * in an audit note; the revocation (revokedAt/revocationReason) is surfaced via
   * the egensotning details.
   */
  @Post('/admin/errands/:id/decision/revoke')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async revokeDecision(
    @Param('id') id: string,
    @BodyParam('reason') reason: string,
    @Req() req: Request,
  ): Promise<{ status: string }> {
    const trimmed = (reason ?? '').trim();
    if (!trimmed) {
      throw new HttpException(400, 'reason is required');
    }
    const user = req.session.user!;
    const revokedBy = user.name || user.username || 'handläggare';

    // Återkallelsen är ett eget beslut med eget dokument, som kan överklagas.
    await aterkallaEgenSotning(await this.errandService.getErrand(id), trimmed, { id: user.username ?? revokedBy, namn: revokedBy.replace(/\s*\((admin|editor|viewer)\)\s*$/, '') });

    logger.info(`Admin revoked egensotning for errand ${id} by ${user.username}`);
    return { status: 'ok' };
  }

  // ================= Shared =================

  private async streamAttachment(id: string, attachmentId: string, res: Response): Promise<Response> {
    const r = await this.errandService.getAttachmentFile(id, attachmentId);
    res.setHeader('Content-Type', r.contentType ?? 'application/octet-stream');
    res.setHeader('Content-Disposition', r.contentDisposition ?? `attachment; filename="${attachmentId}"`);
    return res.send(Buffer.from(r.data));
  }

  /** Gather everything the decision template needs (raw, unmasked — the template masks). */
  private async loadDecisionContext(
    errand: Errand,
    approved: boolean,
    decisionText?: string,
    decidedBy?: string,
  ): Promise<DecisionContext> {
    const id = errand.id!;
    const [details, sotningsobjekt, stakeholders, decisions] = await Promise.all([
      this.errandService.getDetails(id).catch(() => null),
      this.errandService.getSotningsobjekt(id).catch(() => []),
      this.errandService.getStakeholders(id).catch(() => []),
      this.errandService.getDecisions(id).catch(() => []),
    ]);
    return { errand, details, sotningsobjekt, stakeholders, decisions, approved, decisionText, decidedBy };
  }

  /**
   * Serve the decision PDF: prefer a stored "Beslut-*.pdf" (captures the
   * handläggare's edits), otherwise render on demand for a decided/rejected errand.
   */
  private async streamDecisionPdf(errand: Errand, res: Response): Promise<Response> {
    const id = errand.id!;
    const attachments = await this.errandService.listAttachments(id).catch(() => []);
    const stored = attachments.find(a => a.id && isDecisionAttachment(a));
    if (stored?.id) {
      const r = await this.errandService.getAttachmentFile(id, stored.id);
      return this.sendPdf(res, Buffer.from(r.data), stored.fileName ?? `Beslut-${id}.pdf`);
    }

    if (errand.status !== 'DECIDED' && errand.status !== 'REJECTED') {
      throw new HttpException(409, 'No decision available for this errand yet');
    }
    const ctx = await this.loadDecisionContext(errand, errand.status === 'DECIDED');
    const pdf = await this.dokumentService.renderPdf(ctx);
    return this.sendPdf(res, pdf, `Beslut-${errand.errandNumber ?? id}.pdf`);
  }

  private sendPdf(res: Response, pdf: Buffer, filename: string): Response {
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `inline; filename="${filename}"`);
    return res.send(pdf);
  }
}
