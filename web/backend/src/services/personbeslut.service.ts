import { Errand } from '@/data-contracts/rtj-management/data-contracts';
import { ErrandService } from './errand.service';
import { TemplatingService } from './templating.service';
import { TillstandService } from './tillstand.service';
import { logger } from '@utils/logger';

/**
 * Egna beslut med eget dokument, kopplade till ett tillstånd (MRF:s riktlinje LBE 3.9.3, 3.8.3 och 5.1.3):
 * godkännande av föreståndare och deltagare, avslag för en person och återkallelse av tillstånd. Dokumentet
 * sparas som bilaga och kopplas till beslutet, så att Mina beslut visar rätt dokument.
 */
export const ROLLNAMN: Record<string, string> = { RESPONSIBLE_PERSON: 'föreståndare', PARTICIPANT: 'deltagare', SIGNIFICANT_INFLUENCE: 'person med betydande inflytande' };
const idag = () => new Date().toISOString().slice(0, 10);

export async function egetBeslut(
  errand: Errand,
  b: { decisionType: string; value: string; rubrik: string; beslut: string; motivering: string },
  handlaggare: { id: string; namn: string },
) {
  const errands = new ErrandService();
  const tillstand = new TillstandService();
  const id = errand.id!;
  await tillstand.besluta(id, { decisionType: b.decisionType, value: b.value, description: [b.beslut, b.motivering].filter(Boolean).join('\n\n'), createdBy: handlaggare.namn } as never);
  const beslutId = (await errands.getDecisions(id).catch(() => [])).filter(d => d.decisionType === b.decisionType).slice(-1)[0]?.id;
  try {
    const gar = b.value === 'REJECTED' || b.decisionType === 'ATERKALLELSE';
    const pdf = await new TemplatingService().renderTillstandPdf({
      rubrik: b.rubrik,
      diarienummer: errand.errandNumber ?? id,
      beslut: b.beslut,
      motivering: b.motivering,
      lagrum: b.decisionType === 'ATERKALLELSE'
        ? '20 § lagen (2010:1011) om brandfarliga och explosiva varor'
        : '19 och 19 a §§ lagen (2010:1011) om brandfarliga och explosiva varor, 14 § förordningen (2010:1075) om brandfarliga och explosiva varor',
      overklagan: gar ? 'Beslutet kan överklagas till Länsstyrelsen Västernorrland. Överklagandet skickas till räddningstjänsten och ska ha kommit in inom tre veckor från att ni fick del av beslutet.' : '',
      handlaggare: handlaggare.namn,
      datum: idag(),
    });
    const fil = await tillstand.laddaUppPdf(id, `${b.rubrik} ${errand.errandNumber ?? ''}.pdf`, pdf);
    await tillstand.handelse(id, { typ: 'BESLUTSDOKUMENT', beslutId, bilagor: [fil], text: b.decisionType }, `${b.rubrik}.`, handlaggare.namn);
  } catch (e) {
    logger.warn(`${b.rubrik} kunde inte skapas som PDF för ${id}: ${(e as Error).message}`);
  }
}

/**
 * Beslut om föreståndare och deltagare för explosiv vara: ett samlat godkännande (det enda gällande, ersätter
 * tidigare) och ett eget avslag per person som inte godkänns. PBI godkänns inte genom beslut.
 */
export async function personbeslut(
  errand: Errand,
  godkanda: { namn: string; roll: string }[],
  ejGodkanda: { namn: string; roll: string; motivering: string }[],
  handlaggare: { id: string; namn: string },
  ersatter = false,
) {
  const text = (p: { namn: string; roll: string }) => `${p.namn} (${ROLLNAMN[p.roll] ?? p.roll})`;
  const fd = godkanda.filter(p => p.roll !== 'SIGNIFICANT_INFLUENCE');
  if (fd.length) {
    await egetBeslut(errand, {
      decisionType: 'GODKANNANDE_PERSONER', value: 'APPROVED', rubrik: 'Beslut om godkännande av föreståndare och deltagare',
      beslut: `Följande personer godkänns som föreståndare och deltagare i verksamheten med explosiva varor enligt tillståndet ${errand.errandNumber ?? ''}:\n${fd.map(text).join('\n')}${ersatter ? '\n\nÖvrigt: beslutet ersätter tidigare beslut om godkännande.' : ''}`,
      motivering: 'Personerna har bedömts lämpliga enligt 19 § lagen om brandfarliga och explosiva varor, med stöd av yttrande från Polismyndigheten (14 § FBE).',
    }, handlaggare);
  }
  for (const p of ejGodkanda.filter(x => x.roll !== 'SIGNIFICANT_INFLUENCE')) {
    await egetBeslut(errand, {
      decisionType: 'AVSLAG_PERSON', value: 'REJECTED', rubrik: `Beslut om avslag: ${text(p)}`,
      beslut: `${text(p)} godkänns inte som ${ROLLNAMN[p.roll] ?? p.roll} i verksamheten med explosiva varor.`, motivering: p.motivering,
    }, handlaggare);
  }
}
