# Förbundets inställningar

Varje förbund har en egen installation av samma kod. Det som skiljer förbunden åt står i en fil per förbund i mappen
`forbund/`. Installationen väljer fil med variabeln `FORBUND`, till exempel `FORBUND=medelpad` för `forbund/medelpad.yml`.

| Fält | Används till |
|---|---|
| `namn` | Rubriken på webbens sidor, brevhuvud, sidfot, avsändarnamn och hälsning i e-post |
| `formelltNamn` | Brevhuvud, dit ett överklagande skickas och direktionen i tjänsteskrivelser |
| `kortnamn` | Förkortningen på sidan om behörigheter |
| `vardkommun` | Värdkommunens kommunkod, fyra siffror inom citattecken. Används i anropen mellan tjänsterna, som kräver en kommunkod |
| `avsandare` | Adressen som e-post skickas från |
| `meddelanden` | Hur e-post skickas: `messaging` (Sundsvalls meddelandetjänst) eller `smtp` (förbundets egen e-postserver). Adresser och lösenord står i driftmiljön, se [MILJOER.md](MILJOER.md#e-post) |
| `polisensEpost` | Polisens registrator, som får begäran om yttrande när någon söker tillstånd för explosiv vara |
| `inloggningsknapp` | Texten på knappen där handläggarna loggar in |
| `logotyp` | Valfri. Bildfil i samma mapp, `svg` eller `png`. Utan den visas tjänstens vanliga symbol |
| `riktlinjeLbe` | Valfri. Hänvisningen till riktlinjen i förelägganden och hjälptexter. Avsnittsnumren är Medelpads, så utelämna fältet om förbundet har en annan riktlinje |
| `kommuner[].namn` | Vilka fastigheter som kan söka egen sotning, och valen i webbens listor. Skrivs som i fastighetsbeteckningen |
| `kommuner[].lansstyrelse` | Länsstyrelsen i ärendetjänstens och processernas beslut och i processernas e-post, till exempel `Länsstyrelsen i Västernorrlands län` |
| `kommuner[].lansstyrelseKortnamn` | Länsstyrelsen i webbens sidor och beslut, till exempel `Länsstyrelsen Västernorrland` |

## Verksamhetens regler

| Fält | Används till |
|---|---|
| `kommuner[].remiss.mottagare` | Föreslagen mottagare när handläggaren skickar remiss om brandfarlig vara |
| `kommuner[].remiss.allaArenden` | `true` om kommunen ska ha alla tillståndsärenden på remiss, `false` om den gör ett urval |
| `kommuner[].remiss.kopiaAvBeslut` | `true` om kommunen ska ha en kopia av beviljade tillstånd för brandfarlig och explosiv vara. Processen skickar den till `mottagare` |
| `kommuner[].remiss.anvisning` | Hjälptexten för handläggaren. Visas efter kommunens namn och kolon |
| `giltighet.egenSotning` | Antal år som ett medgivande gäller. `0` betyder tills vidare |
| `giltighet.brandfarligVara` | Antal år som ett tillstånd gäller |
| `giltighet.explosivVara` | Antal år som ett tillstånd gäller, högst 3 (19 b § LBE) |
| `giltighet.slutdatum` | Fasta slutdatum, månad och dag. Giltighetstiden förlängs till nästa av dem, men för explosiv vara aldrig till mer än 3 år (19 b § LBE). `[]` ger slutdatum på dagen |
| `sotningsfrister` | Rutan "Vad är ett objekt?" för sökande. `kalla` (länk till förbundets sida) är valfri |
| `fakturering.kategori` | Kategorin i fakturan till ekonomisystemet |
| `fakturering.timtaxa` | Kronor per timme för tjänster utan `pris` |
| `fakturering.konto` | Ansvar, underkonto, verksamhet och aktivitet på fakturaraderna |
| `fakturering.tjanster[]` | Prislistan. `pris` ger fast pris, `aktivitet` ersätter den i `konto` och `objekt` är valfritt. `arendetyper` är `TILLSYN`, `BRANDFARLIG_VARA` eller `EXPLOSIV_VARA` |
| `fakturering.via[]` | Valfri. Parter som faktureras via någon annan, i Medelpad Sundsvalls kommun via Drakfastigheter. `part` är namnet att känna igen |

Skriv konton, organisationsnummer och datum inom citattecken, annars läses de som tal.

Beloppen, kontona och Drakfastigheters uppgifter i `medelpad.yml` är påhittade och ska bytas före drift.

En ändrad giltighetstid gäller beslut som fattas efteråt. Redan fattade beslut behåller sitt slutdatum.

## Regler för filen

Fält som inte är markerade som valfria är obligatoriska. Tjänsterna startar inte om `FORBUND` saknas eller om filen är ofullständig, och loggen visar vad
som är fel.

Länsstyrelsen har två skrivsätt eftersom Medelpads granskade texter använder båda.

Länsstyrelsen väljs efter kommunen som fastighetsbeteckningen börjar med. Går kommunen inte att utläsa, och förbundet
ligger i flera län, står det "länsstyrelsen i det län där fastigheten ligger".

## Vad som läser filen

Ärendetjänsten (`rtj-management`), processmotorn (`operaton`) och webbens backend (`web/backend`) läser filen. Webbsidan hämtar det den behöver från
backend (`/api/forbund`), så samma bygge av `web/frontend` passar alla förbund.

Processmodellerna är gemensamma för alla förbund. De hämtar uppgifterna med uttryck:

| Uttryck | Ger |
|---|---|
| `${forbund.namn()}` | `namn` |
| `${forbund.formelltNamn()}` | `formelltNamn` |
| `${forbund.avsandare()}` | `avsandare` |
| `${forbund.polisensEpost()}` | `polisensEpost` |
| `${forbund.getLansstyrelse(execution)}` | Länsstyrelsen för fastigheten i ärendet |

Ärendetjänsten skickar med länsstyrelsen när processen startar. Skriv aldrig in ett förbunds namn eller adress i en modell.
Ett test stoppar Medelpads uppgifter.

Det här nämner fortfarande Medelpad i koden:

- demodata, exempeluppgifterna i ansökningsformulären, startsidans text om sprinten och informationssidan (`infosida/`), som bara används i utveckling
- exempel i API-beskrivningarna, som inte syns för användarna

## Kontrollen på GitHub

Kontrollen `forbund (inga uppgifter i koden)` stoppar en pull request som skriver in ett förbunds namn, kommuner, län, kommunkod
eller adresser i koden. Orden kommer från filerna i `forbund/`, så ett nytt förbund kontrolleras också. Kör den själv med
`node .github/scripts/kontrollera-forbund.mjs`.

Kommentarer och exempel i API-beskrivningar räknas inte. Påhittade uppgifter för utveckling skrivs mellan
`// demodata: start` och `// demodata: slut`. Använd det bara för sådant som inte syns i test och produktion.

## Ändra ett förbund

Ett nytt förbund sätts upp enligt [NYTT-FORBUND.md](NYTT-FORBUND.md).

1. Ändra filen.
2. Kör `mvn verify` i `rtj-management` och `operaton`, och `yarn test` i `web/backend`. Testerna kontrollerar alla filer i mappen.
3. Driftsätt. Filen byggs in i tjänsterna, så en ändring gäller först efter ett nytt bygge.

`provforbundet.yml` är ett påhittat förbund för tester. Tjänsterna startar inte med det i produktion. Byt `FORBUND` på
`rtjp-rtj`, `rtjp-operaton` och `rtjp-bff` i `docker-compose.yml` för att prova det i utveckling, och
`MUNICIPALITY_ID` på `rtjp-mockgw` till förbundets `vardkommun`.

Lösenord, adresser till andra system och AD-grupper står inte i filen utan i Dokploy, se [MILJOER.md](MILJOER.md).
