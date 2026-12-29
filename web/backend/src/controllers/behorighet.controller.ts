import { Body, Controller, Get, Param, Post, QueryParam, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';

import { API_BASE_URL } from '@config';
import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService } from '@services/errand.service';
import { TillstandService } from '@services/tillstand.service';
import { AnlaggningService } from '@services/anlaggning.service';
import {
  allaBehorigheter, arChef, farSeSekretess, harSakomrade, organisation, Sakomrade, SAKOMRADEN, sakomraden, sattSakomraden, sekretessFor,
} from '@services/behorighet.service';
import { forbund, riktlinjeLbe } from '@/config/forbund';
import { arText, fastaDatumText, remissText } from '@/config/verksamhet';
import { logger } from '@utils/logger';

/**
 * Sekretess (punkt 12), behörighet per sakområde (punkt 13), organisation och hjälp i arbetet (punkt 34).
 */
const NIVAER: Record<number, string> = {
  1: 'Nivå 1 – Interna uppgifter',
  2: 'Nivå 2 – Uppgifter om enskildas personliga förhållanden (21 kap. OSL)',
  3: 'Nivå 3 – Säkerhets- eller bevakningsåtgärder (18 kap. 8 § OSL)',
  4: 'Nivå 4 – Uppgifter som rör rikets säkerhet',
};

const giltighet = () => forbund().giltighet;

/** Processbeskrivningar per ärendetyp. Underlag för hjälpen; i den riktiga lösningen hämtas de från verksamhetens riktlinjer. */
const processer = (): Record<string, { rubrik: string; steg: string[]; riktlinjer: string[] }> => ({
  EGENSOTNING: { rubrik: 'Egen sotning', steg: ['Ansökan kommer från Mina sidor med brandskyddskontroll och utbildningsintyg.', 'Intygen granskas automatiskt. Stämmer allt beviljas ansökan direkt.', 'Annars granskar handläggaren och beslutar, eller begär komplettering.', `Medgivandet gäller ${giltighet().egenSotning === 0 ? 'tills vidare' : arText(giltighet().egenSotning)}.`], riktlinjer: ['LSO 3 kap. 4 §', 'MSBFS 2014:6'] },
  EXPLOSIV_VARA: { rubrik: 'Tillstånd för explosiv vara', steg: [
    'Underrätta Polismyndigheten och begär yttrande om lämplighet direkt när ärendet inleds (14 § FBE). Remissinstanser har normalt tre veckor på sig.',
    'Gör en första kontroll inom tre veckor. Behövs komplettering: kontakta sökanden först, och förelägg om komplettering med sista datum om underlaget inte kan komma in skyndsamt.',
    'Skicka mottagningsbevis när ansökan är fullständig. Beslut ska fattas inom tre månader och fristen får förlängas en gång med tre månader (17 § FBE).',
    'Befintlig anläggning: inled tillsyn enligt 21 § LBE parallellt, med platsbesök, tjänsteanteckning och kommunicering i tio arbetsdagar. Ny anläggning: besluta på det skriftliga underlaget med villkor om avsyning (16 § FBE).',
    'Godkänn föreståndare och deltagare genom beslut, som blir bilaga till tillståndet (19 a § LBE). PBI prövas men godkänns inte. Den som inte godkänns får ett eget avslagsbeslut.',
    `Besluta. Tillståndet gäller högst ${arText(giltighet().explosivVara)}${fastaDatumText(giltighet())} (19 b § LBE). Avslag förenas med förbud och kvalitetssäkras med en annan tillståndshandläggare.`,
    'Gör avsyningen om villkoret finns, och registrera tillstånd och godkända personer i NATEV.',
  ], riktlinjer: [...riktlinjeLbe(' (rev. 2026), avsnitt 3'), 'LBE 16–20 a §§', 'FBE 14, 16 och 17 §§'] },
  BRANDFARLIG_VARA: { rubrik: 'Tillstånd för brandfarlig vara', steg: [
    `Skicka remiss för samråd: ${remissText(forbund())}${forbund().riktlinjeLbe ? ' (riktlinjens bilaga A)' : ''}. Remissinstanser har normalt tre veckor på sig.`,
    'Gör en första kontroll inom tre veckor. Behövs komplettering: kontakta sökanden först, och förelägg om komplettering med sista datum om underlaget inte kan komma in skyndsamt.',
    'Skicka mottagningsbevis när ansökan är fullständig. Beslut ska fattas inom tre månader och fristen får förlängas en gång med tre månader (17 § FBE).',
    'Befintlig anläggning: inled tillsyn enligt 21 § LBE parallellt. Ny anläggning: besluta på det skriftliga underlaget med villkor om avsyning (16 § FBE).',
    'Bedöm föreståndarens kompetens och befogenheter. Föreståndare för brandfarlig vara godkänns inte genom beslut.',
    `Besluta. Tillståndet gäller normalt ${arText(giltighet().brandfarligVara)}${fastaDatumText(giltighet())}. Avslag förenas med förbud och kvalitetssäkras.`,
  ], riktlinjer: [...riktlinjeLbe(' (rev. 2026), avsnitt 3'), 'LBE 16–20 §§', 'FBE 14, 16 och 17 §§', 'MSBFS 2013:3'] },
  TILLSYN: { rubrik: 'Tillsyn', steg: ['Boka platsbesök, eller motivera tillsyn utan platsbesök.', 'Fyll i protokollet och bedöm alla kontrollpunkter. Punkter med brist blir brister.', 'Kommunicera bristerna med frist: två veckor för LSO, tio arbetsdagar för LBE.', 'Besluta. Föreläggande, förbud och återkallelse kvalitetsgranskas.', 'Följ upp bristerna tills alla är åtgärdade, och föreslå vite om åtgärdstiden passeras.'], riktlinjer: ['LSO 5 kap.', 'LBE 20–27 §§', 'MSBFS 2021:8'] },
  REMISSYTTRANDE: { rubrik: 'Remissyttrande', steg: ['Kontrollera underlaget och svarsdatumet.', 'Gör platsbesök vid behov.', 'Välj utfall och motivera. Ange villkor vid tillstyrkan med villkor.', 'Yttrandet skickas till remittenten.'], riktlinjer: ['Alkohollagen 8 kap. 9 §', 'PBL 9 kap.'] },
  TIPS: { rubrik: 'Tips och bedömning', steg: ['Läs tipset eller insatsrapporten.', 'Bedöm om tillsyn ska inledas.', 'Inled händelsebaserad tillsyn, eller avsluta med motivering.'], riktlinjer: ['MSBFS 2021:8 6–7 §§'] },
  ANDRING: { rubrik: 'Ändringar och anmälningar', steg: ['Kontrollera anmälan och vem som anmält.', 'Gör ändringen i utkastet och jämför före och efter, eller pröva anmälda personer.', 'Bocka av kontrollistan och godkänn, eller avslå med motivering.'], riktlinjer: ['LBE 18 a, 19 a och 21 §§'] },
  OVERKLAGAN: { rubrik: 'Överklagan', steg: ['Rättidspröva: kom överklagandet in inom tre veckor från delgivningen?', 'Ompröva beslutet.', 'Överlämna till länsstyrelsen utan dröjsmål, med handlingarna och en kvalitetsgranskad skrivelse.', 'Registrera länsstyrelsens beslut.'], riktlinjer: ['LBE 34 §', 'Förvaltningslagen 38, 45 och 46 §§', ...riktlinjeLbe(', avsnitt 3.11.3')] },
});

@Controller()
export class BehorighetController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly register = new AnlaggningService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, ''), groups: u.groups };
  }

  /** Inloggad handläggares sakområden och om hen är chef. */
  @Get('/admin/min-behorighet')
  @UseBefore(authMiddleware, adminMiddleware)
  async min(@Req() req: Request) {
    const u = this.user(req);
    return { sakomraden: sakomraden(u.id, u.groups), chef: arChef(u.groups), alla: SAKOMRADEN, nivaer: NIVAER, organisation: organisation() };
  }

  /** Sekretessmarkera ett ärende, eller häv markeringen (niva null). */
  @Post('/admin/errands/:id/sekretess')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async sekretessArende(@Param('id') id: string, @Req() req: Request, @Body() b: { niva?: number | null; skal?: string }) {
    const e = await this.errands.getErrand(id);
    const u = this.user(req);
    if (!harSakomrade(e, u.id, u.groups)) throw new HttpException(403, 'Du har inte behörighet till ärendet');
    const nu = sekretessFor(e, await this.errands.getNotes(id).catch(() => []));
    if (!farSeSekretess(e, nu, u.id, u.groups)) throw new HttpException(403, 'Ärendet är sekretessmarkerat');
    const niva = b?.niva == null ? null : Number(b.niva);
    if (niva !== null && !NIVAER[niva]) throw new HttpException(400, 'Välj nivå 1–4');
    const skal = (b?.skal ?? '').trim();
    if (niva !== null && !skal) throw new HttpException(400, 'Ange skäl för sekretessen');
    if (niva === null && nu?.kalla === 'ARENDE' && nu.av !== u.id && !arChef(u.groups)) throw new HttpException(403, 'Bara den som markerade ärendet eller chefen kan häva markeringen');
    await this.arenden.handelse(id, { typ: 'SEKRETESS' as never, niva, text: skal, av: u.id, avNamn: u.namn } as never,
      niva ? `Ärendet sekretessmarkerat av ${u.namn}: ${NIVAER[niva]}. Skäl: ${skal}` : `Sekretessmarkeringen hävd av ${u.namn}.`, u.namn);
    logger.info(`Sekretess ${niva ? `nivå ${niva}` : 'hävd'} för ärende ${e.errandNumber} av ${u.id}`);
    return { ok: true };
  }

  /** Sekretessmarkera en hel anläggning (chef). Ärendena på anläggningen ärver markeringen. */
  @Post('/admin/anlaggningar/:id/sekretess')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async sekretessAnlaggning(@Param('id') id: string, @Req() req: Request, @Body() b: { niva?: number | null; skal?: string }) {
    const u = this.user(req);
    if (!arChef(u.groups)) throw new HttpException(403, 'Bara chef kan sekretessmarkera en anläggning');
    const niva = b?.niva == null ? null : Number(b.niva);
    if (niva !== null && !NIVAER[niva]) throw new HttpException(400, 'Välj nivå 1–4');
    const skal = (b?.skal ?? '').trim();
    if (niva !== null && !skal) throw new HttpException(400, 'Ange skäl för sekretessen');
    this.register.sattSekretess(id, niva ? { niva, skal, av: u.id, avNamn: u.namn } : null, u.namn);
    return { ok: true };
  }

  /** Behörigheter per handläggare (chef). */
  @Get('/admin/behorigheter')
  @UseBefore(authMiddleware, adminMiddleware)
  async behorigheter(@Req() req: Request) {
    if (!arChef(req.session.user?.groups)) throw new HttpException(403, 'Bara chef kan se behörigheterna');
    return { handlaggare: allaBehorigheter(), sakomraden: SAKOMRADEN, organisation: organisation() };
  }

  @Post('/admin/behorigheter/:username')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async sattBehorighet(@Param('username') username: string, @Req() req: Request, @Body() b: { sakomraden?: Sakomrade[] }) {
    const u = this.user(req);
    if (!arChef(u.groups)) throw new HttpException(403, 'Bara chef kan ändra behörigheter');
    if (!allaBehorigheter().some(h => h.username === username)) throw new HttpException(404, 'Handläggaren finns inte');
    const lista = (b?.sakomraden ?? []).filter(s => s in SAKOMRADEN);
    if (lista.length === 0) throw new HttpException(400, 'Välj minst ett sakområde');
    sattSakomraden(username, lista, u.namn);
    logger.info(`Behörighet för ${username} ändrad av ${u.id}: ${lista.join(', ')}`);
    return { ok: true };
  }

  /** Processbeskrivning för en ärendetyp (punkt 34). */
  @Get('/admin/hjalp')
  @UseBefore(authMiddleware, adminMiddleware)
  async hjalp(@QueryParam('typ') typ: string) {
    const alla = processer();
    return { processer: alla, vald: typ && alla[typ] ? typ : null };
  }

  /** Fråga assistenten (Eneo, simulerad i demon) med riktlinjerna som underlag. */
  @Post('/admin/hjalp/fraga')
  @UseBefore(authMiddleware, adminMiddleware)
  async fraga(@Body() b: { fraga?: string; typ?: string }) {
    const fraga = (b?.fraga ?? '').trim();
    if (!fraga) throw new HttpException(400, 'Skriv en fråga');
    const r = await fetch(`${API_BASE_URL}/eneo/hjalp`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ fraga, typ: b.typ }) }).catch(() => null);
    if (!r?.ok) throw new HttpException(502, 'Assistenten svarar inte just nu');
    return r.json();
  }
}
