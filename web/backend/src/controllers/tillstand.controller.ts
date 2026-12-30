import { Body, Controller, Get, Param, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';
import multer from 'multer';

import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, TILLSTAND_TYPER } from '@services/errand.service';
import { DokumentService } from '@services/dokument.service';
import { overklagandehanvisning } from '@services/aterkallelse.service';
import { kopiaAvBeslutTill } from '@/config/forbund';
import { lansstyrelseForArende } from '@services/lansstyrelse.service';
import { riktlinjeLbe } from '@/config/forbund';
import {
  arBifall, Handelse, Handling, HANDLINGSTYPER, kraverGranskning, LAGRUM, mangderPerKategori, plusManader, raknaLage, Sammanhang, TillstandService, Utfall, UTFALL,
} from '@services/tillstand.service';
import { tillsynLage } from '@services/tillsyn.service';
import { TillsynController } from '@controllers/tillsyn.controller';
import { egetBeslut, personbeslut } from '@services/personbeslut.service';
import { NotisService } from '@services/notis.service';
import { natevHinder, ProcessService } from '@services/process.service';
import { arChef, sekretessFor } from '@services/behorighet.service';
import { AnlaggningService } from '@services/anlaggning.service';
import { UploadFile } from '@services/errand.service';
import { logger } from '@utils/logger';
import { maskeraIdnummer } from '@utils/personnummer';
import { Errand } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Handläggning av tillstånd för brandfarlig och explosiv vara (Nytt i tjänsten).
 * Handläggaren styr ordningen själv: stegen är inte låsta till faser. Bifall kräver dock en fullständig
 * ansökan och, för explosiv vara, polisens yttrande. Statusen visar vad ärendet väntar på. Beslut kräver kvalitetsgranskning av en annan handläggare.
 */
const REMISSINSTANSER = ['POLIS', 'MILJOKONTOR', 'LANSSTYRELSE', 'MCF', 'KOMMUN', 'OVRIGT'];
const INSTANSNAMN: Record<string, string> = {
  POLIS: 'Polismyndigheten', MILJOKONTOR: 'Miljökontoret', LANSSTYRELSE: 'Länsstyrelsen', MCF: 'MCF', KOMMUN: 'Kommunen', OVRIGT: 'Övrig',
};
/** Filer i formulär (handlingar). Filnamn med å, ä och ö läses som UTF-8. */
const filer = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, defParamCharset: 'utf8' }).array('files', 10);
/** Personer som lämplighetsprövas (19 a § LBE) eller bedöms (föreståndare för brandfarlig vara). */
const PROVAS = ['RESPONSIBLE_PERSON', 'PARTICIPANT', 'SIGNIFICANT_INFLUENCE'];
const ROLLNAMN: Record<string, string> = { RESPONSIBLE_PERSON: 'föreståndare', PARTICIPANT: 'deltagare', SIGNIFICANT_INFLUENCE: 'person med betydande inflytande' };
const TYPNAMN: Record<string, string> = {
  SPRANGAMNE: 'Sprängämne', SPRANGKAPSLAR: 'Sprängkapslar', STUBIN: 'Detonerande stubin', PYROTEKNIK: 'Pyrotekniska artiklar',
  ROKSVAGT_KRUT: 'Röksvagt krut', SVARTKRUT: 'Svartkrut', AMMUNITION: 'Ammunition', ORGANISK_PEROXID: 'Organisk peroxid (explosiv)',
};
const SUBTYP: Record<string, string> = { NY_ANLAGGNING: 'Ny anläggning', FORNYAT: 'Förnyat tillstånd', ANDRING: 'Ändring av befintligt tillstånd', OVERFORING: 'Tillstånd till överföring' };
const filerI = (req: Request) => ((req.files as UploadFile[] | undefined) ?? []);
const falt = (req: Request, namn: string) => (typeof req.body?.[namn] === 'string' ? (req.body[namn] as string) : undefined);
const idag = () => new Date().toISOString().slice(0, 10);
const svDatum = (d: string) => new Date(d).toLocaleDateString('sv-SE');

@Controller()
export class TillstandController {
  private readonly errands = new ErrandService();
  private readonly tillstand = new TillstandService();
  private readonly dokument = new DokumentService();
  private readonly notiser = new NotisService();
  private readonly process = new ProcessService();

  /** Ladda upp filer och spara i vilket sammanhang de hör hemma, som en händelse i ärendet. */
  private async handlingar(id: string, filerna: UploadFile[], sammanhang: Sammanhang, author: string, extra: { remissId?: string; handlingstyp?: string; text?: string } = {}): Promise<Handling[]> {
    if (filerna.length === 0) return [];
    const bilagor: Handling[] = [];
    for (const f of filerna) bilagor.push(await this.tillstand.laddaUpp(id, f));
    const typtext = extra.handlingstyp ? `${HANDLINGSTYPER[extra.handlingstyp] ?? extra.handlingstyp}: ` : '';
    await this.tillstand.handelse(id, { typ: 'HANDLINGAR', sammanhang, remissId: extra.remissId, handlingstyp: extra.handlingstyp, bilagor },
      extra.text ?? `${typtext}${bilagor.map(b => b.namn).join(', ')}`, author);
    return bilagor;
  }
  private user(req: Request) {
    const u = req.session.user!;
    // Testanvändarnas namn har rollen i parentes, till exempel "Tilda Chef (admin)". Den visas inte.
    const namn = (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '');
    return { id: u.username ?? '', namn };
  }

  /** Hämta ärendet och kontrollera att det är ett tillstånd som inte är beslutat. */
  private async arende(id: string, tillatBeslutat = false): Promise<Errand> {
    const errand = await this.errands.getErrand(id);
    if (!errand.typeSlug || !TILLSTAND_TYPER[errand.typeSlug]) {
      throw new HttpException(400, 'Ärendet är inte ett tillstånd för brandfarlig eller explosiv vara');
    }
    if (!tillatBeslutat && (errand.status === 'DECIDED' || errand.status === 'REJECTED')) {
      throw new HttpException(409, 'Ärendet är redan beslutat');
    }
    return errand;
  }

  /** Byt status om den skiljer sig. Ett nekat byte blir ett begripligt fel. */
  private async status(errand: Errand, ny: string) {
    if (errand.status === ny) return;
    try {
      await this.tillstand.status(errand.id!, ny);
    } catch (e) {
      logger.warn(`Statusbyte ${errand.status} -> ${ny} nekades för ${errand.id}: ${(e as Error).message}`);
      throw new HttpException(409, `Ärendet kan inte gå från ${errand.status} till ${ny}`);
    }
  }

  private krav(text: unknown, falt: string, max = 4000): string {
    const t = typeof text === 'string' ? text.trim() : '';
    if (!t) throw new HttpException(400, `${falt} saknas`);
    return t.slice(0, max);
  }

  @Post('/admin/tillstand/:id/tilldela')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async tilldela(@Param('id') id: string, @Req() req: Request) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const sek = sekretessFor(errand, await this.errands.getNotes(errand.id!).catch(() => []));
    if (sek && errand.assignedUserId && errand.assignedUserId !== u.id && !arChef(req.session.user?.groups)) throw new HttpException(409, 'Ärendet är sekretessmarkerat. Tilldelningen är spärrad och kan bara ändras av chefen.');
    await this.tillstand.tilldela(errand.id!, u.id);
    // Ärendetjänsten skapar en notis till den som tilldelas. Den som tar ärendet själv behöver ingen.
    await this.notiser.kvittera(id, u.id).catch(() => undefined);
    return { ok: true };
  }

  @Post('/admin/tillstand/:id/fullstandig')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async fullstandig(@Param('id') id: string, @Req() req: Request) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const datum = idag();
    await this.tillstand.handelse(id, { typ: 'FULLSTANDIG', datum, av: u.id, avNamn: u.namn },
      `Ansökan bedömd fullständig av ${u.namn}. Handläggningstiden på tre månader (17 § FBE) räknas från ${svDatum(datum)}.`, u.namn);
    if (errand.status === 'AWAITING_SUPPLEMENTATION') await this.status(errand, 'REGISTERED');
    // Mottagningsbevis (17 § FBE): sparas i ärendet och syns för sökanden, som också får e-post.
    try {
      const sokande = (await this.errands.getStakeholders(id).catch(() => [])).find(s => s.role === 'APPLICANT');
      const frist = plusManader(datum, 3);
      const pdf = await this.dokument.renderTillstandPdf({
        rubrik: 'Mottagningsbevis',
        diarienummer: errand.errandNumber ?? id,
        sokande: `${sokande?.organizationName ?? ''} (${maskeraIdnummer(sokande?.externalId)})`,
        arende: errand.title ?? '',
        fullstandig: `Ansökan är fullständig ${datum}.`,
        handlaggningstid: `Räddningstjänsten ska fatta beslut inom tre månader, senast ${frist} (17 § förordningen om brandfarliga och explosiva varor).`,
        handlaggare: u.namn,
      });
      const b = await this.tillstand.laddaUppPdf(id, `Mottagningsbevis ${errand.errandNumber ?? ''}.pdf`, pdf);
      await this.tillstand.handelse(id, { typ: 'HANDLINGAR', sammanhang: 'MOTTAGNINGSBEVIS', bilagor: [b] }, 'Mottagningsbevis skickat till sökanden.', u.namn);
      await this.notiser.skapa(id, errand.reporterUserId, `Mottagningsbevis: din ansökan ${errand.errandNumber ?? ''} är fullständig. Beslut senast ${frist}.`, u.id);
      await this.notiser.epost(errand.applicantEmail, `Mottagningsbevis ${errand.errandNumber ?? ''}`,
        `Din ansökan är fullständig. Räddningstjänsten fattar beslut senast ${frist}. Mottagningsbeviset finns på Mina sidor.`);
    } catch (e) {
      logger.warn(`Mottagningsbevis kunde inte skapas för ${id}: ${(e as Error).message}`);
    }
    await this.process.handlaggningstidSatt(id, plusManader(datum, 3));
    return { ok: true };
  }

  @Post('/admin/tillstand/:id/komplettering')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async komplettering(@Param('id') id: string, @Req() req: Request, @Body() body: { text?: string; kanal?: string; anteckning?: string }) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const text = this.krav(body?.text, 'Vad som behöver kompletteras');
    // Riktlinjen 3.6.1: första kontakten tas per telefon och dokumenteras i en tjänsteanteckning; därefter specificeras handlingarna per e-post.
    const kanal = body?.kanal === 'TELEFON' ? 'telefon' : 'e-post';
    const anteckning = (body?.anteckning ?? '').trim().slice(0, 2000);
    if (kanal === 'telefon' && !anteckning) throw new HttpException(400, 'Skriv en tjänsteanteckning över samtalet');
    await this.status(errand, 'AWAITING_SUPPLEMENTATION');
    await this.tillstand.handelse(id, { typ: 'KOMPLETTERING', text, av: u.id, avNamn: u.namn },
      `Komplettering begärd via ${kanal}: ${text}${anteckning ? `\nTjänsteanteckning: ${anteckning}` : ''}`, u.namn);
    await this.notiser.skapa(id, errand.reporterUserId, `Räddningstjänsten behöver en komplettering av din ansökan ${errand.errandNumber ?? ''}`, u.id);
    await this.notiser.epost(errand.applicantEmail, `Komplettering behövs: ${errand.errandNumber ?? ''}`,
      `Räddningstjänsten behöver en komplettering av din ansökan.\n\n${text}\n\nLogga in på Mina sidor för att skicka in kompletteringen.`);
    await this.process.kompletteringBegard(id);
    return { ok: true };
  }

  /**
   * Föreläggande om komplettering (riktlinjen 3.6.2): när handlingarna inte kan komma in skyndsamt. Anger vilka
   * handlingar som efterfrågas och sista datum. Kommer de inte in kan ansökan avslås på befintligt underlag.
   */
  @Post('/admin/tillstand/:id/forelaggande-komplettering')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async forelaggandeKomplettering(@Param('id') id: string, @Req() req: Request, @Body() body: { text?: string; sistaDatum?: string }) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const text = this.krav(body?.text, 'Vilka handlingar som efterfrågas');
    const sistaDatum = body?.sistaDatum ?? '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(sistaDatum) || sistaDatum <= idag()) throw new HttpException(400, 'Ange ett sista datum efter i dag');
    await this.status(errand, 'AWAITING_SUPPLEMENTATION');
    let bilagor: Handling[] = [];
    try {
      const sokande = (await this.errands.getStakeholders(id).catch(() => [])).find(s => s.role === 'APPLICANT');
      const pdf = await this.dokument.renderTillstandPdf({
        rubrik: 'Föreläggande om komplettering',
        diarienummer: errand.errandNumber ?? id,
        sokande: `${sokande?.organizationName ?? ''} (${maskeraIdnummer(sokande?.externalId)})`,
        arende: errand.title ?? '',
        beslut: `Ni föreläggs att senast ${sistaDatum} komma in med följande handlingar:\n${text}`,
        motivering: 'Räddningstjänsten behöver handlingarna för att kunna pröva ansökan. Kommer kompletteringen inte in i tid, eller är den bristfällig, kan beslut fattas på befintligt underlag. Det innebär normalt att ansökan avslås och att hantering förbjuds.',
        lagrum: ['Förvaltningslagen (2017:900) 23 §', ...riktlinjeLbe(' avsnitt 3.6.2')].join(', '),
        handlaggare: u.namn,
        datum: idag(),
      });
      bilagor = [await this.tillstand.laddaUppPdf(id, `Föreläggande om komplettering ${errand.errandNumber ?? ''}.pdf`, pdf)];
    } catch (e) {
      logger.warn(`Föreläggandet kunde inte skapas som PDF för ${id}: ${(e as Error).message}`);
    }
    // Föreläggandet är en begäran om komplettering, så att sökanden kan ladda upp på Mina sidor som vanligt.
    await this.tillstand.handelse(id, { typ: 'KOMPLETTERING', text: `Föreläggande om komplettering, senast ${sistaDatum}: ${text}`, av: u.id, avNamn: u.namn }, `Komplettering föreläggs, senast ${svDatum(sistaDatum)}.`, u.namn);
    await this.tillstand.handelse(id, { typ: 'FORELAGGANDE_KOMPLETTERING', text, sistaDatum, bilagor, av: u.id, avNamn: u.namn },
      `Föreläggande om komplettering, senast ${svDatum(sistaDatum)}: ${text}`, u.namn);
    await this.notiser.skapa(id, errand.reporterUserId, `Föreläggande om komplettering av ${errand.errandNumber ?? 'din ansökan'}: senast ${sistaDatum}`, u.id);
    await this.notiser.epost(errand.applicantEmail, `Föreläggande om komplettering: ${errand.errandNumber ?? ''}`,
      `Räddningstjänsten förelägger er att senast ${sistaDatum} komma in med:\n\n${text}\n\nKommer kompletteringen inte in i tid kan beslut fattas på befintligt underlag. Föreläggandet finns på Mina sidor.`);
    await this.process.kompletteringBegard(id);
    return { ok: true };
  }

  /** Förläng handläggningstiden en gång med tre månader, med skäl till sökanden innan fristen gått ut (17 § FBE). */
  @Post('/admin/tillstand/:id/forlangning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async forlangning(@Param('id') id: string, @Req() req: Request, @Body() body: { skal?: string }) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const skal = this.krav(body?.skal, 'Skälet till förlängningen');
    const lage = raknaLage(errand, await this.errands.getNotes(id), [], []);
    if (!lage.fullstandigDatum || !lage.fristDatum) throw new HttpException(409, 'Handläggningstiden börjar när ansökan är fullständig');
    if (lage.forlangning) throw new HttpException(409, 'Handläggningstiden får bara förlängas en gång');
    if (lage.fristDatum < idag()) throw new HttpException(409, 'Fristen har redan gått ut. Förlängningen ska meddelas innan den ursprungliga fristen går ut.');
    const ny = plusManader(lage.fullstandigDatum, 6);
    await this.tillstand.handelse(id, { typ: 'FORLANGNING', text: skal, datum: ny, av: u.id, avNamn: u.namn },
      `Handläggningstiden förlängd med tre månader, till ${svDatum(ny)}: ${skal}`, u.namn);
    await this.notiser.skapa(id, errand.reporterUserId, `Handläggningstiden för ${errand.errandNumber ?? 'din ansökan'} är förlängd till ${ny}: ${skal}`, u.id);
    await this.notiser.epost(errand.applicantEmail, `Förlängd handläggningstid: ${errand.errandNumber ?? ''}`,
      `Räddningstjänsten behöver mer tid för utredningen och förlänger handläggningstiden med tre månader, till ${ny}.\n\nSkäl: ${skal}`);
    await this.process.handlaggningstidSatt(id, ny);
    return { ok: true };
  }

  /**
   * Befintlig anläggning (riktlinjen 3.8.1): tillsyn enligt 21 § LBE inleds parallellt med tillståndsärendet.
   * Platsbesök, tjänsteanteckning, kommunicering och eventuellt föreläggande görs i tillsynen, med ansökans handlingar som underlag.
   */
  @Post('/admin/tillstand/:id/tillsyn')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async koppladTillsyn(@Param('id') id: string, @Req() req: Request, @Body() body: { planerat?: string }) {
    const errand = await this.arende(id);
    const lage = raknaLage(errand, await this.errands.getNotes(id), [], []);
    if (lage.koppladTillsyn) throw new HttpException(409, 'Tillsyn är redan inledd');
    const anl = new AnlaggningService().forArende(id);
    if (!anl) throw new HttpException(409, 'Tillståndet saknar anläggning');
    return this.startaKoppladTillsyn(errand, anl.id, req, 'VID_TILLSTANDSARENDE', `Tillståndsärende ${errand.errandNumber ?? ''}. Ansökans handlingar är underlag för tillsynen.`, body?.planerat);
  }

  private async startaKoppladTillsyn(errand: Errand, anlId: string, req: Request, subtyp: string, anledning: string, planerat?: string) {
    const u = this.user(req);
    const { id: tillsynId } = await new TillsynController().starta(anlId, req, { lagar: ['LBE'], subtyp, anledning, planerat, epost: errand.applicantEmail });
    const nummer = await this.errands.getErrand(tillsynId).then(e => e.errandNumber).catch(() => undefined);
    await this.tillstand.handelse(errand.id!, { typ: 'TILLSYN_KOPPLAD', tillsynId, tillsynNummer: nummer, text: subtyp, av: u.id, avNamn: u.namn },
      `Tillsyn enligt 21 § LBE inledd (${nummer ?? ''}).`, u.namn);
    await this.tillstand.handelse(tillsynId, { typ: 'TILLSYN_KOPPLAD', tillsynId: errand.id, tillsynNummer: errand.errandNumber, text: 'TILLSTAND', av: u.id, avNamn: u.namn },
      `Kopplad till tillståndsärende ${errand.errandNumber ?? ''}.`, u.namn);
    return { id: tillsynId };
  }

  /** Undantag från tillsyn vid befintlig anläggning, till exempel en mindre ändring av mängder (riktlinjen 3.8.1). */
  @Post('/admin/tillstand/:id/tillsyn-undantag')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async tillsynUndantag(@Param('id') id: string, @Req() req: Request, @Body() body: { motivering?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const text = this.krav(body?.motivering, 'Skälet till att tillsyn inte inleds');
    await this.tillstand.handelse(id, { typ: 'TILLSYN_UNDANTAG', text, av: u.id, avNamn: u.namn }, `Ingen tillsyn inleds i tillståndsärendet: ${text}`, u.namn);
    return { ok: true };
  }

  /**
   * Skicka remiss med handlingar: valda bilagor ur ärendet (`valda`, JSON-lista med id) och nya filer (`files`).
   */
  @Post('/admin/tillstand/:id/remisser')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async remiss(@Param('id') id: string, @Req() req: Request) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const instans = falt(req, 'instans');
    if (!instans || !REMISSINSTANSER.includes(instans)) throw new HttpException(400, 'Välj remissinstans');
    const recipient = this.krav(falt(req, 'recipient'), 'Mottagare', 200);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(falt(req, 'dueAt') ?? '')) throw new HttpException(400, 'Ange svar senast');
    const remissId = await this.tillstand.skickaRemiss(id, { instans, recipient, dueAt: falt(req, 'dueAt') || undefined });
    let valda: Handling[] = [];
    try {
      valda = (JSON.parse(falt(req, 'valda') ?? '[]') as Handling[]).filter(v => v && typeof v.id === 'string');
    } catch {
      throw new HttpException(400, 'Valda handlingar kunde inte läsas');
    }
    const nya: Handling[] = [];
    for (const f of filerI(req)) nya.push(await this.tillstand.laddaUpp(id, f));
    const alla = [...valda, ...nya];
    if (alla.length > 0) {
      await this.tillstand.handelse(id, { typ: 'HANDLINGAR', sammanhang: 'REMISS', remissId, bilagor: alla },
        `Remiss till ${INSTANSNAMN[instans] ?? instans} (${recipient}) med handlingar: ${alla.map(b => b.namn).join(', ')}`, u.namn);
    }
    // Statusen visar vad ärendet väntar på: polisens yttrande (explosiv vara) eller samråd (brandfarlig vara).
    if (errand.typeSlug === 'EXPLOSIV_VARA' && instans === 'POLIS') await this.status(errand, 'AWAITING_POLICE_STATEMENT');
    if (errand.typeSlug === 'BRANDFARLIG_VARA') await this.status(errand, 'AWAITING_CONSULTATION');
    await this.process.remissSkickad(id, { instans, recipient, dueAt: falt(req, 'dueAt')!, remissId });
    return { ok: true };
  }

  @Post('/admin/tillstand/:id/remisser/:remissId/svar')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async remissvar(@Param('id') id: string, @Param('remissId') remissId: string, @Req() req: Request) {
    const errand = await this.arende(id);
    const u = this.user(req);
    await this.tillstand.svaraRemiss(id, remissId, this.krav(falt(req, 'responseText'), 'Svaret'));
    await this.handlingar(id, filerI(req), 'REMISSVAR', u.namn, { remissId, text: `Remissvar med bilagor: ${filerI(req).map(f => f.originalname).join(', ')}` });
    // Registrerar någon annan än handläggaren svaret (till exempel en registrator) får handläggaren en notis.
    if (errand.assignedUserId && errand.assignedUserId !== u.id) {
      await this.notiser.skapa(id, errand.assignedUserId, `Remissvar har kommit in i ${errand.errandNumber ?? 'ärendet'}`, u.id);
    }
    const oppna = (await this.tillstand.remisser(id)).filter(r => r.status !== 'RESPONDED');
    if (oppna.length === 0 && ['AWAITING_POLICE_STATEMENT', 'AWAITING_CONSULTATION'].includes(errand.status ?? '')) {
      await this.status(errand, 'REGISTERED');
    }
    return { ok: true };
  }

  @Post('/admin/tillstand/:id/platsbesok')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async platsbesok(@Param('id') id: string, @Req() req: Request, @Body() body: { datum?: string }) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const datum = this.krav(body?.datum, 'Datum för platsbesöket', 10);
    await this.status(errand, 'INSPECTION_SCHEDULED');
    await this.tillstand.handelse(id, { typ: 'PLATSBESOK_BOKAT', datum, av: u.id, avNamn: u.namn }, `Platsbesök bokat ${svDatum(datum)}.`, u.namn);
    return { ok: true };
  }

  @Post('/admin/tillstand/:id/platsbesok/genomfort')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async platsbesokGenomfort(@Param('id') id: string, @Req() req: Request) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const text = this.krav(falt(req, 'text'), 'Vad som noterades vid besöket');
    await this.tillstand.handelse(id, { typ: 'PLATSBESOK_GENOMFORT', text, av: u.id, avNamn: u.namn }, `Platsbesök genomfört: ${text}`, u.namn);
    await this.handlingar(id, filerI(req), 'PLATSBESOK', u.namn, { text: `Protokoll och foton från platsbesöket: ${filerI(req).map(f => f.originalname).join(', ')}` });
    if (errand.status === 'INSPECTION_SCHEDULED') await this.status(errand, 'REGISTERED');
    return { ok: true };
  }

  @Post('/admin/tillstand/:id/provning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async provning(@Param('id') id: string, @Req() req: Request, @Body() body: { personId?: string; godkand?: boolean; motivering?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const personer = (await this.errands.getStakeholders(id)).filter(s => PROVAS.includes(s.role ?? ''));
    const p = personer.find(s => s.id === body?.personId);
    if (!p) throw new HttpException(400, 'Personen finns inte i ärendet');
    if (typeof body?.godkand !== 'boolean') throw new HttpException(400, 'Ange om personen godkänns');
    const motivering = body.godkand ? (body.motivering ?? '').trim().slice(0, 2000) : this.krav(body.motivering, 'Motivering', 2000);
    const namn = [p.firstName, p.lastName].filter(Boolean).join(' ');
    await this.tillstand.handelse(id, { typ: 'PROVNING', personId: p.id, personNamn: namn, roll: p.role, godkand: body.godkand, text: motivering, av: u.id, avNamn: u.namn },
      `Lämplighetsprövning av ${namn} (${ROLLNAMN[p.role ?? ''] ?? p.role}): ${body.godkand ? 'godkänd' : 'inte godkänd'}${motivering ? `. ${motivering}` : ''}`, u.namn);
    return { ok: true };
  }

  /** Stoppa bifall tills ansökan är fullständig och, för explosiv vara, polisen har svarat (riktlinjen 3.4.1, 3.7 och 3.9.3). */
  private async kravInforBifall(errand: Errand) {
    const [notes, remisser] = await Promise.all([this.errands.getNotes(errand.id!), this.tillstand.remisser(errand.id!)]);
    const { saknasForBifall } = raknaLage(errand, notes, remisser, []);
    if (saknasForBifall.length > 0) throw new HttpException(409, `Bifall kan inte beslutas än. Det saknas: ${saknasForBifall.join(' och ')}.`);
  }

  /**
   * Beslut: fem utfall. Avslag kräver kvalitetsgranskning av en annan handläggare och blir ett förslag.
   * Övriga utfall beslutas direkt av handläggaren. Bifall kräver att personerna är prövade.
   */
  @Post('/admin/tillstand/:id/beslutsforslag')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async beslutsforslag(
    @Param('id') id: string,
    @Req() req: Request,
    @Body() body: { utfall?: Utfall; villkor?: string; motivering?: string; avsynKravs?: boolean; bilagor?: Handling[]; paverkarInte?: boolean },
  ) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const utfall = body?.utfall;
    if (!utfall || !UTFALL[utfall]) throw new HttpException(400, 'Välj utfall');
    const motivering = this.krav(body.motivering, 'Motivering');
    const villkor = utfall === 'BIFALL_MED_VILLKOR' ? this.krav(body.villkor, 'Villkor') : '';
    if (arBifall(utfall)) {
      await this.kravInforBifall(errand);
      const [notes, personer] = await Promise.all([this.errands.getNotes(id), this.errands.getStakeholders(id)]);
      const lage = raknaLage(errand, notes, [], []);
      const provas = personer.filter(s => PROVAS.includes(s.role ?? ''));
      const oprovade = provas.filter(s => !lage.provningar[s.id ?? '']);
      if (oprovade.length > 0) throw new HttpException(409, `Lämplighetspröva först: ${oprovade.map(s => [s.firstName, s.lastName].join(' ')).join(', ')}`);
      // Riktlinjen 3.9.3 och processkartan: den som inte godkänns får ett eget avslag. Handläggaren bedömer om det
      // påverkar tillståndet; vid mindre verksamheter kan det leda till avslag. Minst en godkänd föreståndare krävs.
      if (!provas.some(s => s.role === 'RESPONSIBLE_PERSON' && lage.provningar[s.id ?? '']?.godkand)) {
        throw new HttpException(409, 'Tillstånd kan inte beviljas utan en godkänd föreståndare. Föreslå avslag med förbud.');
      }
      const ejGodkanda = provas.filter(s => lage.provningar[s.id ?? '']?.godkand === false);
      if (ejGodkanda.length > 0 && !body.paverkarInte) {
        throw new HttpException(409, `Bedöm om det påverkar tillståndet att ${ejGodkanda.map(s => [s.firstName, s.lastName].join(' ')).join(', ')} inte är godkänd. Påverkar det, föreslå avslag med förbud.`);
      }
      // Befintlig anläggning (riktlinjen 3.8.1): tillsyn med platsbesök inleds parallellt, om inte ett undantag är motiverat.
      if (lage.anlaggning === 'BEFINTLIG' && !lage.tillsynUndantag) {
        if (!lage.koppladTillsyn) throw new HttpException(409, 'Befintlig anläggning: inled tillsyn enligt 21 § LBE, eller motivera varför tillsyn inte behövs');
        const t = tillsynLage(await this.errands.getNotes(lage.koppladTillsyn.id).catch(() => []));
        if (!t.protokoll && !t.beslut) throw new HttpException(409, 'Gör tillsynsbesöket och spara protokollet i den kopplade tillsynen innan tillstånd beviljas');
      }
    }
    const forslag = {
      typ: 'BESLUTSFORSLAG' as const, utfall, utfallKod: utfall, villkor, motivering, avsynKravs: utfall === 'BIFALL_MED_VILLKOR' && !!body.avsynKravs, paverkarInte: !!body.paverkarInte,
      bilagor: (body.bilagor ?? []).filter(b => b && typeof b.id === 'string'), av: u.id, avNamn: u.namn,
    };
    if (!kraverGranskning(utfall)) {
      await this.verkstall(errand, { ...forslag, tid: new Date().toISOString() }, u, null);
      return { ok: true };
    }
    await this.tillstand.handelse(id, forslag, `Beslutsförslag (${UTFALL[utfall].text.toLowerCase()}) av ${u.namn}, skickat till kvalitetsgranskning.`, u.namn);
    await this.notiser.skapaTill(id, this.notiser.handlaggare(), `Beslutsförslag väntar på kvalitetsgranskning: ${errand.errandNumber ?? ''} (${u.namn})`, u.id);
    return { ok: true };
  }

  /** Kvalitetsgranskning av ett förslag: en annan handläggare godkänner (beslutet fattas) eller skickar tillbaka. */
  @Post('/admin/tillstand/:id/kvalitetsgranskning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async kvalitetsgranskning(@Param('id') id: string, @Req() req: Request, @Body() body: { godkann?: boolean; kommentar?: string }) {
    const errand = await this.arende(id);
    const u = this.user(req);
    const notes = await this.errands.getNotes(id);
    const forslag = raknaLage(errand, notes, [], []).forslag;
    if (!forslag) throw new HttpException(409, 'Det finns inget beslutsförslag att granska');
    if (forslag.av === u.id) throw new HttpException(403, 'Kvalitetsgranskningen görs av en annan handläggare än den som föreslog beslutet');
    const kommentar = (body?.kommentar ?? '').trim().slice(0, 2000);
    if (!body?.godkann && !kommentar) throw new HttpException(400, 'Skriv vad som behöver ändras innan förslaget skickas tillbaka');
    if (!body?.godkann) {
      await this.tillstand.handelse(id, { typ: 'KVALITETSGRANSKNING', godkand: false, text: kommentar, av: u.id, avNamn: u.namn },
        `Beslutsförslaget skickades tillbaka av ${u.namn}${kommentar ? `: ${kommentar}` : '.'}`, u.namn);
      await this.notiser.skapa(id, forslag.av, `Ditt beslutsförslag i ${errand.errandNumber ?? 'ärendet'} skickades tillbaka av ${u.namn}${kommentar ? `: ${kommentar}` : ''}`, u.id);
      return { ok: true };
    }
    // Läget kan ha ändrats sedan förslaget skrevs, till exempel om en komplettering har begärts.
    if (arBifall(forslag.utfallKod)) await this.kravInforBifall(errand);
    await this.tillstand.handelse(id, { typ: 'KVALITETSGRANSKNING', godkand: true, text: kommentar, av: u.id, avNamn: u.namn },
      `Beslutsförslaget kvalitetsgranskat och godkänt av ${u.namn}${kommentar ? `: ${kommentar}` : '.'}`, u.namn);
    await this.verkstall(errand, forslag, { id: forslag.av ?? '', namn: forslag.avNamn ?? '' }, u);
    return { ok: true };
  }

  /**
   * Verkställ beslutet: beslutet sparas, tillståndet utfärdas vid bifall (giltighetstiden räknas ut av
   * ärendetjänsten), beslutsdokumentet skapas med föreskriftens innehåll, ärendet får sin status och
   * handläggare och sökande får besked.
   */
  private async verkstall(errand: Errand, forslag: Handelse, handlaggare: { id: string; namn: string }, granskare: { id: string; namn: string } | null) {
    const id = errand.id!;
    const utfall = (forslag.utfallKod ?? forslag.utfall) as Utfall;
    const u = UTFALL[utfall];
    const bifall = arBifall(utfall);
    const [notes, stakeholders, tillstandUppg] = await Promise.all([
      this.errands.getNotes(id),
      this.errands.getStakeholders(id).catch(() => []),
      this.errands.getTillstand(id, errand.typeSlug).catch(() => null),
    ]);
    const lage = raknaLage(errand, notes, [], []);
    const explosiv = errand.typeSlug === 'EXPLOSIV_VARA';
    const godkanda = stakeholders.filter(s => PROVAS.includes(s.role ?? '') && lage.provningar[s.id ?? '']?.godkand);
    // Riktlinjen 3.9.3: föreståndare och deltagare godkänns genom eget beslut (explosiv vara). PBI godkänns inte.
    const godkandaFD = godkanda.filter(s => s.role !== 'SIGNIFICANT_INFLUENCE');
    const beskrivning = [forslag.motivering, bifall && forslag.villkor ? `Villkor: ${forslag.villkor}` : ''].filter(Boolean).join('\n\n');
    await this.tillstand.besluta(id, { decisionType: utfall, value: u.varde, description: beskrivning, createdBy: handlaggare.namn });
    let utfardat: { validFrom?: string; validUntil?: string } = {};
    if (bifall) {
      await this.tillstand.utfarda(id, {
        permitType: errand.typeSlug,
        validFrom: idag(),
        conditions: [forslag.villkor, explosiv && godkandaFD.length ? `Godkända föreståndare och deltagare enligt beslut (bilaga): ${godkandaFD.map(p => `${[p.firstName, p.lastName].join(' ')} (${ROLLNAMN[p.role ?? '']})`).join(', ')}` : ''].filter(Boolean).join('\n') || undefined,
      });
      utfardat = (await this.tillstand.tillstand(id).catch(() => [])).slice(-1)[0] ?? {};
    }
    // Beslutsdokumentet med föreskriftens innehåll (punkt 35–43).
    try {
      const sokande = stakeholders.find(s => s.role === 'APPLICANT');
      const d = (tillstandUppg?.details ?? {}) as Record<string, string | undefined>;
      const varor = (tillstandUppg?.goods ?? []) as { productName?: string; category?: string; flashPoint?: number; quantity?: number; quantityUnit?: string; hazardClass?: string }[];
      const t = lage.tillagg ?? {};
      const plats = [d.fastighetsbeteckning, [d.handlingLocationAddress, d.handlingLocationZipCode, d.handlingLocationCity].filter(Boolean).join(', ')].filter(Boolean).join(', ')
        || (t.koordinater ? `Koordinater SWEREF 99 TM: N ${t.koordinater.n}, E ${t.koordinater.e}` : '');
      const mangder = explosiv
        ? varor.map(v => {
            const x = t.varor?.find(y => y.productName === v.productName);
            return `${v.productName}: ${TYPNAMN[x?.typ ?? ''] ?? 'explosiv vara'}${x?.pyrokategori ? `, kategori ${x.pyrokategori}` : ''}, riskgrupp ${v.hazardClass ?? '–'}${x?.samhanteringsgrupp ? `, samhanteringsgrupp ${x.samhanteringsgrupp}` : ''}, ${x?.nettovikt ?? v.quantity ?? '–'} kg nettovikt`;
          }).join('\n')
        : (() => { const m = mangderPerKategori(varor); return [...m.kategorier.map(k => `${k.kategori}: ${k.mangd}`), ...(m.sarskilt.length ? ['Särskilt redovisade: ' + m.sarskilt.join(', ')] : [])].join('\n'); })();
      const valda = (forslag.bilagor ?? []).map(b => b.namn);
      const pdf = await this.dokument.renderTillstandPdf({
        rubrik: `Beslut: ${u.text.toLowerCase()} – ${explosiv ? 'explosiv vara' : 'brandfarlig vara'}`,
        diarienummer: errand.errandNumber ?? errand.id,
        sokande: `${sokande?.organizationName ?? ''} (${maskeraIdnummer(sokande?.externalId)})`,
        slag: SUBTYP[t.subtyp ?? ''] ?? '',
        hanteringsplats: plats,
        forvaring: explosiv && t.forvaring ? (t.forvaring === 'FAST' ? 'Fast plats' : 'Flyttbart förråd') : '',
        varor: mangder,
        beslut: u.text,
        giltigt: bifall ? `${utfardat.validFrom ?? idag()} till ${utfardat.validUntil ?? ''}` : '',
        villkor: forslag.villkor ?? '',
        avsyning: forslag.avsynKravs ? 'Avsyning ska göras innan hanteringen påbörjas.' : '',
        godkandaPersoner: explosiv ? (godkandaFD.length ? 'Se bilagt beslut om godkännande av föreståndare och deltagare.' : '') : '',
        motivering: forslag.motivering ?? '',
        bilagor: valda.join('\n'),
        lagrum: (LAGRUM[errand.typeSlug ?? ''] ?? []).join('\n'),
        overklagan: overklagandehanvisning({ decisionType: utfall, value: u.varde }, await lansstyrelseForArende(errand)),
        handlaggare: handlaggare.namn,
        kvalitetsgranskare: granskare?.namn ?? '',
        datum: idag(),
      });
      await this.errands.addDecisionPdf(id, errand.errandNumber ?? id, pdf);
    } catch (e) {
      logger.warn(`Beslutsdokument kunde inte skapas för ${id}: ${(e as Error).message}`);
    }
    await this.status(errand, u.status);
    // Explosiv vara vid bifall: beslut om godkännande av föreståndare och deltagare (bilaga till tillståndet), och
    // ett eget avslagsbeslut för var och en som inte godkänns. Avslagen kan överklagas (riktlinjen 3.9.3).
    if (bifall && explosiv) {
      const namn = (s: (typeof stakeholders)[number]) => [s.firstName, s.lastName].filter(Boolean).join(' ');
      await personbeslut(errand,
        godkandaFD.map(s => ({ namn: namn(s), roll: s.role ?? '' })),
        stakeholders.filter(s => (s.role === 'RESPONSIBLE_PERSON' || s.role === 'PARTICIPANT') && lage.provningar[s.id ?? '']?.godkand === false)
          .map(s => ({ namn: namn(s), roll: s.role ?? '', motivering: lage.provningar[s.id ?? '']?.text ?? '' })),
        handlaggare);
    }
    // Anläggningen: sökanden blir tillståndshavare och godkända föreståndare förs in som parter.
    if (bifall) {
      const reg = new AnlaggningService();
      const anl = reg.forArende(id);
      const sokandeOrg = stakeholders.find(s => s.role === 'APPLICANT');
      if (anl) {
        const idag2 = idag();
        if (sokandeOrg) reg.laggTillPart(anl.id, { roll: 'TILLSTANDSHAVARE', namn: sokandeOrg.organizationName ?? '', idnr: sokandeOrg.externalId ?? '', typ: 'ORG', fran: idag2, till: utfardat.validUntil ?? null }, handlaggare.namn, id);
        for (const p of godkanda.filter(x => x.role === 'RESPONSIBLE_PERSON')) {
          reg.laggTillPart(anl.id, { roll: 'FORESTANDARE', namn: [p.firstName, p.lastName].join(' '), idnr: p.externalId ?? '', typ: 'PERSON', fran: idag2, till: utfardat.validUntil ?? null }, handlaggare.namn, id);
        }
      }
    }
    await this.tillstand.handelse(id, { typ: 'BESLUT', utfallKod: utfall, avsynKravs: !!forslag.avsynKravs, bilagor: forslag.bilagor, av: handlaggare.id, avNamn: handlaggare.namn, granskare: granskare?.namn },
      `Beslut: ${u.text.toLowerCase()}. Beslutat av ${handlaggare.namn}${granskare ? `, kvalitetsgranskat av ${granskare.namn}` : ''}.${(forslag.bilagor ?? []).length ? ` Bilagor till beslutet: ${(forslag.bilagor ?? []).map(b => b.namn).join(', ')}.` : ''}`,
      granskare?.namn ?? handlaggare.namn);
    const av = granskare?.id ?? handlaggare.id;
    await this.notiser.skapaTill(id, [handlaggare.id, errand.assignedUserId], `Beslut fattat i ${errand.errandNumber ?? 'ärendet'}: ${u.text.toLowerCase()}${granskare ? ` (granskat av ${granskare.namn})` : ''}`, av, 'UPDATE', 'DECISION');
    await this.notiser.skapa(id, errand.reporterUserId, `Beslut i ditt ärende ${errand.errandNumber ?? ''}: ${u.text.toLowerCase()}`, av, 'UPDATE', 'DECISION');
    await this.notiser.epost(errand.applicantEmail, `Beslut i ditt ärende ${errand.errandNumber ?? ''}`, `Räddningstjänsten har fattat beslut i ditt ärende: ${u.text.toLowerCase()}.\n\nBeslutet finns på Mina sidor.`);
    if (!bifall) {
      await this.process.avslagit(id);
      return;
    }
    const anlaggning = new AnlaggningService().forArende(id);
    const fastighet = (tillstandUppg?.details as { fastighetsbeteckning?: string } | undefined)?.fastighetsbeteckning;
    await this.process.beviljat(id, { explosiv, giltigtTill: utfardat.validUntil, kopiaTill: kopiaAvBeslutTill(anlaggning?.kommun ?? fastighet) });
  }

  /**
   * Uppföljning: avsyning när beslutet har ett sådant villkor (16 § FBE, riktlinjen 3.8.3). Inga brister avslutar.
   * Brister ger en kopplad tillsyn där föreläggandet beslutas. Allvarliga brister återkallar dessutom tillståndet.
   */
  @Post('/admin/tillstand/:id/avsyning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async avsyning(@Param('id') id: string, @Req() req: Request) {
    const errand = await this.arende(id, true);
    const u = this.user(req);
    if (errand.status !== 'DECIDED') throw new HttpException(409, 'Avsyning görs efter bifall');
    const datum = this.krav(falt(req, 'datum'), 'Datum för avsyningen', 10);
    const text = this.krav(falt(req, 'text'), 'Tjänsteanteckning från avsyningen');
    const avsynUtfall = falt(req, 'utfall') as 'INGA_BRISTER' | 'BRISTER' | 'ALLVARLIGA' | undefined;
    if (!avsynUtfall || !['INGA_BRISTER', 'BRISTER', 'ALLVARLIGA'].includes(avsynUtfall)) throw new HttpException(400, 'Välj resultat av avsyningen');
    const RESULTAT = { INGA_BRISTER: 'inga brister, villkoren är uppfyllda', BRISTER: 'brister som ska föreläggas', ALLVARLIGA: 'allvarliga brister, hantering får inte påbörjas' };
    await this.tillstand.handelse(id, { typ: 'AVSYNING', datum, text, avsynUtfall, av: u.id, avNamn: u.namn }, `Avsyning ${svDatum(datum)}: ${RESULTAT[avsynUtfall]}. ${text}`, u.namn);
    await this.handlingar(id, filerI(req), 'AVSYNING', u.namn, { handlingstyp: 'TJANSTEANTECKNING', text: `Tjänsteanteckning och protokoll från avsyningen: ${filerI(req).map(f => f.originalname).join(', ')}` });
    if (avsynUtfall !== 'INGA_BRISTER') {
      const anl = new AnlaggningService().forArende(id);
      if (anl) await this.startaKoppladTillsyn(errand, anl.id, req, 'EFTER_AVSYNING', `Brister vid avsyning ${svDatum(datum)} i ${errand.errandNumber ?? ''}: ${text}`);
    }
    if (avsynUtfall === 'ALLVARLIGA') {
      const aterkallat = await this.tillstand.aterkallaTillstand(id).then(() => true, e => {
        logger.warn(`Tillståndet kunde inte återkallas för ${id}: ${(e as Error).message}`);
        return false;
      });
      if (aterkallat) await this.process.tillstandAterkallat(id, errand.typeSlug === 'EXPLOSIV_VARA');
      await egetBeslut(errand, { decisionType: 'ATERKALLELSE', value: 'REVOKED', rubrik: 'Beslut om återkallelse av tillstånd',
        beslut: `Tillståndet ${errand.errandNumber ?? ''} återkallas. Hantering får inte påbörjas.`, motivering: `Vid avsyningen ${svDatum(datum)} konstaterades allvarliga brister: ${text}` }, u);
      await this.notiser.skapa(id, errand.reporterUserId, `Tillståndet ${errand.errandNumber ?? ''} är återkallat efter avsyningen. Beslutet finns på Mina beslut.`, u.id, 'UPDATE', 'DECISION');
      await this.notiser.epost(errand.applicantEmail, `Tillstånd återkallat: ${errand.errandNumber ?? ''}`, `Vid avsyningen konstaterades allvarliga brister. Tillståndet är återkallat och hantering får inte påbörjas. Beslutet finns på Mina sidor.`);
    }
    return { ok: true };
  }

  /** Uppföljning: registrering i NATEV för hand, när processen inte har gjort det (kopplingen är simulerad i demon). */
  @Post('/admin/tillstand/:id/natev')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async natev(@Param('id') id: string, @Req() req: Request) {
    const errand = await this.arende(id, true);
    const u = this.user(req);
    if (errand.status !== 'DECIDED' || errand.typeSlug !== 'EXPLOSIV_VARA') throw new HttpException(409, 'Registrering i NATEV gäller beviljade tillstånd för explosiv vara');
    const lage = raknaLage(errand, await this.errands.getNotes(id), [], []);
    const hinder = natevHinder(lage.uppfoljning.natev, lage.beslut?.tid);
    if (hinder) throw new HttpException(409, hinder);
    const referens = `NATEV-${new Date().getFullYear()}-${Math.floor(100000 + Math.random() * 900000)}`;
    await this.tillstand.handelse(id, { typ: 'NATEV', referens, datum: idag(), av: u.id, avNamn: u.namn }, `Tillståndet och godkända föreståndare, deltagare och lämpliga PBI registrerade i NATEV (${referens}, simulerat).`, u.namn);
    return { ok: true };
  }

  /** Handläggaren lägger till handlingar i ärendet, med typ av handling. Gäller alla ärendetyper. */
  @Post('/admin/errands/:id/handlingar')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async egnaHandlingar(@Param('id') id: string, @Req() req: Request) {
    await this.errands.getErrand(id);
    const typ = falt(req, 'typ') ?? 'OVRIGT';
    if (!HANDLINGSTYPER[typ]) throw new HttpException(400, 'Okänd typ av handling');
    if (filerI(req).length === 0) throw new HttpException(400, 'Välj minst en fil');
    await this.handlingar(id, filerI(req), 'EGEN', this.user(req).namn, { handlingstyp: typ });
    return { ok: true };
  }

  /** Alla utfärdade tillstånd, för listan över tillstånd som löper ut (punkt 26). */
  @Get('/admin/tillstand')
  @UseBefore(authMiddleware, adminMiddleware)
  async allaTillstand() {
    return this.tillstandslista(() => true);
  }

  /** Den sökandes egna tillstånd (Mina tillstånd). */
  @Get('/citizen/tillstand')
  @UseBefore(authMiddleware)
  async minaTillstand(@Req() req: Request) {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) throw new HttpException(403, 'FORBIDDEN');
    const jag = `medborgare-${user.personNumber}`;
    return this.tillstandslista(e => e.reporterUserId === jag);
  }

  private async tillstandslista(filter: (e: Errand) => boolean) {
    const sok = await this.errands.findErrands({ size: 500 }).catch(() => ({ errands: [] as Errand[] }));
    const arenden = (sok.errands ?? []).filter(e => e.typeSlug && TILLSTAND_TYPER[e.typeSlug] && filter(e));
    const idagD = new Date();
    const rader = await Promise.all(
      arenden.map(async e => {
        const [permits, stakeholders] = await Promise.all([this.tillstand.tillstand(e.id!).catch(() => []), this.errands.getStakeholders(e.id!).catch(() => [])]);
        const sokande = stakeholders.find(s => s.role === 'APPLICANT');
        return permits.map(p => ({
          ...p,
          errandId: e.id,
          errandNumber: e.errandNumber,
          typeSlug: e.typeSlug,
          foretag: sokande?.organizationName,
          organisationsnummer: sokande?.externalId,
          dagarKvar: p.validUntil ? Math.ceil((new Date(p.validUntil).getTime() - idagD.getTime()) / 86400000) : null,
        }));
      }),
    );
    return rader.flat().sort((a, b) => (a.validUntil ?? '').localeCompare(b.validUntil ?? ''));
  }
}
