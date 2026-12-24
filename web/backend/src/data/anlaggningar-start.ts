import type { Anlaggning, Verksamhetstyp } from '@services/anlaggning.service';

/**
 * Påhittade anläggningar för demon. De tio första kommer från exempelexporten i underlaget
 * ("Anläggningsregister – exempel på export.xlsx"). De fyra sista hör ihop med testpersonerna:
 * Karins och Annas företag (tillstånd) och bostäder (egen sotning och brandskyddskontroll).
 * Personnummer och organisationsnummer är påhittade.
 */
export const TYPER_START: Verksamhetstyp[] = [
  { namn: 'Hotell', intervall: 2 },
  { namn: 'Restaurang', intervall: 3 },
  { namn: 'Samlingslokal', intervall: 3 },
  { namn: 'Förskola', intervall: 3 },
  { namn: 'Förråd explosiv vara', intervall: 3 },
  { namn: 'Butik – fyrverkerier', intervall: 3 },
  { namn: 'Drivmedelsstation', intervall: 4 },
  { namn: 'Verkstad – acetylen och gasol', intervall: 4 },
  { namn: 'Flerbostadshus', intervall: 8 },
  { namn: 'Sprängarbetsplats', intervall: null },
  { namn: 'Småhus', intervall: null },
];

const p = (id: string, roll: string, namn: string, idnr: string, typ: 'PERSON' | 'ORG', fran: string, till: string | null = null) =>
  ({ id, roll, namn, idnr, typ, fran, till }) as Anlaggning['parter'][number];
const skapad = (tid: string) => [{ tid, av: 'Migrering från Daedalos', handelse: 'Anläggningen överförd från Daedalos' }];

export const ANLAGGNINGAR_START: Anlaggning[] = [
  {
    id: 'ANL-0001', namn: 'Bergschakt Birsta', tidigareNamn: [], typ: 'Sprängarbetsplats', lagar: ['LBE'], kommun: 'Sundsvall',
    adress: 'Birsta industriområde, Sundsvall', fastigheter: [{ beteckning: 'SUNDSVALL BIRSTA 11:7', byggnader: [] }],
    koordinater: { n: '6930412', e: '618905' }, senasteTillsyn: null,
    avvikandeFrist: { ar: null, skal: 'Tillfällig sprängarbetsplats under byggtiden 2026–2027. Kontroll sker vid tillståndsprövning och händelsebaserad tillsyn.' },
    status: 'AKTIV', grund: { bilaga: [] },
    parter: [p('p01', 'NYTTJANDERATTSHAVARE', 'Mellanbygg Infra AB', '556712-9054', 'ORG', '2026-03-01'), p('p02', 'TILLSTANDSHAVARE', 'Mellanbygg Infra AB', '556712-9054', 'ORG', '2026-03-15')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2026-03-01T08:00:00Z'),
  },
  {
    id: 'ANL-0002', namn: 'Brf Granen 4', tidigareNamn: [], typ: 'Flerbostadshus', lagar: ['LSO'], kommun: 'Sundsvall', adress: 'Granvägen 4, Sundsvall',
    fastigheter: [{ beteckning: 'SUNDSVALL GRANEN 4', byggnader: ['Hus A', 'Hus B'] }], byggar: 1962, senasteTillsyn: null,
    avvikandeFrist: { ar: 8, skal: 'Bostadshus utan särskild risk utöver trapphuset. Brandskyddet följs upp genom brandskyddskontroll av eldstäderna.' },
    status: 'AKTIV', grund: { bilaga: [], lokal: 'Flerbostadshus från 1962 med ett trapphus som enda utrymningsväg.' },
    parter: [p('p03', 'NYTTJANDERATTSHAVARE', 'Brf Granen 4', '769612-3301', 'ORG', '2015-01-01'), p('p04', 'FASTIGHETSAGARE', 'Brf Granen 4', '769612-3301', 'ORG', '2015-01-01')],
    sotningsobjekt: [{ id: 's01', beskrivning: 'Öppen spis i samlingslokal', fastighet: 'SUNDSVALL GRANEN 4', byggnad: 'Hus A' }],
    arendeIds: [], andraSystem: [], logg: skapad('2015-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0003', namn: 'Nordbergs förråd Vivsta', tidigareNamn: [], typ: 'Förråd explosiv vara', lagar: ['LBE'], kommun: 'Timrå', adress: 'Industrigatan 7, Timrå',
    fastigheter: [{ beteckning: 'TIMRÅ VIVSTA 3:45', byggnader: ['Förråd'] }], senasteTillsyn: null, status: 'AKTIV',
    grund: { bilaga: [], farlig: 'Länsstyrelsens beslut 2019-11-04, dnr 452-3318-2019' },
    parter: [
      p('p05', 'NYTTJANDERATTSHAVARE', 'Nordbergs Bergteknik AB', '559274-8810', 'ORG', '2019-06-01'),
      p('p06', 'TILLSTANDSHAVARE', 'Nordbergs Bergteknik AB', '559274-8810', 'ORG', '2019-06-01'),
      p('p07', 'FORESTANDARE', 'Lars Nordberg', '19700412-0000', 'PERSON', '2019-06-01'),
    ],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2019-06-01T08:00:00Z'),
  },
  {
    id: 'ANL-0004', namn: 'Kustbryggan', tidigareNamn: [{ namn: 'Hamnkrogen', till: '2021-04-30' }], typ: 'Restaurang', lagar: ['LSO'], kommun: 'Sundsvall',
    adress: 'Strandvägen 8, Sundsvall', fastigheter: [{ beteckning: 'SUNDSVALL STENSTADEN 1:20', byggnader: [] }], senasteTillsyn: '2017-09-12', status: 'AKTIV',
    grund: { bilaga: [8] },
    parter: [
      p('p08', 'NYTTJANDERATTSHAVARE', 'Kustbryggan Restaurang & Bar AB', '559287-1043', 'ORG', '2021-05-01'),
      p('p09', 'NYTTJANDERATTSHAVARE', 'Hamnkrogen i Sundsvall AB', '556540-2210', 'ORG', '2012-02-01', '2021-04-30'),
      p('p10', 'FASTIGHETSAGARE', 'Sundsvalls Hamnfastigheter AB', '556100-7788', 'ORG', '2005-01-01'),
    ],
    sotningsobjekt: [{ id: 's02', beskrivning: 'Pizzaugn, vedeldad', fastighet: 'SUNDSVALL STENSTADEN 1:20' }],
    arendeIds: [],
    andraSystem: [{ system: 'Alkohol och tobak', arende: 'AOT-2025-000412', text: 'Serveringstillstånd till kl. 01, högst 180 gäster' }],
    logg: [...skapad('2012-02-01T08:00:00Z'), { tid: '2021-05-03T09:12:00Z', av: 'Migrering från Daedalos', handelse: 'Namn och nyttjanderättshavare ändrade', falt: 'Namn', fore: 'Hamnkrogen', efter: 'Kustbryggan' }],
  },
  {
    id: 'ANL-0005', namn: 'Bergsåker Energi drivmedelsstation', tidigareNamn: [], typ: 'Drivmedelsstation', lagar: ['LBE'], kommun: 'Sundsvall',
    adress: 'Bergsåkersvägen 112, Sundsvall', fastigheter: [{ beteckning: 'SUNDSVALL BERGSÅKER 4:21', byggnader: [] }], senasteTillsyn: '2021-08-30', status: 'AKTIV',
    grund: { bilaga: [], lokal: 'Drivmedelsstation intill bostäder och förskola.' },
    parter: [p('p11', 'NYTTJANDERATTSHAVARE', 'Bergsåker Energi AB', '559318-4471', 'ORG', '2018-01-01'), p('p12', 'TILLSTANDSHAVARE', 'Bergsåker Energi AB', '559318-4471', 'ORG', '2018-01-01')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2018-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0006', namn: 'Folkets hus Ånge', tidigareNamn: [], typ: 'Samlingslokal', lagar: ['LSO'], kommun: 'Ånge', adress: 'Järnvägsgatan 4, Ånge',
    fastigheter: [{ beteckning: 'ÅNGE ÅNGE 4:67', byggnader: [] }], byggar: 1951, senasteTillsyn: '2021-10-05', status: 'AKTIV', grund: { bilaga: [7] },
    parter: [
      p('p13', 'NYTTJANDERATTSHAVARE', 'Ånge Folkets Hus förening', '868800-4412', 'ORG', '1990-01-01'),
      p('p14', 'FASTIGHETSAGARE', 'Ånge kommun', '212000-2411', 'ORG', '1990-01-01'),
      p('p15', 'FAKTURAMOTTAGARE', 'Ånge kommun, ekonomienheten', '212000-2411', 'ORG', '2020-01-01'),
    ],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('1990-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0007', namn: 'Hotell Norra Kajen', tidigareNamn: [], typ: 'Hotell', lagar: ['LSO'], kommun: 'Sundsvall', adress: 'Norra kajen 14, Sundsvall',
    fastigheter: [{ beteckning: 'SUNDSVALL MÅSEN 7', byggnader: ['Hotellbyggnad', 'Annex'] }], byggar: 1898, senasteTillsyn: '2022-03-17', status: 'AKTIV', grund: { bilaga: [4, 10] },
    parter: [
      p('p16', 'NYTTJANDERATTSHAVARE', 'Hotell Norra Kajen AB', '559188-6612', 'ORG', '2019-01-01'),
      p('p17', 'FASTIGHETSAGARE', 'Kajstaden Fastigheter AB', '556990-1145', 'ORG', '2010-01-01', '2026-12-31'),
      p('p18', 'FASTIGHETSAGARE', 'Norrlandsfastigheter AB', '556773-0021', 'ORG', '2027-01-01'),
    ],
    sotningsobjekt: [], arendeIds: [], andraSystem: [{ system: 'Bygglov', arende: 'BYGG-2025-1187', text: 'Ombyggnad av annexet till konferenslokal' }],
    logg: skapad('2010-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0008', namn: 'Lek & Fritid Ånge', tidigareNamn: [], typ: 'Butik – fyrverkerier', lagar: ['LBE'], kommun: 'Ånge', adress: 'Storgatan 21, Ånge',
    fastigheter: [{ beteckning: 'ÅNGE ÅNGE 5:112', byggnader: [] }], senasteTillsyn: '2023-12-28', status: 'AKTIV',
    grund: { bilaga: [], lokal: 'Försäljning av fyrverkerier i bottenvåning på flerbostadshus.' },
    parter: [p('p19', 'NYTTJANDERATTSHAVARE', 'Ånge Lek & Fritid AB', '559501-2236', 'ORG', '2016-01-01'), p('p20', 'TILLSTANDSHAVARE', 'Ånge Lek & Fritid AB', '559501-2236', 'ORG', '2016-01-01')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2016-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0009', namn: 'Förskolan Solgläntan', tidigareNamn: [], typ: 'Förskola', lagar: ['LSO'], kommun: 'Timrå', adress: 'Solvägen 3, Timrå',
    fastigheter: [{ beteckning: 'TIMRÅ BYN 1:204', byggnader: [] }], byggar: 1978, senasteTillsyn: '2024-05-14', status: 'AKTIV', grund: { bilaga: [3] },
    parter: [p('p21', 'NYTTJANDERATTSHAVARE', 'Timrå Kommunfastigheter AB', '556901-4417', 'ORG', '2000-01-01'), p('p22', 'FASTIGHETSAGARE', 'Timrå Kommunfastigheter AB', '556901-4417', 'ORG', '2000-01-01')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2000-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0010', namn: 'Plåt & Svets verkstad', tidigareNamn: [], typ: 'Verkstad – acetylen och gasol', lagar: ['LBE'], kommun: 'Timrå', adress: 'Fagerviksvägen 9, Timrå',
    fastigheter: [{ beteckning: 'TIMRÅ SÖRBERGE 2:88', byggnader: [] }], senasteTillsyn: '2026-06-09', status: 'AKTIV',
    grund: { bilaga: [], lokal: 'Hantering av acetylen och gasol i verkstadslokal.' },
    parter: [p('p23', 'NYTTJANDERATTSHAVARE', 'Timrå Plåt & Svets AB', '556889-3307', 'ORG', '2011-01-01'), p('p24', 'TILLSTANDSHAVARE', 'Timrå Plåt & Svets AB', '556889-3307', 'ORG', '2011-01-01')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2011-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0011', namn: 'Böle Bergteknik förråd', tidigareNamn: [], typ: 'Förråd explosiv vara', lagar: ['LBE'], kommun: 'Timrå', adress: 'Bergvägen 12, Timrå',
    fastigheter: [{ beteckning: 'TIMRÅ BÖLE 1:42', byggnader: ['Förråd'] }], senasteTillsyn: '2023-04-18', status: 'AKTIV',
    grund: { bilaga: [], lokal: 'Förvaring av sprängämnen nära bostadsområde.' },
    parter: [p('p25', 'NYTTJANDERATTSHAVARE', 'Böle Bergteknik AB', '5599990001', 'ORG', '2020-01-01'), p('p26', 'TILLSTANDSHAVARE', 'Böle Bergteknik AB', '5599990001', 'ORG', '2020-01-01')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2020-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0012', namn: 'Stenstadens drivmedelsstation', tidigareNamn: [], typ: 'Drivmedelsstation', lagar: ['LBE'], kommun: 'Sundsvall', adress: 'Esplanaden 20, Sundsvall',
    fastigheter: [{ beteckning: 'SUNDSVALL STENSTADEN 2:7', byggnader: [] }], senasteTillsyn: '2020-10-02', status: 'AKTIV',
    grund: { bilaga: [], lokal: 'Drivmedelsstation i centrum med bostäder ovanpå butiken.' },
    parter: [p('p27', 'NYTTJANDERATTSHAVARE', 'Stenstadens Drivmedel AB', '5599990002', 'ORG', '2014-01-01'), p('p28', 'TILLSTANDSHAVARE', 'Stenstadens Drivmedel AB', '5599990002', 'ORG', '2014-01-01')],
    sotningsobjekt: [], arendeIds: [], andraSystem: [], logg: skapad('2014-01-01T08:00:00Z'),
  },
  {
    id: 'ANL-0013', namn: 'Bostad Köpmangatan 5', tidigareNamn: [], typ: 'Småhus', lagar: ['LSO'], kommun: 'Timrå', adress: 'Köpmangatan 5, Timrå',
    fastigheter: [{ beteckning: 'TIMRÅ BÖLE 1:10', byggnader: ['Bostadshus'] }], byggar: 1948, senasteTillsyn: null, status: 'AKTIV', grund: { bilaga: [] },
    parter: [p('p29', 'FASTIGHETSAGARE', 'Karin Boström', '190101012383', 'PERSON', '2009-05-01'), p('p30', 'NYTTJANDERATTSHAVARE', 'Karin Boström', '190101012383', 'PERSON', '2009-05-01')],
    sotningsobjekt: [
      { id: 's03', beskrivning: 'Kakelugn', fastighet: 'TIMRÅ BÖLE 1:10', byggnad: 'Bostadshus' },
      { id: 's04', beskrivning: 'Vedspis i köket', fastighet: 'TIMRÅ BÖLE 1:10', byggnad: 'Bostadshus' },
    ],
    arendeIds: [], andraSystem: [], logg: skapad('2009-05-01T08:00:00Z'),
  },
  {
    id: 'ANL-0014', namn: 'Bostad Storgatan 1', tidigareNamn: [], typ: 'Småhus', lagar: ['LSO'], kommun: 'Sundsvall', adress: 'Storgatan 1, Sundsvall',
    fastigheter: [{ beteckning: 'SUNDSVALL STENSTADEN 1:23', byggnader: ['Bostadshus'] }], byggar: 1925, senasteTillsyn: null, status: 'AKTIV', grund: { bilaga: [] },
    parter: [p('p31', 'FASTIGHETSAGARE', 'Anna Sundberg', '191212121212', 'PERSON', '2016-08-15'), p('p32', 'NYTTJANDERATTSHAVARE', 'Anna Sundberg', '191212121212', 'PERSON', '2016-08-15')],
    sotningsobjekt: [{ id: 's05', beskrivning: 'Braskamin i vardagsrummet', fastighet: 'SUNDSVALL STENSTADEN 1:23', byggnad: 'Bostadshus' }],
    arendeIds: [], andraSystem: [], logg: skapad('2016-08-15T08:00:00Z'),
  },
];
