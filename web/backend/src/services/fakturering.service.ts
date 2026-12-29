import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { API_BASE_URL, MUNICIPALITY_ID } from '@config';
import { Errand } from '@/data-contracts/rtj-management/data-contracts';
import { AnlaggningService, partLage, postadressOrt } from './anlaggning.service';
import { forbund } from '@/config/forbund';
import { logger } from '@utils/logger';

/**
 * Fakturering (Nytt i tjänsten), byggd efter MEX-drakens fakturering (punkt 24–25, specifikationen).
 * Underlaget har samma form som en fakturapost (billing record) i Billing Preprocessor: mottagare, rader
 * med kontering, referenser och avitext, och status Ny → Godkänd → Fakturerad (eller Avslagen). I prototypen
 * sparas posterna i en fil bredvid anläggningsregistret; i den riktiga lösningen skickas de till Billing
 * Preprocessor, som tar fram underlaget till Raindance.
 */
export type FakturaStatus = 'NEW' | 'APPROVED' | 'INVOICED' | 'REJECTED';

export interface Kontering { costCenter: string; subaccount: string; department: string; activity: string; project?: string; article?: string; counterpart?: string; amount?: number }
export interface Tjanst { id: string; namn: string; beskrivning: string; enhet: 'timme' | 'st'; aPris: number; fastPris: boolean; momskod: string; kontering: Kontering; arendetyper: string[] }

/** Prislistan (taxan) ur förbundets fil. Tjänster utan pris debiteras per timme. */
export function tjanster(): Tjanst[] {
  const { timtaxa, konto, tjanster } = forbund().fakturering;
  return tjanster.map(t => ({
    id: t.id, namn: t.namn, beskrivning: t.beskrivning, enhet: t.pris === undefined ? 'timme' : 'st', aPris: t.pris ?? timtaxa, fastPris: t.pris !== undefined, momskod: '00',
    kontering: { costCenter: konto.ansvar, subaccount: konto.underkonto, department: konto.verksamhet, activity: t.aktivitet ?? konto.aktivitet, ...(t.objekt && { article: t.objekt }) },
    arendetyper: t.arendetyper,
  }));
}

export interface Mottagare { namn: string; organizationName?: string; firstName?: string; lastName?: string; legalId?: string; partyId?: string; roll: string; addressDetails: { street: string; postalCode: string; city: string } }
export interface Fakturarad { tjanstId: string; descriptions: string[]; detailedDescriptions: string[]; quantity: number; costPerUnit: number; totalAmount: number; vatCode: string; accountInformation: Kontering[] }
export interface Fakturapost {
  id: string;
  category: string;
  type: 'EXTERNAL';
  status: FakturaStatus;
  approvedBy?: string;
  approved?: string;
  transferDate: string; // aviseringsdatum
  recipient: Mottagare;
  invoice: { customerId: string; customerReference: string; ourReference: string; description: string; date: string; totalAmount: number; invoiceRows: Fakturarad[] };
  extraParameters: { errandId: string; errandNumber: string; typeSlug: string; anlaggningId?: string; kommun?: string; referenceName: string };
  created: string;
  modified: string;
  createdBy: string;
  rejectionReason?: string;
  raindance?: { batch: string; datum: string };
}
export interface Raindancebatch { id: string; datum: string; av: string; poster: string[]; antal: number; summa: number; innehall: string }

const FIL = path.join(path.dirname(process.env.ANLAGGNING_DATA || path.join(process.cwd(), 'data', 'anlaggningar.json')), 'fakturor.json');
type Lager = { poster: Fakturapost[]; ingenDebitering: Record<string, { motivering: string; av: string; tid: string }>; batcher: Raindancebatch[] };
let lager: Lager | null = null;
function las(): Lager {
  if (lager) return lager;
  try { lager = JSON.parse(fs.readFileSync(FIL, 'utf8')) as Lager; } catch { lager = { poster: [], ingenDebitering: {}, batcher: [] }; }
  lager!.batcher ??= [];
  lager!.ingenDebitering ??= {};
  return lager!;
}
function spara() {
  try { fs.mkdirSync(path.dirname(FIL), { recursive: true }); fs.writeFileSync(FIL, JSON.stringify(lager, null, 2)); } catch (e) { logger.warn(`Fakturorna kunde inte sparas: ${(e as Error).message}`); }
}
const nu = () => new Date().toISOString();
const tva = (n: number) => Math.round(n * 100) / 100;
/** Den som parten faktureras via, enligt förbundets fil. */
const faktureras = (part: string) => (forbund().fakturering.via ?? []).find(v => part.toLowerCase().includes(v.part.toLowerCase()));

export class FaktureringService {
  public poster(errandId?: string) {
    const p = las().poster;
    return errandId ? p.filter(x => x.extraParameters.errandId === errandId) : p;
  }
  public hamta(id: string) {
    return las().poster.find(p => p.id === id);
  }
  public ingenDebitering(errandId: string) {
    return las().ingenDebitering[errandId] ?? null;
  }
  public sattIngenDebitering(errandId: string, motivering: string | null, av: string) {
    if (motivering) las().ingenDebitering[errandId] = { motivering, av, tid: nu() };
    else delete las().ingenDebitering[errandId];
    spara();
  }
  /** Ärendet är klart för avslut: godkänt eller fakturerat underlag, eller motivering till att det inte debiteras (punkt 24). */
  public klarForAvslut(errandId: string) {
    return !!this.ingenDebitering(errandId) || this.poster(errandId).some(p => p.status === 'APPROVED' || p.status === 'INVOICED');
  }

  /**
   * Förslag på fakturamottagare (punkt 24): rollen fakturamottagare på anläggningen, annars
   * nyttjanderättshavare, tillståndshavare eller ärendeägaren. Parter som faktureras via någon annan ersätts.
   */
  public async mottagare(e: Errand, sokande?: { namn: string; idnr?: string; email?: string }): Promise<Mottagare[]> {
    const anl = new AnlaggningService().forArende(e.id!);
    const ordning = ['FAKTURAMOTTAGARE', 'NYTTJANDERATTSHAVARE', 'TILLSTANDSHAVARE', 'FASTIGHETSAGARE'];
    const parter = (anl?.parter ?? []).filter(p => partLage(p) === 'NUVARANDE' && ordning.includes(p.roll)).sort((a, b) => ordning.indexOf(a.roll) - ordning.indexOf(b.roll));
    const ut: Mottagare[] = [];
    const sedda = new Set<string>();
    for (const p of parter) {
      // Samma part med flera roller föreslås en gång, med den roll som går först.
      if (sedda.has(p.idnr.replace(/\D/g, ''))) continue;
      sedda.add(p.idnr.replace(/\D/g, ''));
      let adress = { street: anl?.adress ?? '', postalCode: '', city: postadressOrt(anl) };
      if (p.typ === 'ORG') {
        const r = await fetch(`${API_BASE_URL}/legalentity/2.0/${MUNICIPALITY_ID}/${p.idnr.replace(/\D/g, '')}`).catch(() => null);
        const b = r?.ok ? ((await r.json()) as { address?: string }) : null;
        const m = b?.address?.match(/^(.*),\s*(\d{3}\s?\d{2})\s+(.*)$/);
        if (m) adress = { street: m[1], postalCode: m[2], city: m[3] };
      }
      const via = faktureras(p.namn);
      ut.push(via
        ? { namn: via.namn, organizationName: via.namn, legalId: via.orgnr, roll: `${p.roll} (${via.part}, via ${via.kortnamn})`, addressDetails: { street: via.gatuadress, postalCode: via.postnummer, city: via.ort } }
        : p.typ === 'ORG'
          ? { namn: p.namn, organizationName: p.namn, legalId: p.idnr, roll: p.roll, addressDetails: adress }
          : { namn: p.namn, firstName: p.namn.split(' ')[0], lastName: p.namn.split(' ').slice(1).join(' '), partyId: p.idnr, roll: p.roll, addressDetails: adress });
    }
    if (sokande?.namn && !ut.some(m => m.namn === sokande.namn)) {
      ut.push({ namn: sokande.namn, organizationName: sokande.namn, legalId: sokande.idnr, roll: 'ARENDEAGARE', addressDetails: { street: anl?.adress ?? '', postalCode: '', city: postadressOrt(anl) } });
    }
    return ut;
  }

  /** Bygg en fakturapost av formuläret, som MEX-drakens buildBillingRecord. */
  public bygg(e: Errand, f: { mottagare: Mottagare; rader: { tjanstId: string; antal: number; aPris?: number; beskrivning?: string; utokad?: string[]; kontering?: Partial<Kontering> }[]; varReferens: string; kundensReferens?: string; aviseringsdatum: string; avitext: string }, av: string, befintlig?: Fakturapost): Fakturapost {
    const prislista = tjanster();
    const rader: Fakturarad[] = f.rader.map(r => {
      const t = prislista.find(x => x.id === r.tjanstId)!;
      const aPris = t.fastPris ? t.aPris : Number(r.aPris ?? t.aPris);
      const summa = tva(Number(r.antal) * aPris);
      return {
        tjanstId: t.id, descriptions: [r.beskrivning?.trim() || t.namn], detailedDescriptions: (r.utokad ?? []).map(x => x.trim()).filter(Boolean),
        quantity: tva(Number(r.antal)), costPerUnit: tva(aPris), totalAmount: summa, vatCode: t.momskod,
        accountInformation: [{ ...t.kontering, ...(r.kontering ?? {}), counterpart: r.kontering?.counterpart || '00000000', amount: summa }],
      };
    });
    const anl = new AnlaggningService().forArende(e.id!);
    const tid = nu();
    return {
      id: befintlig?.id ?? crypto.randomUUID(),
      category: forbund().fakturering.kategori, type: 'EXTERNAL', status: 'NEW',
      transferDate: f.aviseringsdatum,
      recipient: f.mottagare,
      invoice: {
        customerId: (f.mottagare.legalId ?? f.mottagare.partyId ?? '').replace(/\D/g, ''),
        customerReference: f.kundensReferens?.trim() ?? '', ourReference: f.varReferens.trim(), description: f.avitext.trim(), date: f.aviseringsdatum,
        totalAmount: tva(rader.reduce((s, r) => s + r.totalAmount, 0)), invoiceRows: rader,
      },
      extraParameters: { errandId: e.id!, errandNumber: e.errandNumber ?? '', typeSlug: e.typeSlug ?? '', anlaggningId: anl?.id, kommun: anl?.kommun, referenceName: f.varReferens.trim() },
      created: befintlig?.created ?? tid, modified: tid, createdBy: befintlig?.createdBy ?? av,
    };
  }

  public spara(p: Fakturapost) {
    const l = las();
    const i = l.poster.findIndex(x => x.id === p.id);
    if (i >= 0) l.poster[i] = p; else l.poster.push(p);
    spara();
    return p;
  }
  public taBort(id: string) {
    const l = las();
    l.poster = l.poster.filter(p => p.id !== id);
    spara();
  }

  /**
   * Underlag till Raindance (punkt 25): godkända poster blir en fil med kund (organisations- eller
   * personnummer), referenskod (ärendenummer), motpart, belopp och kontering, och posterna blir Fakturerade.
   * Formatet är en illustration; det riktiga tas fram av Billing Preprocessor.
   */
  public skapaRaindance(av: string, tom?: string): Raindancebatch | null {
    const l = las();
    const urval = l.poster.filter(p => p.status === 'APPROVED' && (!tom || p.transferDate <= tom));
    if (urval.length === 0) return null;
    const id = `RD-${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${String(l.batcher.length + 1).padStart(3, '0')}`;
    const rader = ['KUNDNR;KUND;REFERENSKOD;VAR_REFERENS;KUNDENS_REFERENS;AVITEXT;FAKTURADATUM;RAD;ANTAL;APRIS;BELOPP;MOMSKOD;ANSVAR;UNDERKONTO;VERKSAMHET;AKTIVITET;PROJEKT;OBJEKT;MOTPART'];
    for (const p of urval) {
      for (const r of p.invoice.invoiceRows) {
        const k = r.accountInformation[0];
        rader.push([p.invoice.customerId, p.recipient.namn, p.extraParameters.errandNumber, p.invoice.ourReference, p.invoice.customerReference, p.invoice.description.replace(/;/g, ','), p.transferDate,
          r.descriptions[0], r.quantity, r.costPerUnit.toFixed(2), r.totalAmount.toFixed(2), r.vatCode, k.costCenter, k.subaccount, k.department, k.activity, k.project ?? '', k.article ?? '', k.counterpart ?? ''].join(';'));
      }
      p.status = 'INVOICED';
      p.raindance = { batch: id, datum: nu() };
      p.modified = nu();
    }
    const batch: Raindancebatch = { id, datum: nu(), av, poster: urval.map(p => p.id), antal: urval.length, summa: tva(urval.reduce((s, p) => s + p.invoice.totalAmount, 0)), innehall: rader.join('\n') };
    l.batcher.push(batch);
    spara();
    return batch;
  }
  public batcher() {
    return las().batcher.map(({ innehall: _i, ...b }) => b).reverse();
  }
  public batch(id: string) {
    return las().batcher.find(b => b.id === id);
  }
  /** Nollställ demodata. */
  public aterstall() {
    lager = { poster: [], ingenDebitering: {}, batcher: [] };
    spara();
  }
}
