import { Body, Controller, Get, Param, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';
import multer from 'multer';

import { API_BASE_URL, testHandlaggare } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, UploadFile } from '@services/errand.service';
import { DokumentService } from '@services/dokument.service';
import { Handling, TillstandService } from '@services/tillstand.service';
import { NotisService } from '@services/notis.service';
import { AnlaggningService } from '@services/anlaggning.service';
import { lasTillsynshandelser, TillsynService } from '@services/tillsyn.service';
import { lansstyrelseForArende } from '@services/lansstyrelse.service';
import { logger } from '@utils/logger';
import { garEmot } from '@services/aterkallelse.service';
import { Errand } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Överklagan (Nytt i tjänsten), specifikationen och förvaltningslagen 38, 45 och 46 §§:
 * rättidsprövning, omprövning, överlämnande till länsstyrelsen och länsstyrelsens beslut (34 § LBE,
 * MRF:s riktlinje LBE 3.11.3). Skrivelsen till länsstyrelsen kvalitetsgranskas som själva beslutet.
 */
export const OVERKLAGAN_TYP = 'OVERKLAGAN';
const OVERKLAGBARA = ['EGENSOTNING', 'EXPLOSIV_VARA', 'BRANDFARLIG_VARA', 'TILLSYN', 'ANDRING'];
const DOMAR: Record<string, string> = {
  AVSLAS: 'Överklagandet avslås',
  BIFALLS: 'Överklagandet bifalls',
  BIFALLS_DELVIS: 'Överklagandet bifalls delvis',
  ATERFORVISAS: 'Ärendet återförvisas till räddningstjänsten',
  AVSKRIVS: 'Målet avskrivs',
};
const filer = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, defParamCharset: 'utf8' }).array('files', 10);
const filerI = (req: Request) => ((req.files as UploadFile[] | undefined) ?? []);
const falt = (req: Request, n: string) => (typeof req.body?.[n] === 'string' ? (req.body[n] as string).trim() : '');
const datum = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s);
const idag = () => new Date().toISOString().slice(0, 10);
/** Sista dag för överklagande: tre veckor från delgivningen (45 § FL). */
const sistaDag = (delgiven: string) => new Date(new Date(delgiven).getTime() + 21 * 86400000).toISOString().slice(0, 10);

/** Beslutets utfall i klartext för den sökande. */
const UTFALL: Record<string, string> = {
  APPROVED: 'Beviljad', REJECTED: 'Avslagen', BIFALL: 'Bifall', BIFALL_MED_VILLKOR: 'Bifall med villkor', AVSLAG: 'Avslag', AVSLAG_MED_FORBUD: 'Avslag med förbud', AVSKRIVS: 'Avskrivs',
  AVSKRIVNING_INGA_BRISTER: 'Avskrivning, inga brister', AVSKRIVNING_ATGARDADE: 'Avskrivning, bristerna åtgärdade', AVSKRIVNING_NASTA_TILLSYN: 'Avskrivning, följs upp vid nästa tillsyn',
  FORELAGGANDE: 'Föreläggande', FORBUD: 'Förbud', ATERKALLELSE: 'Återkallelse av tillstånd', AVSKRIVNING_EFTER_UPPFOLJNING: 'Avskrivning efter uppföljning',
  ANDRING_GODKAND: 'Anmälan godkänd', ANDRING_AVSLAGEN: 'Anmälan avslagen',
  GODKANNANDE_PERSONER: 'Godkännande av föreståndare och deltagare', AVSLAG_PERSON: 'Avslag för person', ATERKALLELSE_MEDGIVANDE: 'Återkallelse', REVOKED: 'Återkallelse av medgivande',
};

type Start = { typ: string; beslutErrandId: string; beslutNummer?: string; beslutTitel?: string; beslutTyp?: string; klagande: string; inkom: string; delgiven: string; text: string; bilagor?: Handling[] };

/** Handläggare med behörighet att handlägga (inte läsbehörighet), utom `utom`. */
const granskareFor = (utom: string) =>
  testHandlaggare()
    .filter(h => h.loginName !== utom && !h.groups.some(g => /VIEWER/i.test(g)))
    .map(h => ({ username: h.loginName, namn: `${h.givenname} ${h.lastname}` }));

@Controller()
export class OverklaganController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly tillsyn = new TillsynService();
  private readonly dokument = new DokumentService();
  private readonly notiser = new NotisService();
  private readonly register = new AnlaggningService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '') };
  }
  private async las(id: string) {
    const e = await this.errands.getErrand(id);
    if (e.typeSlug !== OVERKLAGAN_TYP) throw new HttpException(400, 'Ärendet är inte ett överklagande');
    const h = lasTillsynshandelser(await this.errands.getNotes(id)) as unknown as (Record<string, unknown> & { typ: string; tid: string })[];
    const start = [...h].reverse().find(x => x.typ === 'OVERKLAGAN_START') as unknown as Start | undefined;
    if (!start) throw new HttpException(409, 'Överklagandet saknar uppgifter');
    const senaste = (t: string) => [...h].reverse().find(x => x.typ === t) as (Record<string, unknown> & { tid: string }) | undefined;
    return { e, h, start, senaste };
  }

  /** Skapa överklagandet: kopplas till beslutet och anläggningen, och beslutet märks som överklagat. */
  private async skapa(beslut: Errand, uppg: Omit<Start, 'typ' | 'beslutErrandId'>, reporter: string | undefined, av: string, bilagor: UploadFile[]) {
    if (!OVERKLAGBARA.includes(beslut.typeSlug ?? '')) throw new HttpException(400, 'Det här ärendet har inget beslut som kan överklagas');
    const decisions = await this.errands.getDecisions(beslut.id!).catch(() => []);
    if (decisions.length === 0) throw new HttpException(409, 'Ärendet har inget beslut ännu');
    const id = await this.tillsyn.skapaArende({
      typeSlug: OVERKLAGAN_TYP,
      title: `Överklagande av ${beslut.title ?? 'beslut'}`,
      description: uppg.text,
      assignedUserId: beslut.assignedUserId,
      reporterUserId: reporter,
    });
    const handlingar: Handling[] = [];
    for (const f of bilagor) handlingar.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'OVERKLAGAN_START' as never, beslutErrandId: beslut.id, beslutNummer: beslut.errandNumber, beslutTitel: beslut.title, beslutTyp: beslut.typeSlug, ...uppg, bilagor: handlingar } as never,
      `Överklagande från ${uppg.klagande} inkom ${uppg.inkom}.`, av);
    const nr = await this.errands.getErrand(id).then(x => x.errandNumber).catch(() => '');
    await this.arenden.handelse(beslut.id!, { typ: 'OVERKLAGAD' as never, text: id, referens: nr, beslutId: (uppg as { beslutId?: string }).beslutId } as never, `Beslutet har överklagats (${nr}).`, av);
    const anl = this.register.forArende(beslut.id!);
    if (anl) this.register.koppla(anl.id, id, av, `Beslut i ${beslut.errandNumber ?? ''} överklagat (${nr})`);
    await this.notiser.skapaTill(id, beslut.assignedUserId ? [beslut.assignedUserId] : this.notiser.handlaggare(), `Överklagande av beslutet i ${beslut.errandNumber ?? 'ärendet'} har kommit in`, reporter ?? av, 'CREATE');
    return id;
  }

  /**
   * Mina beslut: alla den sökandes beslut, oavsett ärendetyp, med utfall, datum, giltighet och överklagan
   * (sista dag, om det går att överklaga och läget för ett överklagande).
   */
  /** Handläggare som kan kvalitetsgranska skrivelsen: alla med behörighet att handlägga, utom den inloggade. */
  @Get('/admin/overklagan-granskare')
  @UseBefore(authMiddleware, adminMiddleware)
  async granskare(@Req() req: Request) {
    return granskareFor(this.user(req).id);
  }

  @Get('/citizen/beslut')
  @UseBefore(authMiddleware)
  async minaBeslut(@Req() req: Request) {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) throw new HttpException(403, 'FORBIDDEN');
    const jag = `medborgare-${user.personNumber}`;
    const sok = await this.errands.findErrands({ size: 500 }).catch(() => ({ errands: [] as Errand[] }));
    const mina = (sok.errands ?? []).filter(e => e.reporterUserId === jag && e.typeSlug !== OVERKLAGAN_TYP);
    const rader = await Promise.all(
      mina.map(async e => {
        const decisions = (await this.errands.getDecisions(e.id!).catch(() => [])).filter(x => !String(x.decisionType ?? '').startsWith('OVERKLAGAN'));
        if (decisions.length === 0) return [];
        const notes = await this.errands.getNotes(e.id!).catch(() => []);
        const h = lasTillsynshandelser(notes) as unknown as { typ: string; tid: string; text?: string; referens?: string; beslutId?: string; bilagor?: Handling[] }[];
        const overklaganden = await Promise.all(
          h.filter(x => x.typ === 'OVERKLAGAD' && x.text).map(async x => {
            const o = await this.errands.getErrand(x.text!).catch(() => null);
            return { id: x.text, errandNumber: x.referens, status: o?.status, beslutId: x.beslutId };
          }),
        );
        // Giltighet: tillståndet för tillstånd, medgivandet för egen sotning.
        const permits = e.typeSlug === 'EXPLOSIV_VARA' || e.typeSlug === 'BRANDFARLIG_VARA' ? await this.arenden.tillstand(e.id!).catch(() => []) : [];
        const p = permits.slice(-1)[0];
        const det = e.typeSlug === 'EGENSOTNING' ? ((await this.errands.getDetails(e.id!).catch(() => null)) as { validFrom?: string; validUntil?: string; revokedAt?: string } | null) : null;
        const giltighet = p ? { fran: p.validFrom, till: p.validUntil, aterkallad: p.status === 'REVOKED' } : det && (det.validFrom || det.validUntil) ? { fran: det.validFrom, till: det.validUntil, aterkallad: !!det.revokedAt } : null;
        const aterkallelsePdf = [...h].reverse().find(x => x.typ === 'ATERKALLELSE_BESLUT' && x.bilagor?.length)?.bilagor?.[0];
        // Egna beslut med eget dokument (godkännande eller avslag per person, återkallelse efter avsyning).
        const dokFor: Record<string, Handling> = {};
        for (const x of h as unknown as { typ: string; beslutId?: string; bilagor?: Handling[] }[]) if (x.typ === 'BESLUTSDOKUMENT' && x.beslutId && x.bilagor?.[0]) dokFor[x.beslutId] = x.bilagor[0];
        const senaste = decisions[decisions.length - 1];
        const lansstyrelse = await lansstyrelseForArende(e);
        return decisions.map(d => {
          const beslutsdatum = (d.created ?? e.created ?? '').slice(0, 10);
          const mina = overklaganden.filter(o => (o.beslutId ? o.beslutId === d.id : d === senaste));
          const oppet = mina.some(o => o.status !== 'CLOSED');
          const kanTyp = OVERKLAGBARA.includes(e.typeSlug ?? '');
          return {
            errandId: e.id,
            beslutId: d.id,
            errandNumber: e.errandNumber,
            title: e.title,
            typeSlug: e.typeSlug,
            utfall: d.decisionType === 'ATERKALLELSE' && e.typeSlug === 'EGENSOTNING' ? 'Återkallelse av medgivande' : UTFALL[d.decisionType ?? ''] ?? UTFALL[d.value ?? ''] ?? d.value ?? 'Beslut',
            beslutsdatum,
            skapad: d.created ?? '',
            giltighet: ['ATERKALLELSE', 'GODKANNANDE_PERSONER', 'AVSLAG_PERSON'].includes(d.decisionType ?? '') ? null : giltighet,
            pdfBilaga: dokFor[d.id ?? ''] ?? (d.decisionType === 'ATERKALLELSE' ? aterkallelsePdf ?? null : null),
            sistaDagOverklagan: beslutsdatum ? sistaDag(beslutsdatum) : null,
            lansstyrelse,
            kanOverklagas: kanTyp && garEmot(d) && !oppet,
            ejOverklagbart: !garEmot(d) ? 'Beslutet har inte gått dig emot och kan därför inte överklagas.' : null,
            overklaganden: mina,
          };
        });
      }),
    );
    return rader.flat().sort((a, b) => b.skapad.localeCompare(a.skapad));
  }

  /** Den sökande överklagar beslutet på Mina sidor. Delgivningen räknas från beslutsdatumet. */
  @Post('/citizen/errands/:id/overklaga')
  @UseBefore(authMiddleware, filer)
  async overklaga(@Param('id') beslutId: string, @Req() req: Request) {
    const user = req.session.user!;
    const jag = `medborgare-${user.personNumber}`;
    const beslut = await this.errands.getErrand(beslutId);
    if (user.type !== 'citizen' || beslut.reporterUserId !== jag) throw new HttpException(403, 'FORBIDDEN');
    const text = falt(req, 'text');
    if (!text) throw new HttpException(400, 'Skriv vad ni vill ändra i beslutet och varför');
    const decisions = (await this.errands.getDecisions(beslutId).catch(() => [])).filter(x => !String(x.decisionType ?? '').startsWith('OVERKLAGAN'));
    const valt = falt(req, 'beslutId') ? decisions.find(d => d.id === falt(req, 'beslutId')) : decisions.slice(-1)[0];
    if (!valt) throw new HttpException(404, 'Beslutet finns inte');
    if (!garEmot(valt)) throw new HttpException(409, 'Beslutet har inte gått dig emot och kan därför inte överklagas');
    const delgiven = (valt.created ?? new Date().toISOString()).slice(0, 10);
    const id = await this.skapa(beslut, { klagande: user.name ?? 'Sökande', inkom: idag(), delgiven, text, beslutId: valt.id } as never, jag, 'Sökande', filerI(req));
    return { id };
  }

  /** Handläggaren registrerar ett överklagande som kommit in med post eller e-post. */
  @Post('/admin/errands/:id/overklagande')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async registrera(@Param('id') beslutId: string, @Req() req: Request) {
    const beslut = await this.errands.getErrand(beslutId);
    const klagande = falt(req, 'klagande');
    const inkom = falt(req, 'inkom');
    const delgiven = falt(req, 'delgiven');
    const text = falt(req, 'text');
    if (!klagande) throw new HttpException(400, 'Ange vem som överklagar');
    if (!datum(inkom)) throw new HttpException(400, 'Ange när överklagandet kom in');
    if (!datum(delgiven)) throw new HttpException(400, 'Ange när beslutet delgavs');
    if (!text) throw new HttpException(400, 'Beskriv överklagandet');
    const id = await this.skapa(beslut, { klagande, inkom, delgiven, text }, beslut.reporterUserId, this.user(req).namn, filerI(req));
    return { id };
  }

  /** Rättidsprövning (45 § FL): i rätt tid går vidare, för sent avvisas med beslut. */
  @Post('/admin/overklagan/:id/rattidsprovning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async rattidsprovning(@Param('id') id: string, @Req() req: Request, @Body() b: { iRattTid?: boolean; motivering?: string }) {
    const { e, start, senaste } = await this.las(id);
    if (senaste('RATTIDSPROVNING')) throw new HttpException(409, 'Överklagandet är redan rättidsprövat');
    if (typeof b?.iRattTid !== 'boolean') throw new HttpException(400, 'Ange om överklagandet kom in i rätt tid');
    const motivering = (b.motivering ?? '').trim();
    if (!b.iRattTid && !motivering) throw new HttpException(400, 'Motivering krävs när överklagandet avvisas');
    const u = this.user(req);
    const sista = sistaDag(start.delgiven);
    await this.arenden.handelse(id, { typ: 'RATTIDSPROVNING' as never, godkand: b.iRattTid, text: motivering, datum: sista, av: u.id, avNamn: u.namn } as never,
      b.iRattTid ? `Rättidsprövat av ${u.namn}: överklagandet kom in i rätt tid (sista dag ${sista}).` : `Överklagandet avvisas eftersom det kom in för sent (sista dag ${sista}). ${motivering}`, u.namn);
    if (!b.iRattTid) await this.avsluta(e, start, 'AVVISAT', `Överklagandet avvisas eftersom det kom in för sent. ${motivering}`, u.namn);
    else await this.arenden.status(id, 'ONGOING').catch(() => undefined);
    return { ok: true };
  }

  /** Omprövning (38–39 §§ FL): ändras beslutet helt förfaller överklagandet. */
  @Post('/admin/overklagan/:id/omprovning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async omprovning(@Param('id') id: string, @Req() req: Request, @Body() b: { andras?: 'NEJ' | 'DELVIS' | 'HELT'; motivering?: string }) {
    const { e, start, senaste } = await this.las(id);
    if (!senaste('RATTIDSPROVNING')?.godkand) throw new HttpException(409, 'Rättidspröva överklagandet först');
    if (senaste('OMPROVNING')) throw new HttpException(409, 'Beslutet är redan omprövat');
    if (!b?.andras || !['NEJ', 'DELVIS', 'HELT'].includes(b.andras)) throw new HttpException(400, 'Ange om beslutet ändras');
    const motivering = (b.motivering ?? '').trim();
    if (!motivering) throw new HttpException(400, 'Motivering saknas');
    const u = this.user(req);
    const text = { NEJ: 'Beslutet ändras inte', DELVIS: 'Beslutet ändras delvis', HELT: 'Beslutet ändras helt enligt överklagandet' }[b.andras];
    await this.arenden.handelse(id, { typ: 'OMPROVNING' as never, utfall: b.andras, text: motivering, av: u.id, avNamn: u.namn } as never, `Omprövning: ${text.toLowerCase()}. ${motivering}`, u.namn);
    if (b.andras !== 'NEJ') {
      await this.arenden.handelse(start.beslutErrandId, { typ: 'OMPROVAT' as never, utfall: b.andras, text: motivering } as never, `Beslutet omprövat efter överklagande (${e.errandNumber ?? ''}): ${text.toLowerCase()}. ${motivering}`, u.namn).catch(() => undefined);
    }
    if (b.andras === 'HELT') await this.avsluta(e, start, 'FORFALLER', `Beslutet har ändrats helt enligt överklagandet. Överklagandet förfaller. ${motivering}`, u.namn);
    return { ok: true };
  }

  /**
   * Överlämnande till länsstyrelsen (46 § FL), med handlingarna och en skrivelse om att överklagandet kom in
   * i rätt tid och räddningstjänstens ställningstagande. Skrivelsen kvalitetsgranskas (riktlinjen 3.11.3). Simulerat i demon.
   */
  @Post('/admin/overklagan/:id/overlamna')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async overlamna(@Param('id') id: string, @Req() req: Request, @Body() b: { yttrande?: string; handlingar?: Handling[]; granskadAv?: string }) {
    const { e, start, senaste } = await this.las(id);
    if (!senaste('OMPROVNING')) throw new HttpException(409, 'Ompröva beslutet först');
    if (senaste('OVERLAMNAT')) throw new HttpException(409, 'Överklagandet är redan överlämnat');
    const u = this.user(req);
    const yttrande = (b?.yttrande ?? '').trim();
    if (!yttrande) throw new HttpException(400, 'Skriv skrivelsen till länsstyrelsen: att överklagandet kom in i rätt tid och räddningstjänstens ställningstagande');
    const valdGranskare = (b?.granskadAv ?? '').trim();
    if (!valdGranskare) throw new HttpException(400, 'Välj vem som har kvalitetsgranskat skrivelsen');
    const granskare = granskareFor(u.id).find(g => g.username === valdGranskare);
    if (!granskare) throw new HttpException(400, 'Skrivelsen kvalitetsgranskas av en annan handläggare');
    const granskadAv = granskare.namn;
    const lansstyrelse = await lansstyrelseForArende({ id: start.beslutErrandId, typeSlug: start.beslutTyp });
    let svar: { malnummer?: string } = {};
    try {
      const r = await fetch(`${API_BASE_URL}/domstol/overlamning`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ arende: e.errandNumber, beslut: start.beslutNummer, mottagare: lansstyrelse }) });
      svar = r.ok ? await r.json() : {};
    } catch (err) {
      logger.warn(`Överlämnandet kunde inte skickas: ${(err as Error).message}`);
    }
    let bilaga: Handling | undefined;
    if (yttrande) {
      try {
        const pdf = await this.dokument.renderTillstandPdf({ rubrik: `Skrivelse till ${lansstyrelse}`, diarienummer: e.errandNumber ?? id, overklagatBeslut: `${start.beslutNummer ?? ''} ${start.beslutTitel ?? ''}`, klagande: start.klagande, yttrande: `Överklagandet har kommit in i rätt tid.\n\n${yttrande}`, handlaggare: u.namn, kvalitetsgranskare: granskadAv, datum: idag() });
        bilaga = await this.arenden.laddaUppPdf(id, `Skrivelse till länsstyrelsen ${e.errandNumber ?? ''}.pdf`, pdf);
      } catch (err) {
        logger.warn(`Yttrandet kunde inte skapas: ${(err as Error).message}`);
      }
    }
    const handlingar = [...(b?.handlingar ?? []).filter(x => x && typeof x.id === 'string'), ...(bilaga ? [bilaga] : [])];
    await this.arenden.handelse(id, { typ: 'OVERLAMNAT' as never, text: yttrande, referens: svar.malnummer, domstol: lansstyrelse, granskadAv, bilagor: handlingar, av: u.id, avNamn: u.namn } as never,
      `Överlämnat till ${lansstyrelse}${svar.malnummer ? `, dnr ${svar.malnummer}` : ''} (simulerat), med ${handlingar.length} handlingar. Skrivelsen kvalitetsgranskad av ${granskadAv}.`, u.namn);
    await this.arenden.status(id, 'AWAITING_COURT').catch(() => undefined);
    await this.notiser.skapa(id, e.reporterUserId, `Ert överklagande ${e.errandNumber ?? ''} är överlämnat till ${lansstyrelse}${svar.malnummer ? ` (dnr ${svar.malnummer})` : ''}.`, u.id);
    return { ok: true, malnummer: svar.malnummer };
  }

  /** Domen registreras, med utfall och domen som fil. */
  @Post('/admin/overklagan/:id/dom')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async dom(@Param('id') id: string, @Req() req: Request) {
    const { e, start, senaste } = await this.las(id);
    if (!senaste('OVERLAMNAT')) throw new HttpException(409, 'Överklagandet är inte överlämnat');
    const utfall = falt(req, 'utfall');
    const domdatum = falt(req, 'datum');
    if (!DOMAR[utfall]) throw new HttpException(400, 'Välj domens utfall');
    if (!datum(domdatum)) throw new HttpException(400, 'Ange datum för domen');
    const u = this.user(req);
    const bilagor: Handling[] = [];
    for (const f of filerI(req)) bilagor.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'DOM' as never, utfall, datum: domdatum, text: falt(req, 'text'), bilagor, av: u.id, avNamn: u.namn } as never, `Länsstyrelsens beslut ${domdatum}: ${DOMAR[utfall].toLowerCase()}.`, u.namn);
    await this.arenden.handelse(start.beslutErrandId, { typ: 'DOM' as never, utfall, datum: domdatum } as never, `Länsstyrelsens beslut ${domdatum} (${e.errandNumber ?? ''}): ${DOMAR[utfall].toLowerCase()}. Beslutet kan överklagas vidare till förvaltningsrätten.`, u.namn).catch(() => undefined);
    await this.avsluta(e, start, utfall, `${DOMAR[utfall]} (länsstyrelsens beslut ${domdatum}).`, u.namn);
    return { ok: true };
  }

  private async avsluta(e: Errand, start: Start, utfall: string, text: string, av: string) {
    await this.arenden.besluta(e.id!, { decisionType: `OVERKLAGAN_${utfall}`, value: utfall, description: text, createdBy: av });
    await this.arenden.status(e.id!, 'CLOSED').catch(() => undefined);
    const anl = this.register.forArende(start.beslutErrandId);
    if (anl) this.register.logga(anl.id, av, `Överklagande ${e.errandNumber ?? ''} avslutat: ${text}`, e.id);
    await this.notiser.skapa(e.id!, e.reporterUserId, `Ert överklagande ${e.errandNumber ?? ''}: ${text}`, av, 'UPDATE', 'DECISION');
  }
}
