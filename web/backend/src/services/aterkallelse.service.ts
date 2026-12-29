import { Errand } from '@/data-contracts/rtj-management/data-contracts';
import { ErrandService } from './errand.service';
import { Handling, TillstandService } from './tillstand.service';
import { DokumentService } from './dokument.service';
import { NotisService } from './notis.service';
import { lansstyrelseForArende } from './lansstyrelse.service';
import { logger } from '@utils/logger';

/**
 * Återkallelse av medgivande till egen sotning som ett eget beslut, med eget beslutsdokument. Beslutet går
 * den sökande emot och kan därför överklagas. Används av både återkallelsen i handläggarvyn och bevakningen (R6).
 */
export const BESLUT_SOM_GAR_EMOT = [
  'REJECTED', 'AVSLAG', 'AVSLAG_MED_FORBUD', 'BIFALL_MED_VILLKOR', 'FORELAGGANDE', 'FORBUD', 'ATERKALLELSE', 'ANDRING_AVSLAGEN', 'AVSLAG_PERSON',
];
/** Förvaltningslagen 42 §: ett beslut får överklagas av den som det angår, om det har gått hen emot. */
export const garEmot = (d: { decisionType?: string; value?: string }) =>
  BESLUT_SOM_GAR_EMOT.includes(d.decisionType ?? '') || (d.value === 'REJECTED' && !String(d.decisionType ?? '').startsWith('OVERKLAGAN'));

/**
 * Hänvisningen i beslutsdokumentet (33 § förvaltningslagen), tom när beslutet inte går mottagaren emot.
 */
export const overklagandehanvisning = (d: { decisionType?: string; value?: string }, lansstyrelse: string) =>
  garEmot(d)
    ? `Beslutet kan överklagas till ${lansstyrelse}. Överklagandet skickas till räddningstjänsten och ska ha kommit in inom tre veckor från att ni fick del av beslutet.`
    : '';

export async function aterkallaEgenSotning(e: Errand, motivering: string, handlaggare: { id: string; namn: string }) {
  const errands = new ErrandService();
  const arenden = new TillstandService();
  const notiser = new NotisService();
  const id = e.id!;
  await errands.revokeEgensotning(id, motivering);
  await arenden.besluta(id, { decisionType: 'ATERKALLELSE', value: 'REVOKED', description: motivering, createdBy: handlaggare.namn });
  let bilaga: Handling | undefined;
  try {
    const pdf = await new DokumentService().renderTillstandPdf({
      rubrik: 'Beslut om återkallelse av medgivande till egen sotning',
      diarienummer: e.errandNumber ?? id,
      beslut: 'Medgivandet till egen sotning återkallas.',
      motivering,
      lagrum: 'Lag (2003:778) om skydd mot olyckor, 3 kap. 4 §',
      overklagan: `Beslutet kan överklagas till ${await lansstyrelseForArende(e)}. Överklagandet ska ha kommit in till räddningstjänsten inom tre veckor från att du fick del av beslutet.`,
      handlaggare: handlaggare.namn,
      datum: new Date().toISOString().slice(0, 10),
    });
    bilaga = await arenden.laddaUppPdf(id, `Beslut om återkallelse ${e.errandNumber ?? ''}.pdf`, pdf);
  } catch (err) {
    logger.warn(`Beslutet om återkallelse kunde inte skapas som PDF: ${(err as Error).message}`);
  }
  await arenden.handelse(id, { typ: 'ATERKALLELSE_BESLUT' as never, godkand: true, text: motivering, avNamn: handlaggare.namn, bilagor: bilaga ? [bilaga] : [] } as never,
    `Beslut: medgivandet återkallat av ${handlaggare.namn}. ${motivering}`, handlaggare.namn);
  await notiser.skapa(id, e.reporterUserId, `Ditt medgivande till egen sotning är återkallat. Beslutet finns på Mina beslut.`, handlaggare.id, 'UPDATE', 'DECISION');
  await notiser.epost(e.applicantEmail, `Medgivande till egen sotning återkallat (${e.errandNumber ?? ''})`, `Räddningstjänsten har återkallat ditt medgivande till egen sotning. Skäl: ${motivering}. Beslutet finns på Mina sidor.`);
}
