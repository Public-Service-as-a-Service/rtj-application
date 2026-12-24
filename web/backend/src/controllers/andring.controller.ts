import { Body, Controller, Param, Post, Req, UseBefore } from 'routing-controllers';
import { Request } from 'express';

import authMiddleware from '@middlewares/auth.middleware';
import adminMiddleware from '@middlewares/admin.middleware';
import editorMiddleware from '@middlewares/editor.middleware';
import { HttpException } from '@exceptions/HttpException';
import { ErrandService } from '@services/errand.service';
import { raknaLage, TillstandService, lasHandelser } from '@services/tillstand.service';
import { personbeslut } from '@services/personbeslut.service';
import { NotisService } from '@services/notis.service';
import { Andring, AnlaggningService } from '@services/anlaggning.service';
import { lasTillsynshandelser, TillsynService } from '@services/tillsyn.service';

/**
 * Ändringsärende och anmälningar (Nytt i tjänsten), specifikationen 5.5 och gapanalysen punkt 5, 7 och 45–47.
 * Anläggningen ändras bara genom ett ändringsärende, så att det alltid finns en anmälare, en bedömning och en logg.
 */
export const ANDRING_TYP = 'ANDRING';
const SUBTYPER: Record<string, string> = {
  ANLAGGNING: 'Ändring av anläggningen',
  FORESTANDARE: 'Anmälan om ny föreståndare (brandfarlig vara)',
  PERSONER: 'Anmälan om ändrade personer (explosiv vara)',
  ANMALAN_18A: 'Anmälan enligt 18 a § LBE',
};
const ROLLER: Record<string, string> = { RESPONSIBLE_PERSON: 'Föreståndare', PARTICIPANT: 'Deltagare', SIGNIFICANT_INFLUENCE: 'Person med betydande inflytande' };
/** Kontrollistan vid godkännande (specifikationen). */
export const KONTROLL = ['Uppgifterna är kontrollerade mot underlaget', 'Anmälaren har rätt att anmäla ändringen', 'Ändringen påverkar inte gällande beslut, eller så hanteras det separat'];
/** En anmäld person. `befintlig`: redan på tillståndet och prövas om (riktlinjen 5.1.3). */
interface Person { roll: string; namn: string; pnr: string; befintlig?: boolean }
/** Personnummer med 10 eller 12 siffror, med eller utan bindestreck. */
const giltigtPnr = (s?: string) => /^(\d{2})?\d{6}[-+]?\d{4}$/.test((s ?? '').trim());
function kontrollera(personer: Person[] | undefined, kravs: boolean): Person[] {
  const lista = (personer ?? []).filter(p => p && (p.namn?.trim() || p.pnr?.trim()));
  if (kravs && lista.length === 0) throw new HttpException(400, 'Ange minst en person');
  for (const p of lista) {
    if (!p.namn?.trim()) throw new HttpException(400, 'Namn saknas för en person');
    if (!giltigtPnr(p.pnr)) throw new HttpException(400, `Ange ett giltigt personnummer för ${p.namn.trim()}`);
    if (!ROLLER[p.roll]) throw new HttpException(400, `Okänd roll för ${p.namn.trim()}`);
  }
  return lista.map(p => ({ roll: p.roll, namn: p.namn.trim(), pnr: p.pnr.trim() }));
}
type Start = { typ: string; subtyp: string; anlaggningId: string; anmalare: string; inkomVia: string; text?: string; personer?: Person[]; tillstandErrandId?: string };

@Controller()
export class AndringController {
  private readonly errands = new ErrandService();
  private readonly arenden = new TillstandService();
  private readonly tillsyn = new TillsynService();
  private readonly register = new AnlaggningService();
  private readonly notiser = new NotisService();

  private user(req: Request) {
    const u = req.session.user!;
    return { id: u.username ?? '', namn: (u.name ?? u.username ?? 'Handläggare').replace(/\s*\((admin|editor|viewer)\)\s*$/, '') };
  }
  private async las(id: string) {
    const e = await this.errands.getErrand(id);
    if (e.typeSlug !== ANDRING_TYP) throw new HttpException(400, 'Ärendet är inte ett ändringsärende');
    const h = lasTillsynshandelser(await this.errands.getNotes(id)) as unknown as (Record<string, unknown> & { typ: string; tid: string })[];
    const start = [...h].reverse().find(x => x.typ === 'ANDRING_START') as unknown as Start | undefined;
    if (!start) throw new HttpException(409, 'Ändringsärendet saknar uppgifter');
    return { e, h, start };
  }
  /**
   * Personerna på ett tillstånd för explosiv vara: de godkända i tillståndet och i senare anmälningar. Vid en ny
   * anmälan begärs yttrande om alla, även de som godkänts tidigare (MRF:s riktlinje LBE 5.1.3).
   */
  private async befintligaPersoner(tillstandId: string): Promise<Person[]> {
    const [e, notes, sh] = await Promise.all([this.errands.getErrand(tillstandId), this.errands.getNotes(tillstandId), this.errands.getStakeholders(tillstandId).catch(() => [])]);
    const lage = raknaLage(e, notes, [], []);
    const ut = new Map<string, Person>();
    for (const s of sh) {
      if (!['RESPONSIBLE_PERSON', 'PARTICIPANT', 'SIGNIFICANT_INFLUENCE'].includes(s.role ?? '') || !lage.provningar[s.id ?? '']?.godkand) continue;
      ut.set((s.externalId ?? '').replace(/\D/g, ''), { roll: s.role!, namn: [s.firstName, s.lastName].filter(Boolean).join(' '), pnr: s.externalId ?? '', befintlig: true });
    }
    // Senare anmälningar: den senaste samlade listan ersätter tillståndets.
    const senaste = lasHandelser(notes).filter(h => h.typ === ('PERSONER_ANDRADE' as never)).slice(-1)[0] as unknown as { personer?: Person[] } | undefined;
    if (senaste?.personer?.length) {
      ut.clear();
      for (const p of senaste.personer) ut.set(p.pnr.replace(/\D/g, ''), { ...p, befintlig: true });
    }
    return [...ut.values()];
  }
  /** Det beviljade tillståndet för explosiv vara på anläggningen (senaste), om anmälan inte anger det. */
  private async tillstandPa(anlId: string): Promise<string | undefined> {
    const a = this.register.hamta(anlId);
    for (const eid of [...(a?.arendeIds ?? [])].reverse()) {
      const e = await this.errands.getErrand(eid).catch(() => null);
      if (e?.typeSlug === 'EXPLOSIV_VARA' && e.status === 'DECIDED') return eid;
    }
    return undefined;
  }
  private async medBefintliga(personer: Person[], tillstandId?: string): Promise<Person[]> {
    if (!tillstandId) return personer;
    const nya = new Set(personer.map(p => p.pnr.replace(/\D/g, '')));
    return [...personer, ...(await this.befintligaPersoner(tillstandId).catch(() => [])).filter(p => !nya.has(p.pnr.replace(/\D/g, '')))];
  }

  private async skapa(start: Omit<Start, 'typ'>, assigned: string | undefined, reporter: string | undefined, av: string) {
    const a = this.register.hamta(start.anlaggningId);
    if (!a) throw new HttpException(404, 'Anläggningen finns inte');
    const id = await this.tillsyn.skapaArende({ typeSlug: ANDRING_TYP, title: `${SUBTYPER[start.subtyp]} – ${a.namn}`, description: start.text, assignedUserId: assigned, reporterUserId: reporter });
    await this.arenden.handelse(id, { typ: 'ANDRING_START' as never, ...start } as never, `${SUBTYPER[start.subtyp]} anmäld av ${start.anmalare} (${start.inkomVia}).`, av);
    const nr = await this.errands.getErrand(id).then(x => x.errandNumber).catch(() => '');
    this.register.koppla(a.id, id, av, `${SUBTYPER[start.subtyp]} anmäld (${nr})`);
    return id;
  }

  /** Anmäl ändring från anläggningen (handläggaren registrerar en anmälan som kommit in). */
  @Post('/admin/anlaggningar/:anlId/andring')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async anmal(@Param('anlId') anlId: string, @Req() req: Request, @Body() b: { subtyp?: string; anmalare?: string; inkomVia?: string; text?: string; personer?: Person[] }) {
    const u = this.user(req);
    const subtyp = b?.subtyp && SUBTYPER[b.subtyp] ? b.subtyp : 'ANLAGGNING';
    if (!b?.anmalare?.trim()) throw new HttpException(400, 'Anmälare saknas');
    if (!b?.text?.trim()) throw new HttpException(400, 'Beskriv ändringen');
    let personer = kontrollera(b.personer, subtyp === 'FORESTANDARE' || subtyp === 'PERSONER');
    const tillstandErrandId = subtyp === 'PERSONER' ? await this.tillstandPa(anlId) : undefined;
    if (subtyp === 'PERSONER') personer = await this.medBefintliga(personer, tillstandErrandId);
    const id = await this.skapa({ subtyp, anlaggningId: anlId, anmalare: b.anmalare.trim(), inkomVia: b.inkomVia || 'Telefon', text: b.text.trim(), personer, tillstandErrandId }, u.id, undefined, u.namn);
    return { id };
  }

  /** Verksamheten anmäler ny föreståndare eller ändrade personer från Mina tillstånd (punkt 45–46). */
  @Post('/citizen/anmalan')
  @UseBefore(authMiddleware)
  async anmalanFranMinaSidor(@Req() req: Request, @Body() b: { tillstandErrandId?: string; personer?: Person[]; text?: string }) {
    const user = req.session.user!;
    if (user.type !== 'citizen' || !user.personNumber) throw new HttpException(403, 'FORBIDDEN');
    const jag = `medborgare-${user.personNumber}`;
    const t = await this.errands.getErrand(b?.tillstandErrandId ?? '').catch(() => null);
    if (!t || t.reporterUserId !== jag) throw new HttpException(403, 'FORBIDDEN');
    const a = this.register.forArende(t.id!);
    if (!a) throw new HttpException(409, 'Tillståndet saknar anläggning');
    const subtyp = t.typeSlug === 'EXPLOSIV_VARA' ? 'PERSONER' : 'FORESTANDARE';
    const personer = subtyp === 'PERSONER' ? await this.medBefintliga(kontrollera(b.personer, true), t.id) : kontrollera(b.personer, true);
    const id = await this.skapa({ subtyp, anlaggningId: a.id, anmalare: user.name ?? 'Sökande', inkomVia: 'Mina sidor', text: b.text?.trim() || 'Anmälan om ändrade personer.', personer, tillstandErrandId: t.id }, undefined, jag, 'Sökande');
    await this.notiser.skapaTill(id, this.notiser.handlaggare(), `Ny anmälan: ${SUBTYPER[subtyp].toLowerCase()} för ${a.namn}`, jag, 'CREATE');
    return { id };
  }

  /** Utkast till ändring. Skäl krävs vid tillsynsfrist över sex år eller Ingen tillsyn (punkt 7). */
  @Post('/admin/andring/:id/utkast')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async utkast(@Param('id') id: string, @Req() req: Request, @Body() b: { andring?: Andring }) {
    const { e } = await this.las(id);
    if (e.status === 'CLOSED') throw new HttpException(409, 'Ändringen är redan beslutad');
    const andring = b?.andring ?? {};
    const f = andring.avvikandeFrist;
    if (f && (f.ar == null || f.ar > 6) && !f.skal?.trim()) throw new HttpException(400, 'Skäl krävs när tillsynsfristen är längre än sex år eller Ingen tillsyn');
    const u = this.user(req);
    await this.arenden.handelse(id, { typ: 'UTKAST' as never, andring } as never, `Utkast till ändring sparat av ${u.namn}.`, u.namn);
    await this.arenden.status(id, 'ONGOING').catch(() => undefined);
    return { ok: true };
  }

  /** Lämplighetsprövning eller bedömning av en anmäld person (punkt 45–46). */
  @Post('/admin/andring/:id/provning')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async provning(@Param('id') id: string, @Req() req: Request, @Body() b: { index?: number; godkand?: boolean; motivering?: string }) {
    const { start } = await this.las(id);
    const p = start.personer?.[b?.index ?? -1];
    if (!p) throw new HttpException(404, 'Personen finns inte i anmälan');
    if (typeof b.godkand !== 'boolean') throw new HttpException(400, 'Ange om personen godkänns');
    if (!b.godkand && !b.motivering?.trim()) throw new HttpException(400, 'Motivering krävs när personen inte godkänns');
    const u = this.user(req);
    await this.arenden.handelse(id, { typ: 'PROVNING', personId: String(b.index), personNamn: p.namn, roll: p.roll, godkand: b.godkand, text: b.motivering?.trim() ?? '', av: u.id, avNamn: u.namn },
      start.subtyp === 'PERSONER'
        ? `Lämplighetsprövning${p.befintlig ? ' (redan på tillståndet)' : ''}: ${p.namn} (${ROLLER[p.roll]}) ${b.godkand ? 'godkänd' : 'inte godkänd'}.`
        // Föreståndare för brandfarlig vara godkänns inte genom beslut; kompetens och befogenheter bedöms (riktlinjen 5.1.2).
        : `Bedömning av kompetens och befogenheter: ${p.namn} (${ROLLER[p.roll]}) ${b.godkand ? 'bedömd lämplig' : 'inte bedömd lämplig'}.`, u.namn);
    return { ok: true };
  }

  /** Beslut: ändringen godkänns (med kontrollista) och genomförs, eller avslås med motivering. */
  @Post('/admin/andring/:id/beslut')
  @UseBefore(authMiddleware, adminMiddleware, editorMiddleware)
  async beslut(@Param('id') id: string, @Req() req: Request, @Body() b: { godkand?: boolean; motivering?: string; kontroll?: string[] }) {
    const { e, h, start } = await this.las(id);
    if (e.status === 'CLOSED') throw new HttpException(409, 'Ändringen är redan beslutad');
    const u = this.user(req);
    const motivering = (b?.motivering ?? '').trim();
    if (!motivering) throw new HttpException(400, 'Motivering saknas');
    const a = this.register.hamta(start.anlaggningId);
    if (!a) throw new HttpException(404, 'Anläggningen finns inte');
    if (b?.godkand) {
      if (KONTROLL.some(k => !(b.kontroll ?? []).includes(k))) throw new HttpException(400, 'Bocka av kontrollistan innan ändringen godkänns');
      const idag = new Date().toISOString().slice(0, 10);
      if (start.subtyp === 'ANLAGGNING') {
        const utkast = [...h].reverse().find(x => x.typ === 'UTKAST') as { andring?: Andring } | undefined;
        if (!utkast?.andring) throw new HttpException(409, 'Spara ett utkast innan ändringen godkänns');
        this.register.genomforAndring(a.id, utkast.andring, { av: u.namn, arende: e.errandNumber ?? id, anmalare: start.anmalare });
      } else if (start.subtyp === 'FORESTANDARE' || start.subtyp === 'PERSONER') {
        const provade = (start.personer ?? []).map((p, i) => ({ p, pr: [...h].reverse().find(x => x.typ === 'PROVNING' && x.personId === String(i)) as { godkand?: boolean } | undefined }));
        if (provade.some(x => !x.pr)) throw new HttpException(409, 'Pröva alla anmälda personer först');
        const godkanda = provade.filter(x => x.pr?.godkand).map(x => x.p);
        const ejGodkanda = provade.filter(x => !x.pr?.godkand).map(x => ({ ...x.p, motivering: (x.pr as { text?: string } | undefined)?.text ?? '' }));
        for (const p of godkanda.filter(x => x.roll === 'RESPONSIBLE_PERSON')) {
          this.register.genomforAndring(a.id, { parterNya: [{ roll: 'FORESTANDARE', namn: p.namn, idnr: p.pnr, typ: 'PERSON', fran: idag }] }, { av: u.namn, arende: e.errandNumber ?? id, anmalare: start.anmalare });
        }
        // Tillståndet: den samlade listan över godkända personer ersätter den tidigare (riktlinjen 5.1.3).
        if (start.tillstandErrandId) {
          await this.arenden.handelse(start.tillstandErrandId, { typ: 'PERSONER_ANDRADE' as never, personer: godkanda, text: godkanda.map(p => `${p.namn} (${ROLLER[p.roll]})`).join(', ') } as never,
            `Godkända personer efter anmälan ${e.errandNumber ?? ''}: ${godkanda.map(p => `${p.namn} (${ROLLER[p.roll]})`).join(', ') || 'inga'}.`, u.namn).catch(() => undefined);
          if (start.subtyp === 'PERSONER') {
            const t = await this.errands.getErrand(start.tillstandErrandId);
            // Ett samlat beslut om godkännande (ersätter tidigare) och ett avslag per person som inte godkänns.
            await personbeslut(t, godkanda, ejGodkanda, u, true);
            // Godkänns ingen föreståndare kan tillståndet behöva återkallas (20 § LBE).
            if (!godkanda.some(p => p.roll === 'RESPONSIBLE_PERSON')) {
              await this.arenden.handelse(id, { typ: 'ATERKALLELSE_FORSLAG' as never, text: 'Ingen godkänd föreståndare finns kvar på tillståndet' } as never,
                `Ingen godkänd föreståndare finns kvar på tillståndet ${t.errandNumber ?? ''}. Pröva om tillståndet ska återkallas (20 § LBE).`, u.namn);
              await this.notiser.skapaTill(id, [u.id], `Tillståndet ${t.errandNumber ?? ''} saknar godkänd föreståndare. Pröva återkallelse.`, u.id);
            }
          }
        }
      } else if (start.subtyp === 'ANMALAN_18A') {
        this.register.logga(a.id, u.namn, `Anmälan enligt 18 a § registrerad: ${start.text ?? ''}`, id);
        if (!a.lagar.includes('LBE')) this.register.genomforAndring(a.id, { lagar: [...a.lagar, 'LBE'] }, { av: u.namn, arende: e.errandNumber ?? id, anmalare: start.anmalare });
      }
    } else {
      this.register.logga(a.id, u.namn, `Ändring avslogs (${e.errandNumber ?? ''}): ${motivering}`, id);
    }
    await this.arenden.besluta(id, { decisionType: b?.godkand ? 'ANDRING_GODKAND' : 'ANDRING_AVSLAGEN', value: b?.godkand ? 'APPROVED' : 'REJECTED', description: motivering, createdBy: u.namn });
    await this.arenden.handelse(id, { typ: 'ANDRING_BESLUT' as never, godkand: !!b?.godkand, text: motivering, av: u.id, avNamn: u.namn } as never,
      `Ändringen ${b?.godkand ? 'godkänd och genomförd' : 'avslagen'} av ${u.namn}. ${motivering}`, u.namn);
    await this.arenden.status(id, 'CLOSED').catch(() => undefined);
    if (e.reporterUserId) await this.notiser.skapa(id, e.reporterUserId, `Er anmälan ${e.errandNumber ?? ''} är ${b?.godkand ? 'godkänd' : 'avslagen'}.`, u.id, 'UPDATE', 'DECISION');
    return { ok: true };
  }
}
