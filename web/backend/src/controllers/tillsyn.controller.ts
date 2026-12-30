import { Body, Controller, Param, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';
import multer from 'multer';
import crypto from 'crypto';

import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService, UploadFile } from '@services/errand.service';
import { DokumentService } from '@services/dokument.service';
import { overklagandehanvisning } from '@services/aterkallelse.service';
import { ProcessService } from '@services/process.service';
import { lansstyrelseForArende } from '@services/lansstyrelse.service';
import { forbund } from '@/config/forbund';
import { Handling, TillstandService } from '@services/tillstand.service';
import { NotisService } from '@services/notis.service';
import { AnlaggningService, BILAGAN, partLage, tillsynsklass } from '@services/anlaggning.service';
import {
  CHECKLISTA, hinderForUtfall, kommuniceringsfrist, lagrumFor, SUBTYPER, TILLSYN_TYP, TillsynHandelse, tillsynLage, TillsynService, TillsynUtfall, TILLSYNSUTFALL,
} from '@services/tillsyn.service';
import { logger } from '@utils/logger';
import { maskeraIdnummer } from '@utils/personnummer';
import { Errand } from '@/data-contracts/rtj-management/data-contracts';

/**
 * Tillsyn enligt LSO och LBE (Nytt i tjänsten), specifikationen 5.2 och gapanalysen punkt 16–18.
 * Ett ärende per anläggning, utan separat åtgärdsärende.
 */
const filer = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 }, defParamCharset: 'utf8' }).array('files', 10);
const filerI = (req: Request) => ((req.files as UploadFile[] | undefined) ?? []);
const falt = (req: Request, namn: string) => (typeof req.body?.[namn] === 'string' ? (req.body[namn] as string) : undefined);
const idag = () => new Date().toISOString().slice(0, 10);
const sv = (d: string) => new Date(d).toLocaleDateString('sv-SE');
const AVSLUTADE = ['DECIDED', 'CLOSED', 'REJECTED'];
/** Antal kontrollpunkter i checklistan som inte är bedömda i det sparade protokollet. */
const obedomdaPunkter = (lage: ReturnType<typeof tillsynLage>) => {
  const bedomda = new Set((lage.protokoll?.punkter ?? []).map(p => p.id));
  return lage.checklista.flatMap(o => o.punkter).filter(p => !bedomda.has(p.id)).length;
};
const brister = (n: number) => `${n} ${n === 1 ? 'brist' : 'brister'}`;

@Controller()
export class TillsynController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly tillsyn = new TillsynService();
  private readonly dokument = new DokumentService();
  private readonly notiser = new NotisService();
  private readonly process = new ProcessService();
  private readonly register = new AnlaggningService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '') };
  }
  private krav(t: unknown, f: string, max = 4000) {
    const s = typeof t === 'string' ? t.trim() : '';
    if (!s) throw new HttpException(400, `${f} saknas`);
    return s.slice(0, max);
  }
  private async arende(id: string, tillatAvslutat = false): Promise<Errand> {
    const e = await this.errands.getErrand(id);
    if (e.typeSlug !== TILLSYN_TYP) throw new HttpException(400, 'Ärendet är inte en tillsyn');
    if (!tillatAvslutat && AVSLUTADE.includes(e.status ?? '')) throw new HttpException(409, 'Tillsynen är redan beslutad');
    return e;
  }

  /** Starta tillsyn från anläggningen: lag, subtyp och eventuellt planerat datum. */
  @Post('/admin/anlaggningar/:anlId/tillsyn')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async starta(@Param('anlId') anlId: string, @Req() req: Request, @Body() body: { lagar?: string[]; subtyp?: string; planerat?: string; anledning?: string; epost?: string }) {
    const a = this.register.hamta(anlId);
    if (!a) throw new HttpException(404, 'Anläggningen finns inte');
    if (a.status !== 'AKTIV') throw new HttpException(409, 'Tillsyn kan bara göras på en aktiv anläggning');
    const lagar = (body?.lagar ?? []).filter(l => l === 'LSO' || l === 'LBE');
    if (lagar.length === 0) throw new HttpException(400, 'Välj LSO, LBE eller båda');
    const subtyp = body?.subtyp && SUBTYPER[body.subtyp] ? body.subtyp : 'REGELBUNDEN';
    const u = this.user(req);
    const nr = a.parter.find(p => p.roll === 'NYTTJANDERATTSHAVARE' && partLage(p) === 'NUVARANDE');
    const mottagare = await this.tillsyn.mottagare(nr ? { typ: nr.typ, idnr: nr.idnr } : undefined);
    const id = await this.tillsyn.skapaArende({
      typeSlug: TILLSYN_TYP,
      title: `Tillsyn ${lagar.join(' och ')} – ${a.namn}`,
      description: [SUBTYPER[subtyp], body?.anledning?.trim()].filter(Boolean).join(': '),
      assignedUserId: u.id,
      reporterUserId: mottagare,
      applicantEmail: body?.epost || undefined,
    });
    if (nr) {
      await this.tillsyn.laggTillPart(id, nr.typ === 'ORG'
        ? { role: 'APPLICANT', organizationName: nr.namn, externalId: nr.idnr, externalIdType: 'ORGNR' }
        : { role: 'APPLICANT', firstName: nr.namn.split(' ')[0], lastName: nr.namn.split(' ').slice(1).join(' '), externalId: nr.idnr, externalIdType: 'PRIVATE' }).catch(e => logger.warn(`Part kunde inte läggas till: ${(e as Error).message}`));
    }
    await this.arenden.handelse(id, { typ: 'TILLSYN_START' as never, lagar, subtyp, anlaggningId: a.id, datum: body?.planerat } as never,
      `Tillsyn ${lagar.join(' och ')} startad av ${u.namn} (${SUBTYPER[subtyp].toLowerCase()})${body?.anledning ? `: ${body.anledning}` : ''}.`, u.namn);
    if (body?.planerat) {
      await this.arenden.handelse(id, { typ: 'PLATSBESOK_BOKAT', datum: body.planerat, av: u.id, avNamn: u.namn }, `Platsbesök planerat ${sv(body.planerat)}.`, u.namn);
      await this.arenden.status(id, 'INSPECTION_SCHEDULED').catch(() => undefined);
    }
    const nummer = await this.errands.getErrand(id).then(e => e.errandNumber).catch(() => undefined);
    this.register.koppla(a.id, id, u.namn, `Tillsyn ${lagar.join(' och ')} startad (${nummer ?? ''})`);
    return { id };
  }

  /** Verksamhetens e-postadress, som kommuniceringen och besluten skickas till. */
  @Post('/admin/tillsyn/:id/epost')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async epost(@Param('id') id: string, @Req() req: Request, @Body() body: { epost?: string }) {
    await this.arende(id, true);
    const epost = this.krav(body?.epost, 'E-postadress', 254);
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(epost)) throw new HttpException(400, 'Ange en giltig e-postadress');
    await this.tillsyn.sattEpost(id, epost);
    await this.arenden.handelse(id, { typ: 'EPOSTADRESS' as never, av: this.user(req).id } as never, 'Verksamhetens e-postadress sparad.', this.user(req).namn);
    return { ok: true };
  }

  /**
   * Skicka ett beslut med e-post, med beslutet bifogat. Beslutet är redan fattat, så ett fel stoppar inget. Det
   * syns i ärendet, så att handläggaren kan skicka beslutet på ett annat sätt.
   */
  private async skickaBeslut(e: Errand, amne: string, text: string, pdf: { namn: string; innehall: Buffer } | null, av: string) {
    let hinder = !e.applicantEmail ? 'e-postadress saknas' : !pdf ? 'beslutsdokumentet kunde inte skapas' : '';
    if (!hinder) {
      await this.notiser.skickaEpost(e.applicantEmail!, amne, text, [pdf!]).catch((err: Error) => {
        logger.warn(`Beslutet i ${e.id} kunde inte skickas: ${err.message}`);
        hinder = 'e-posten gick inte att skicka';
      });
    }
    await this.arenden.handelse(e.id!, { typ: 'UTSKICK' as never, godkand: !hinder, text: hinder } as never,
      hinder ? `Beslutet är inte skickat till verksamheten: ${hinder}. Skicka det på ett annat sätt.` : 'Beslutet är skickat till verksamheten med e-post.', av);
  }

  @Post('/admin/tillsyn/:id/platsbesok')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async platsbesok(@Param('id') id: string, @Req() req: Request, @Body() body: { datum?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const datum = this.krav(body?.datum, 'Datum', 10);
    await this.arenden.handelse(id, { typ: 'PLATSBESOK_BOKAT', datum, av: u.id, avNamn: u.namn }, `Platsbesök bokat ${sv(datum)}.`, u.namn);
    await this.arenden.status(id, 'INSPECTION_SCHEDULED').catch(() => undefined);
    return { ok: true };
  }

  /** Tillsyn utan platsbesök, med motivering (punkt 17). */
  @Post('/admin/tillsyn/:id/utan-platsbesok')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async utanPlatsbesok(@Param('id') id: string, @Req() req: Request, @Body() body: { motivering?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const text = this.krav(body?.motivering, 'Motivering');
    await this.arenden.handelse(id, { typ: 'UTAN_PLATSBESOK' as never, text, av: u.id, avNamn: u.namn } as never, `Tillsyn utan platsbesök: ${text}`, u.namn);
    return { ok: true };
  }

  /** Protokoll: besöksdatum, närvarande och resultat per kontrollpunkt. Kan sparas flera gånger. */
  @Post('/admin/tillsyn/:id/protokoll')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async protokoll(@Param('id') id: string, @Req() req: Request, @Body() body: { datum?: string; narvarande?: string; punkter?: TillsynHandelse['punkter']; sammanfattning?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const datum = this.krav(body?.datum, 'Datum för tillsynen', 10);
    const punkter = (body?.punkter ?? []).filter(p => p && typeof p.id === 'string' && ['OK', 'BRIST', 'EJ_AKTUELLT'].includes(p.resultat));
    const antal = (r: string) => punkter.filter(p => p.resultat === r).length;
    await this.arenden.handelse(id, { typ: 'PROTOKOLL' as never, datum, narvarande: (body?.narvarande ?? '').slice(0, 500), punkter, text: (body?.sammanfattning ?? '').slice(0, 4000), av: u.id, avNamn: u.namn } as never,
      `Tillsynsprotokoll ${sv(datum)}: ${antal('OK')} utan anmärkning, ${antal('BRIST')} med brist, ${antal('EJ_AKTUELLT')} ej aktuella.`, u.namn);
    // Punkter markerade som brist blir brister. Ändras en punkt tillbaka tas dess brist bort.
    const lage = tillsynLage(await this.errands.getNotes(id));
    const punktinfo = new Map(lage.checklista.flatMap(o => o.punkter.map(p => [p.id, { text: p.text, omrade: o.omrade }] as const)));
    const lbeOmrade = (o: string) => CHECKLISTA.LBE.some(x => x.omrade === o);
    for (const p of punkter) {
      const info = punktinfo.get(p.id);
      const finns = lage.brister.find(b => b.punktId === p.id);
      if (p.resultat === 'BRIST' && info) {
        const beskrivning = `${info.text}${p.anteckning?.trim() ? `: ${p.anteckning.trim()}` : ''}`;
        if (!finns || finns.beskrivning !== beskrivning) {
          const brist = { id: finns?.id ?? crypto.randomUUID(), punktId: p.id, beskrivning, omrade: info.omrade, lagrum: finns?.lagrum ?? (lbeOmrade(info.omrade) ? 'LBE 6 §' : 'LSO 2 kap. 2 §'), bilagor: finns?.bilagor ?? [], av: u.namn };
          await this.arenden.handelse(id, { typ: 'BRIST' as never, brist } as never, `Brist från protokollet: ${beskrivning}`, u.namn);
        }
      } else if (finns) {
        await this.arenden.handelse(id, { typ: 'BRIST_BORTTAGEN' as never, bristId: finns.id } as never, `Brist borttagen (punkten ändrad i protokollet): ${finns.beskrivning}`, u.namn);
      }
    }
    await this.arenden.status(id, 'ONGOING').catch(() => undefined);
    return { ok: true };
  }

  /** En brist med beskrivning, område, lagrum och foto. */
  @Post('/admin/tillsyn/:id/brister')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async brist(@Param('id') id: string, @Req() req: Request) {
    await this.arende(id);
    const u = this.user(req);
    const beskrivning = this.krav(falt(req, 'beskrivning'), 'Beskrivning av bristen');
    const bilagor: Handling[] = [];
    for (const f of filerI(req)) bilagor.push(await this.arenden.laddaUpp(id, f));
    const brist = { id: crypto.randomUUID(), beskrivning, omrade: falt(req, 'omrade'), lagrum: falt(req, 'lagrum'), bilagor, av: u.namn };
    await this.arenden.handelse(id, { typ: 'BRIST' as never, brist } as never, `Brist: ${beskrivning}${bilagor.length ? ` (${bilagor.length} foto)` : ''}`, u.namn);
    return { ok: true, id: brist.id };
  }

  /** Lägg till foto eller dokument på en befintlig brist. */
  @Post('/admin/tillsyn/:id/brister/:bristId/foto')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware, filer)
  async bristFoto(@Param('id') id: string, @Param('bristId') bristId: string, @Req() req: Request) {
    await this.arende(id);
    const u = this.user(req);
    const brist = tillsynLage(await this.errands.getNotes(id)).brister.find(b => b.id === bristId);
    if (!brist) throw new HttpException(404, 'Bristen finns inte');
    if (filerI(req).length === 0) throw new HttpException(400, 'Välj minst en fil');
    const nya: Handling[] = [];
    for (const f of filerI(req)) nya.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'BRIST' as never, brist: { ...brist, tid: undefined, bilagor: [...(brist.bilagor ?? []), ...nya] } } as never,
      `Foto till brist: ${brist.beskrivning} (${nya.map(b => b.namn).join(', ')})`, u.namn);
    return { ok: true };
  }

  @Post('/admin/tillsyn/:id/brister/:bristId/ta-bort')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async taBortBrist(@Param('id') id: string, @Param('bristId') bristId: string, @Req() req: Request) {
    await this.arende(id);
    const u = this.user(req);
    await this.arenden.handelse(id, { typ: 'BRIST_BORTTAGEN' as never, bristId } as never, 'En brist togs bort.', u.namn);
    return { ok: true };
  }

  /**
   * Kommunicering: bristerna till verksamheten, med frist att yttra sig (specifikationen). Den skickas med e-post.
   * Saknas adress anger handläggaren hur den har skickats i stället. Går e-posten inte iväg registreras inget.
   */
  @Post('/admin/tillsyn/:id/kommunicering')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async kommunicering(@Param('id') id: string, @Req() req: Request, @Body() body: { text?: string; annatSatt?: string }) {
    const e = await this.arende(id);
    const u = this.user(req);
    const lage = tillsynLage(await this.errands.getNotes(id));
    if (!lage.protokoll && !lage.platsbesok.utanBesok) throw new HttpException(409, 'Spara protokollet innan kommuniceringen');
    if (lage.brister.length === 0) throw new HttpException(409, 'Registrera minst en brist innan kommuniceringen');
    const annatSatt = e.applicantEmail ? '' : this.krav(body?.annatSatt, 'Verksamhetens e-postadress, eller hur kommuniceringen skickas i stället,', 200);
    const obedomda = lage.protokoll ? obedomdaPunkter(lage) : 0;
    if (obedomda > 0) throw new HttpException(409, `Bedöm alla kontrollpunkter i protokollet först (${obedomda} återstår)`);
    const frist = kommuniceringsfrist(lage.lagar);
    const a = lage.start?.anlaggningId ? this.register.hamta(lage.start.anlaggningId) : undefined;
    const svara = e.reporterUserId ? 'Svara på Mina sidor.' : `Kontakta handläggaren ${u.namn}.`;
    const namn = `Kommunicering ${e.errandNumber ?? ''}.pdf`;
    const pdf = await this.dokument.renderTillstandPdf({
      rubrik: `Kommunicering efter tillsyn ${lage.lagar.join(' och ')}`,
      diarienummer: e.errandNumber ?? id,
      anlaggning: a ? `${a.namn}, ${a.adress}` : '',
      tillsynsdatum: lage.protokoll?.datum ?? '',
      brister: lage.brister.map((b, i) => `${i + 1}. ${b.beskrivning}${b.lagrum ? ` (${b.lagrum})` : ''}`).join('\n') || 'Inga brister',
      meddelande: (body?.text ?? '').trim(),
      frist: `Ni har möjlighet att yttra er senast ${frist}. ${svara}`,
      handlaggare: u.namn,
    }).catch((err: Error) => {
      logger.warn(`Kommuniceringen kunde inte skapas som PDF: ${err.message}`);
      throw new HttpException(502, 'Dokumentet kunde inte skapas. Kommuniceringen är inte skickad, försök igen.');
    });
    const bilaga = await this.arenden.laddaUppPdf(id, namn, pdf);
    if (e.applicantEmail) {
      await this.notiser.skickaEpost(e.applicantEmail, `Kommunicering efter tillsyn ${e.errandNumber ?? ''}`,
        [`Räddningstjänsten har noterat ${brister(lage.brister.length)} vid tillsynen. De står i det bifogade dokumentet.`, (body?.text ?? '').trim(), `Ni kan yttra er senast ${frist}. ${svara}`].filter(Boolean).join('\n\n'),
        [{ namn, innehall: pdf }]);
    }
    const satt = annatSatt || 'e-post';
    await this.arenden.handelse(id, { typ: 'KOMMUNICERING' as never, frist, text: (body?.text ?? '').slice(0, 4000), sammanhang: satt, bilagor: [bilaga], av: u.id, avNamn: u.namn } as never,
      `Kommunicering skickad till verksamheten (${satt}) med ${brister(lage.brister.length)}. Yttrande senast ${sv(frist)}.`, u.namn);
    await this.arenden.status(id, 'AWAITING_STATEMENT').catch(() => undefined);
    await this.notiser.skapa(id, e.reporterUserId, `Tillsyn: räddningstjänsten har noterat ${brister(lage.brister.length)}. Yttra er senast ${frist}.`, u.id);
    return { ok: true, frist };
  }

  /** Verksamheten yttrar sig över kommuniceringen på Mina sidor, med text och filer. */
  @Post('/citizen/tillsyn/:id/yttrande')
  @UseBefore(authMiddleware, filer)
  async yttrande(@Param('id') id: string, @Req() req: Request) {
    const user = req.session.user!;
    const e = await this.errands.getErrand(id);
    if (user.type !== 'citizen' || e.reporterUserId !== `medborgare-${user.personNumber}` || e.typeSlug !== TILLSYN_TYP) throw new HttpException(403, 'FORBIDDEN');
    const text = this.krav(falt(req, 'text'), 'Yttrandet');
    const bilagor: Handling[] = [];
    for (const f of filerI(req)) bilagor.push(await this.arenden.laddaUpp(id, f));
    await this.arenden.handelse(id, { typ: 'YTTRANDE' as never, text, bilagor } as never, `Yttrande från verksamheten: ${text}`, 'Sökande');
    await this.arenden.status(id, 'ONGOING').catch(() => undefined);
    await this.notiser.skapaTill(id, e.assignedUserId ? [e.assignedUserId] : this.notiser.handlaggare(), `Verksamheten har yttrat sig i tillsynen ${e.errandNumber ?? ''}`, e.reporterUserId ?? 'sokande');
    return { ok: true };
  }

  /**
   * Beslut: avskrivning beslutas direkt. Föreläggande, förbud och återkallelse kräver krav och åtgärdstid
   * per brist (utom återkallelse) och kvalitetsgranskning av en annan handläggare (specifikationen).
   */
  @Post('/admin/tillsyn/:id/beslutsforslag')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async beslutsforslag(@Param('id') id: string, @Req() req: Request, @Body() body: { utfall?: TillsynUtfall; motivering?: string; krav?: TillsynHandelse['krav']; utanKommunicering?: string; stod?: string }) {
    const e = await this.arende(id);
    const u = this.user(req);
    const utfall = body?.utfall;
    if (!utfall || !TILLSYNSUTFALL[utfall]) throw new HttpException(400, 'Välj utfall');
    const lage = tillsynLage(await this.errands.getNotes(id));
    if (lage.beslut) throw new HttpException(409, 'Tillsynen är redan beslutad');
    if (!lage.protokoll && !lage.platsbesok.utanBesok) throw new HttpException(409, 'Spara protokollet innan beslutet');
    if (lage.protokoll && obedomdaPunkter(lage) > 0) throw new HttpException(409, `Bedöm alla kontrollpunkter i protokollet först (${obedomdaPunkter(lage)} återstår)`);
    if (TILLSYNSUTFALL[utfall].baraLbe && !lage.lagar.includes('LBE')) throw new HttpException(400, 'Återkallelse av tillstånd gäller bara LBE');
    if (utfall === 'AVSKRIVNING_INGA_BRISTER' && lage.brister.length > 0) throw new HttpException(409, 'Tillsynen har brister. Välj ett annat utfall.');
    const utanKommunicering = TILLSYNSUTFALL[utfall].granskas && lage.beslutshinder ? (body.utanKommunicering ?? '').trim().slice(0, 2000) : '';
    const hinder = hinderForUtfall(lage, utfall, utanKommunicering);
    if (hinder) throw new HttpException(409, hinder);
    const motivering = this.krav(body.motivering, 'Motivering');
    const krav = (body.krav ?? []).filter(k => lage.brister.some(b => b.id === k.bristId) && k.krav?.trim() && /^\d{4}-\d{2}-\d{2}$/.test(k.atgardstid ?? ''));
    if (TILLSYNSUTFALL[utfall].uppfoljning && krav.length < lage.brister.length) throw new HttpException(400, 'Ange krav och åtgärdstid för varje brist');
    const forslag: TillsynHandelse = { typ: 'BESLUTSFORSLAG', tid: new Date().toISOString(), utfallKod: utfall, motivering, krav, utanKommunicering: utanKommunicering || undefined, stod: (body.stod ?? '').trim().slice(0, 1000) || undefined, av: u.id, avNamn: u.namn };
    if (!TILLSYNSUTFALL[utfall].granskas) {
      await this.verkstall(e, forslag, u, null);
      return { ok: true };
    }
    await this.arenden.handelse(id, forslag as never, `Beslutsförslag (${TILLSYNSUTFALL[utfall].text.toLowerCase()}) av ${u.namn}, skickat till kvalitetsgranskning.`, u.namn);
    await this.notiser.skapaTill(id, this.notiser.handlaggare(), `Beslutsförslag i tillsyn väntar på kvalitetsgranskning: ${e.errandNumber ?? ''} (${u.namn})`, u.id);
    return { ok: true };
  }

  @Post('/admin/tillsyn/:id/kvalitetsgranskning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async kvalitetsgranskning(@Param('id') id: string, @Req() req: Request, @Body() body: { godkann?: boolean; kommentar?: string }) {
    const e = await this.arende(id);
    const u = this.user(req);
    const lage = tillsynLage(await this.errands.getNotes(id));
    const forslag = lage.forslag;
    if (!forslag) throw new HttpException(409, 'Det finns inget beslutsförslag att granska');
    if (forslag.av === u.id) throw new HttpException(403, 'Kvalitetsgranskningen görs av en annan handläggare än den som föreslog beslutet');
    const kommentar = (body?.kommentar ?? '').trim().slice(0, 2000);
    if (!body?.godkann && !kommentar) throw new HttpException(400, 'Skriv vad som behöver ändras innan förslaget skickas tillbaka');
    const hinder = body?.godkann ? hinderForUtfall(lage, forslag.utfallKod!, forslag.utanKommunicering) : null;
    if (hinder) throw new HttpException(409, hinder);
    await this.arenden.handelse(id, { typ: 'KVALITETSGRANSKNING', godkand: !!body?.godkann, text: kommentar, av: u.id, avNamn: u.namn },
      body?.godkann ? `Beslutsförslaget kvalitetsgranskat och godkänt av ${u.namn}.` : `Beslutsförslaget skickades tillbaka av ${u.namn}${kommentar ? `: ${kommentar}` : '.'}`, u.namn);
    if (!body?.godkann) {
      await this.notiser.skapa(id, forslag.av, `Ditt beslutsförslag i tillsynen ${e.errandNumber ?? ''} skickades tillbaka av ${u.namn}${kommentar ? `: ${kommentar}` : ''}`, u.id);
      return { ok: true };
    }
    await this.verkstall(e, forslag, { id: forslag.av ?? '', namn: forslag.avNamn ?? '' }, u);
    return { ok: true };
  }

  private async verkstall(e: Errand, f: TillsynHandelse, handlaggare: { id: string; namn: string }, granskare: { id: string; namn: string } | null) {
    const id = e.id!;
    const utfall = f.utfallKod!;
    const u = TILLSYNSUTFALL[utfall];
    const lage = tillsynLage(await this.errands.getNotes(id));
    const a = lage.start?.anlaggningId ? this.register.hamta(lage.start.anlaggningId) : undefined;
    const kravText = (f.krav ?? []).map((k, i) => {
      const b = lage.brister.find(x => x.id === k.bristId);
      return `${i + 1}. ${b?.beskrivning ?? ''}${b?.lagrum ? ` (${b.lagrum})` : ''}\n   Krav: ${k.krav}. Åtgärdat senast ${k.atgardstid}.`;
    }).join('\n');
    const motivering = [f.motivering, f.utanKommunicering && `Beslutet fattas utan att verksamheten har fått yttra sig under hela svarstiden. Skäl: ${f.utanKommunicering}`].filter(Boolean).join('\n\n');
    await this.arenden.besluta(id, { decisionType: utfall, value: u.uppfoljning || utfall === 'ATERKALLELSE' ? 'ORDER' : 'DISMISSED', description: [motivering, kravText].filter(Boolean).join('\n\n'), createdBy: handlaggare.namn });
    // Återkallelse: anläggningens gällande tillstånd återkallas.
    if (utfall === 'ATERKALLELSE' && a) {
      for (const tid of a.arendeIds) {
        for (const p of (await this.arenden.tillstand(tid).catch(() => [])).filter(x => x.status !== 'REVOKED' && x.id)) {
          const aterkallat = await this.tillsyn.aterkallaTillstand(tid, p.id!).then(() => true, err => {
            logger.warn(`Tillståndet kunde inte återkallas: ${(err as Error).message}`);
            return false;
          });
          if (aterkallat && ['EXPLOSIV_VARA', 'BRANDFARLIG_VARA'].includes(p.permitType ?? '')) await this.process.tillstandAterkallat(tid, p.permitType === 'EXPLOSIV_VARA');
        }
      }
    }
    let beslutspdf: Buffer | null = null;
    try {
      const pdf = await this.dokument.renderTillstandPdf({
        rubrik: `Beslut efter tillsyn: ${u.text.toLowerCase()}`,
        diarienummer: e.errandNumber ?? id,
        anlaggning: a ? `${a.namn}, ${a.adress} (${a.id})` : '',
        grund: a ? [...a.grund.bilaga.map(n => `Bilagan p. ${n}: ${BILAGAN[n]}`), a.grund.lokal ?? '', a.grund.farlig ?? ''].filter(Boolean).join('\n') + `\nTillsynsklass ${tillsynsklass(a)}` : '',
        tillsynsdatum: lage.protokoll?.datum ?? '',
        beslut: u.text,
        krav: kravText,
        motivering,
        lagrum: lagrumFor(utfall, lage.lagar, lage.brister, f.stod),
        overklagan: overklagandehanvisning({ decisionType: utfall }, await lansstyrelseForArende(e)),
        handlaggare: handlaggare.namn,
        kvalitetsgranskare: granskare?.namn ?? '',
        datum: idag(),
      });
      beslutspdf = pdf;
      await this.errands.addDecisionPdf(id, e.errandNumber ?? id, pdf);
    } catch (err) {
      logger.warn(`Beslutsdokument för tillsyn kunde inte skapas: ${(err as Error).message}`);
    }
    await this.arenden.status(id, u.uppfoljning ? 'FOLLOW_UP' : 'CLOSED').catch(err => logger.warn(`Status efter beslut: ${(err as Error).message}`));
    await this.arenden.handelse(id, { typ: 'BESLUT', utfallKod: utfall, krav: f.krav, av: handlaggare.id, avNamn: handlaggare.namn, granskare: granskare?.namn } as never,
      `Beslut: ${u.text.toLowerCase()}. Beslutat av ${handlaggare.namn}${granskare ? `, kvalitetsgranskat av ${granskare.namn}` : ''}.`, granskare?.namn ?? handlaggare.namn);
    // Anläggningen: senaste tillsyn och logg
    if (a && lage.protokoll?.datum) this.register.senasteTillsyn(a.id, lage.protokoll.datum, handlaggare.namn, id);
    const av = granskare?.id ?? handlaggare.id;
    await this.notiser.skapaTill(id, [handlaggare.id, e.assignedUserId], `Beslut i tillsynen ${e.errandNumber ?? ''}: ${u.text.toLowerCase()}`, av, 'UPDATE', 'DECISION');
    await this.notiser.skapa(id, e.reporterUserId, `Beslut efter tillsyn ${e.errandNumber ?? ''}: ${u.text.toLowerCase()}`, av, 'UPDATE', 'DECISION');
    await this.skickaBeslut(e, `Beslut efter tillsyn ${e.errandNumber ?? ''}`, `Räddningstjänsten har fattat beslut efter tillsynen: ${u.text.toLowerCase()}. Beslutet är bifogat.`,
      beslutspdf && { namn: `Beslut ${e.errandNumber ?? ''}.pdf`, innehall: beslutspdf }, handlaggare.namn);
  }

  // ---- Uppföljning efter föreläggande eller förbud (specifikationen 5.2) ----

  private async uppfoljningsarende(id: string) {
    const e = await this.arende(id, true);
    if (e.status !== 'FOLLOW_UP') throw new HttpException(409, 'Tillsynen är inte i uppföljning');
    return e;
  }

  /** Verksamheten rapporterar att en brist är åtgärdad, med text och foto, på Mina sidor. */
  @Post('/citizen/tillsyn/:id/atgard/:bristId')
  @UseBefore(authMiddleware, filer)
  async atgard(@Param('id') id: string, @Param('bristId') bristId: string, @Req() req: Request) {
    const user = req.session.user!;
    const e = await this.errands.getErrand(id);
    if (user.type !== 'citizen' || e.reporterUserId !== `medborgare-${user.personNumber}` || e.typeSlug !== TILLSYN_TYP) throw new HttpException(403, 'FORBIDDEN');
    if (e.status !== 'FOLLOW_UP') throw new HttpException(409, 'Tillsynen är inte i uppföljning');
    const lage = tillsynLage(await this.errands.getNotes(id));
    const u = lage.uppfoljning.find(x => x.bristId === bristId);
    if (!u) throw new HttpException(404, 'Bristen finns inte');
    if (u.lage === 'GODKAND') throw new HttpException(409, 'Bristen är redan godkänd');
    const text = this.krav(falt(req, 'text'), 'Beskrivning av åtgärden');
    const bilagor: Handling[] = [];
    for (const f of filerI(req)) bilagor.push(await this.arenden.laddaUpp(id, f));
    const brist = lage.brister.find(b => b.id === bristId);
    await this.arenden.handelse(id, { typ: 'ATGARD' as never, bristId, text, bilagor } as never, `Verksamheten har åtgärdat: ${brist?.beskrivning ?? ''}. ${text}`, 'Sökande');
    await this.notiser.skapaTill(id, e.assignedUserId ? [e.assignedUserId] : this.notiser.handlaggare(), `Verksamheten har rapporterat en åtgärd i tillsynen ${e.errandNumber ?? ''}`, e.reporterUserId ?? 'sokande');
    return { ok: true };
  }

  /** Handläggaren godkänner åtgärden (klarmarkerar bristen) eller underkänner den med kommentar. */
  @Post('/admin/tillsyn/:id/brister/:bristId/bedomning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async bedomning(@Param('id') id: string, @Param('bristId') bristId: string, @Req() req: Request, @Body() body: { godkand?: boolean; kommentar?: string }) {
    const e = await this.uppfoljningsarende(id);
    const u = this.user(req);
    const lage = tillsynLage(await this.errands.getNotes(id));
    if (!lage.uppfoljning.some(x => x.bristId === bristId)) throw new HttpException(404, 'Bristen finns inte');
    if (typeof body?.godkand !== 'boolean') throw new HttpException(400, 'Ange om åtgärden godkänns');
    const kommentar = body.godkand ? (body.kommentar ?? '').trim() : this.krav(body.kommentar, 'Kommentar till verksamheten');
    const brist = lage.brister.find(b => b.id === bristId);
    await this.arenden.handelse(id, { typ: 'BRIST_BEDOMD' as never, bristId, godkand: body.godkand, text: kommentar, av: u.id, avNamn: u.namn } as never,
      `${body.godkand ? 'Brist åtgärdad och godkänd' : 'Åtgärden godtas inte'}: ${brist?.beskrivning ?? ''}${kommentar ? `. ${kommentar}` : ''}`, u.namn);
    await this.notiser.skapa(id, e.reporterUserId, body.godkand
      ? `Räddningstjänsten har godkänt er åtgärd: ${brist?.beskrivning ?? ''}`
      : `Räddningstjänsten godtar inte er åtgärd: ${brist?.beskrivning ?? ''}. ${kommentar}`, u.id);
    return { ok: true };
  }

  /**
   * Förslag om vite när åtgärdstiden har passerat: en tjänsteskrivelse till direktionen. Ärendet till
   * direktionen läggs manuellt i Public 360 (punkt 30), och direktionens beslut dokumenteras i tillsynen.
   */
  @Post('/admin/tillsyn/:id/vite')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async vite(@Param('id') id: string, @Req() req: Request, @Body() body: { belopp?: string; text?: string }) {
    const e = await this.uppfoljningsarende(id);
    const u = this.user(req);
    const lage = tillsynLage(await this.errands.getNotes(id));
    const passerade = lage.uppfoljning.filter(x => x.passerad);
    if (passerade.length === 0) throw new HttpException(409, 'Ingen åtgärdstid har passerat');
    const belopp = this.krav(body?.belopp, 'Vitesbelopp', 50);
    this.krav(body?.text, 'Motivering till förslaget om vite');
    const a = lage.start?.anlaggningId ? this.register.hamta(lage.start.anlaggningId) : undefined;
    const nr = a?.parter.find(p => p.roll === 'NYTTJANDERATTSHAVARE' && partLage(p) === 'NUVARANDE');
    let bilaga: Handling | undefined;
    try {
      const pdf = await this.dokument.renderTillstandPdf({
        rubrik: 'Tjänsteskrivelse: förslag om föreläggande med vite',
        till: `Direktionen för ${forbund().formelltNamn}`,
        diarienummer: e.errandNumber ?? id,
        anlaggning: a ? `${a.namn}, ${a.adress} (${a.id})` : '',
        adressat: nr ? `${nr.namn} (${maskeraIdnummer(nr.idnr)})` : '',
        bakgrund: `Vid tillsyn ${lage.protokoll?.datum ?? ''} framkom brister. Föreläggande meddelades ${sv(lage.beslut?.tid ?? idag())}. Följande krav är inte uppfyllda inom åtgärdstiden:`,
        ejUppfyllda: passerade.map((x, i) => `${i + 1}. ${x.krav} (åtgärdat senast ${x.atgardstid})`).join('\n'),
        forslag: `Direktionen förelägger ${nr?.namn ?? 'verksamheten'} att åtgärda bristerna vid ett vite om ${belopp}.`,
        motivering: (body?.text ?? '').trim(),
        lagrum: lagrumFor('VITE', lage.lagar, lage.brister.filter(b => passerade.some(x => x.bristId === b.id))),
        handlaggare: u.namn,
        datum: idag(),
      });
      bilaga = await this.arenden.laddaUppPdf(id, `Tjänsteskrivelse vite ${e.errandNumber ?? ''}.pdf`, pdf);
    } catch (err) {
      logger.warn(`Tjänsteskrivelsen kunde inte skapas: ${(err as Error).message}`);
    }
    await this.arenden.handelse(id, { typ: 'VITESFORSLAG' as never, belopp, text: (body?.text ?? '').trim(), bilagor: bilaga ? [bilaga] : [], av: u.id, avNamn: u.namn } as never,
      `Förslag om vite (${belopp}) till direktionen. Tjänsteskrivelsen läggs i Public 360.`, u.namn);
    return { ok: true };
  }

  /** Avsluta tillsynen när alla brister är åtgärdade: avskrivningsbeslut och anläggningens logg. */
  @Post('/admin/tillsyn/:id/avsluta')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async avsluta(@Param('id') id: string, @Req() req: Request, @Body() body: { motivering?: string }) {
    const e = await this.uppfoljningsarende(id);
    const u = this.user(req);
    const lage = tillsynLage(await this.errands.getNotes(id));
    const oppna = lage.uppfoljning.filter(x => x.lage !== 'GODKAND');
    if (oppna.length > 0) throw new HttpException(409, `${brister(oppna.length)} är inte godkända`);
    const motivering = this.krav(body?.motivering, 'Motivering');
    const a = lage.start?.anlaggningId ? this.register.hamta(lage.start.anlaggningId) : undefined;
    await this.arenden.besluta(id, { decisionType: 'AVSKRIVNING_EFTER_UPPFOLJNING', value: 'DISMISSED', description: motivering, createdBy: u.namn });
    let beslutspdf: Buffer | null = null;
    try {
      const pdf = await this.dokument.renderTillstandPdf({
        rubrik: 'Beslut: avskrivning efter uppföljning',
        diarienummer: e.errandNumber ?? id,
        anlaggning: a ? `${a.namn}, ${a.adress} (${a.id})` : '',
        atgardade: lage.uppfoljning.map((x, i) => `${i + 1}. ${x.krav}: åtgärdat och godkänt ${sv(x.bedomning?.tid ?? idag())}`).join('\n'),
        beslut: 'Ärendet avskrivs. Samtliga brister är åtgärdade.',
        motivering,
        handlaggare: u.namn,
        datum: idag(),
      });
      beslutspdf = pdf;
      await this.arenden.laddaUppPdf(id, `Avskrivningsbeslut ${e.errandNumber ?? ''}.pdf`, pdf).then(b =>
        this.arenden.handelse(id, { typ: 'HANDLINGAR', sammanhang: 'BESLUTSBILAGA', bilagor: [b] }, 'Avskrivningsbeslut skapat.', u.namn));
    } catch (err) {
      logger.warn(`Avskrivningsbeslutet kunde inte skapas: ${(err as Error).message}`);
    }
    await this.arenden.handelse(id, { typ: 'AVSLUT' as never, motivering, av: u.id, avNamn: u.namn } as never, `Tillsynen avslutad och avskriven av ${u.namn}: samtliga brister åtgärdade.`, u.namn);
    await this.arenden.status(id, 'CLOSED').catch(() => undefined);
    if (a) this.register.logga(a.id, u.namn, `Tillsyn ${e.errandNumber ?? ''} avslutad efter uppföljning: samtliga brister åtgärdade`, id);
    await this.notiser.skapa(id, e.reporterUserId, `Tillsynen ${e.errandNumber ?? ''} är avslutad. Samtliga brister är åtgärdade.`, u.id, 'UPDATE', 'DECISION');
    await this.skickaBeslut(e, `Tillsynen ${e.errandNumber ?? ''} är avslutad`, 'Räddningstjänsten har avslutat tillsynen. Samtliga brister är åtgärdade. Beslutet är bifogat.',
      beslutspdf && { namn: `Avskrivningsbeslut ${e.errandNumber ?? ''}.pdf`, innehall: beslutspdf }, u.namn);
    return { ok: true };
  }

  /**
   * Samråd före föreläggande (punkt 18, MSBFS 12 §): föreslås när anläggningen omfattas av bilagans
   * punkt 10–11 (byggnadsminne). Skickas som remiss, till exempel till Länsstyrelsen.
   */
  @Post('/admin/tillsyn/:id/samrad')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async samrad(@Param('id') id: string, @Req() req: Request, @Body() body: { instans?: string; recipient?: string; dueAt?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const recipient = this.krav(body?.recipient, 'Mottagare', 200);
    await this.arenden.skickaRemiss(id, { instans: body?.instans || 'LANSSTYRELSE', recipient, dueAt: body?.dueAt || undefined });
    await this.arenden.handelse(id, { typ: 'SAMRAD' as never, text: recipient, av: u.id, avNamn: u.namn } as never, `Samråd före föreläggande med ${recipient} registrerat. Det är simulerat och inget har skickats.`, u.namn);
    return { ok: true };
  }

  @Post('/admin/tillsyn/:id/samrad/:remissId/svar')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async samradSvar(@Param('id') id: string, @Param('remissId') remissId: string, @Req() req: Request, @Body() body: { responseText?: string }) {
    await this.arende(id);
    const u = this.user(req);
    const text = this.krav(body?.responseText, 'Svaret');
    await this.arenden.svaraRemiss(id, remissId, text);
    await this.arenden.handelse(id, { typ: 'SAMRAD_SVAR' as never, text, av: u.id, avNamn: u.namn } as never, `Svar på samråd registrerat: ${text}`, u.namn);
    return { ok: true };
  }
}

export { CHECKLISTA };
