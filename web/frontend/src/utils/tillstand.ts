/**
 * Svenska etiketter för tillstånd enligt LBE (brandfarlig och explosiv vara).
 * Värdena är de som ärendetjänsten (rtj-management) tar emot.
 */
export type TillstandSlag = "explosiv-vara" | "brandfarlig-vara";

export const SLAG: Record<TillstandSlag, { typeSlug: string; rubrik: string; kort: string }> = {
  "explosiv-vara": { typeSlug: "EXPLOSIV_VARA", rubrik: "Tillstånd för hantering av explosiv vara", kort: "Explosiv vara" },
  "brandfarlig-vara": { typeSlug: "BRANDFARLIG_VARA", rubrik: "Tillstånd för hantering av brandfarlig vara", kort: "Brandfarlig vara" },
};
export const slagForTyp = (typeSlug?: string): TillstandSlag | undefined =>
  (Object.keys(SLAG) as TillstandSlag[]).find((s) => SLAG[s].typeSlug === typeSlug);

export const TYP_AV_HANTERING: Record<string, string> = {
  STORAGE: "Förvaring",
  USE: "Användning",
  TRADE: "Handel",
  TRANSFER: "Överföring",
};
export const VERKSAMHETSTYP: Record<string, string> = {
  FUEL_STATION: "Drivmedelsstation",
  RESTAURANT: "Restaurang",
  RETAIL: "Butik",
  OTHER: "Annan verksamhet",
};
export const ANLAGGNING: Record<string, string> = { EXISTING: "Befintlig anläggning", NEW: "Ny anläggning" };
export const RISKKLASS: Record<string, string> = {
  "1.1": "1.1 – massexplosion",
  "1.2": "1.2 – splitter",
  "1.3": "1.3 – brand och tryckverkan",
  "1.4": "1.4 – liten risk",
  "1.5": "1.5 – mycket okänsliga",
  "1.6": "1.6 – extremt okänsliga",
};
export const KATEGORI: Record<string, string> = {
  GAS: "Brandfarlig gas",
  LIQUID: "Brandfarlig vätska",
  AEROSOL: "Aerosol",
  REACTIVE: "Brandreaktiv vara",
};
export const ENHET: Record<string, string> = { KG: "kg", L: "liter", STK: "st", M3: "m³" };
export const FORVARING: Record<string, string> = {
  MAGAZINE: "Förråd",
  CISTERN: "Cistern",
  IBC: "IBC-behållare",
  LOOSE_CONTAINER: "Lös behållare",
  BARREL: "Fat",
  PIPELINE: "Rörledning",
};
export const PLACERING: Record<string, string> = { INDOOR: "Inomhus", OUTDOOR: "Utomhus", UNDERGROUND: "Under mark" };
export const ROLL: Record<string, string> = {
  APPLICANT: "Sökande (företag)",
  CONTACT_PERSON: "Kontaktperson",
  INVOICEE: "Faktureringspart",
  RESPONSIBLE_PERSON: "Föreståndare",
  PARTICIPANT: "Deltagare",
  SIGNIFICANT_INFLUENCE: "Person med betydande inflytande",
  INSPECTION_OFFICER: "Tillsynsförrättare",
};
export const REMISSINSTANS: Record<string, string> = {
  POLIS: "Polismyndigheten",
  MILJOKONTOR: "Miljökontoret",
  LANSSTYRELSE: "Länsstyrelsen",
  MCF: "Myndigheten för civilt försvar",
  KOMMUN: "Kommunen (bygglov)",
  OVRIGT: "Övrig",
};
export const HANDLINGSTYP: Record<string, string> = {
  TJANSTEANTECKNING: "Tjänsteanteckning",
  MEJL: "Sparat mejl",
  RITNING: "Ritning eller situationsplan",
  PROTOKOLL: "Protokoll",
  FOTO: "Foto",
  YTTRANDE: "Yttrande",
  OVRIGT: "Övrigt",
};
export const SAMMANHANG: Record<string, string> = {
  REMISS: "Skickad med remiss",
  REMISSVAR: "Remissvar",
  PLATSBESOK: "Platsbesök",
  KOMPLETTERING: "Komplettering",
  EGEN: "Tillagd av handläggare",
  MOTTAGNINGSBEVIS: "Mottagningsbevis",
  AVSYNING: "Avsyning",
  BESLUTSBILAGA: "Bilaga till beslutet",
};
export const SUBTYP: Record<string, string> = {
  NY_ANLAGGNING: "Ny anläggning",
  FORNYAT: "Förnyat tillstånd",
  ANDRING: "Ändring av befintligt tillstånd",
  OVERFORING: "Tillstånd till överföring",
};
/** Föreskriftens sju typer av explosiva varor (punkt 37, 4 § MCFFS 2026:5). */
export const TYP_EXPLOSIV: Record<string, string> = {
  SPRANGAMNE: "Sprängämne",
  SPRANGKAPSLAR: "Sprängkapslar",
  STUBIN: "Detonerande stubin",
  PYROTEKNIK: "Pyrotekniska artiklar",
  ROKSVAGT_KRUT: "Röksvagt krut",
  SVARTKRUT: "Svartkrut",
  AMMUNITION: "Ammunition",
  ORGANISK_PEROXID: "Organisk peroxid (explosiv)",
};
/** Kategorier för pyrotekniska artiklar (punkt 39). */
export const PYROKATEGORI: Record<string, string> = {
  F1: "F1 – fyrverkerier, mycket låg risk", F2: "F2 – fyrverkerier, låg risk", F3: "F3 – fyrverkerier, medelhög risk", F4: "F4 – fyrverkerier, hög risk",
  T1: "T1 – sceneffekter, låg risk", T2: "T2 – sceneffekter, hög risk", P1: "P1 – övriga, låg risk", P2: "P2 – övriga, hög risk",
};
/** Samhanteringsgrupper enligt bilaga 7 (punkt 38). */
export const SAMHANTERINGSGRUPP = ["A", "B", "C", "D", "E", "F", "G", "H", "J", "K", "L", "N", "S"];
export const FORVARING_EXPLOSIV: Record<string, string> = { FAST: "Fast plats", FLYTTBART: "Flyttbart förråd" };
export const UTFALL: Record<string, string> = {
  BIFALL: "Bifall",
  BIFALL_MED_VILLKOR: "Bifall med villkor",
  AVSLAG: "Avslag",
  AVSLAG_MED_FORBUD: "Avslag med förbud",
  AVSKRIVS: "Avskrivs",
};
/** Mängder per kategori för brandfarliga varor (punkt 35): fem kategorier, flampunktsgräns 30 °C. */
export function mangderPerKategori(varor: { productName?: string; category?: string; flashPoint?: number; quantity?: number; quantityUnit?: string }[]) {
  const K = ["Brandfarlig gas", "Brandfarlig vätska med flampunkt 30 °C eller lägre", "Brandfarlig vätska med flampunkt över 30 °C", "Extremt brandfarliga eller brandfarliga aerosoler", "Brandreaktiva varor"];
  const summa: Record<string, Record<string, number>> = {};
  for (const v of varor) {
    const k = v.category === "GAS" ? K[0] : v.category === "LIQUID" ? (v.flashPoint != null && v.flashPoint > 30 ? K[2] : K[1]) : v.category === "AEROSOL" ? K[3] : K[4];
    const e = ENHET[v.quantityUnit ?? ""] ?? v.quantityUnit ?? "";
    summa[k] = summa[k] ?? {};
    summa[k][e] = (summa[k][e] ?? 0) + (v.quantity ?? 0);
  }
  return K.filter((k) => summa[k]).map((k) => ({ kategori: k, mangd: Object.entries(summa[k]).map(([e, m]) => `${m.toLocaleString("sv-SE")} ${e}`).join(" och ") }));
}
export const etikett = (karta: Record<string, string>, v?: string | null) => (v ? karta[v] ?? v : "—");
