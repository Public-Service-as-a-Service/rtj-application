# Överlämning till Claude – Ansökan om egensotning

Exportdatum: 20 november 2026 (UTC). Detta är en export av projektets aktuella förhandsvisning, inte en kontroll av innehållet i den publicerade versionen.

## Läs detta först

Det här är en svenskspråkig **informationswebbapp** om en intern prototyp-sprint hos Sundsvalls kommun tillsammans med Räddningstjänsten Medelpad och Jämtland. Sprinten genomfördes **2–3 juni 2026, 08:30–17:00**. Appen dokumenterar processen och länkar till en separat ärendeprototyp. Den implementerar inte själv ansökan, BankID, handläggning eller automatiska beslut.

### Instruktion att klistra in i Claude

> Hjälp mig att återskapa och vidareutveckla informationswebbappen ”Ansökan om egensotning” utifrån denna dokumentation. Börja med att läsa hela dokumentet och, om bifogat, ZIP-paketets källkod och PDF-filer. Bevara det svenska innehållet, sidordningen, deltagarna och separationen mellan sprintinformation och demo. Använd alltid ”egensotning” som ett ord. Demon ska ha en egen översikt samt tre fristående sidor för Karin, Anna och handläggaren. Visa guiderna direkt på sidorna och erbjud samtidigt nedladdning av PDF-guider och respektive scenarios bilagor. Skilj denna informationsapp från den externa ärendeprototypen. Gör inga ändringar i sakuppgifter, verksamhetsregler eller statusbeskrivningar utan att först flagga dem. Börja med att föreslå hur projektet kan återskapas i din miljö.

### Viktiga utgångspunkter

- Målgrupper: verksamhet, utvecklare och externa besökare som enbart vill gå igenom demon.
- Språk: svenska. Befintlig text är underlag; hitta inte på nya verksamhetsfakta.
- Alla verksamhetens förberedelser ska visas som klara/ikryssade.
- Teknisk logg: **Förberedelser (1 juni)**, **Dag 1 (2 juni)**, **Dag 2 (3 juni)**. Sprinten var två dagar, inte tre.
- Restlistan samlar verksamhetsbehov, tekniska fixar och utredningsfrågor. Ingen särskild ”BSK-handläggare” ska införas.
- Retrospektiv: varje område har korta post-it-lappar följda av längre reflektioner med färgad vänsterkant.
- Demo ligger sist i huvudnavigationen, efter Deltagare, och är tydligt accentmarkerad.
- Karin Boström: komplett ansökan/automatiskt godkännande. Anna Sundberg: problematiska bilagor/manuell hantering. Handläggaren: granska, tilldela och besluta.
- Guiderna ska både kunna läsas i gränssnittet och laddas ner. PDF-filerna i paketet är de åtta filer som den nuvarande appen refererar till, inte alla äldre uppladdningar.
- Bevara den lugna visuella känslan. Ursprunglig önskan var inga animationer; den nuvarande CSS-filen innehåller vissa övergångar/animationer. Detta är en avvikelse att ta ställning till, inte ett krav på ytterligare animation.

### Utformning

Visuell referens: https://innovation-ekbistand.lovable.app/. Rubrikfont **Fraunces**, brödtext och kontroller **Inter Tight**. Varm benvit bakgrund, mörk blåsvart rubrikdel och terrakottaaccent. Centrerad stor rubrik med kursiv betoning, metadata om projekt/format/datum och mörk fliknavigation. Mobilanpassad layout; tabeller och numrerade demosteg ska bevaras.

Aktuella grundfärger från CSS: bakgrund `#f5f2ec`, kort `#ffffff`, mörk bakgrund/text `#1a1f2b`, sekundär text `#4a5160`, accent `#c5471a`, ljus accent `#f4d8c5`, accent på mörkt `#d8a98a`, linjer `#d8d2c4`, grönt `#2d5f3f`, rött `#8b2c1e`. Den kompletta CSS-filen i källkodspaketet är den exakta referensen för övriga värden och speciallayouter.

### Teknik och gränser

Denna app använder React 19, TypeScript, TanStack Start/Router, Vite 7 och Tailwind CSS 4. Sidorna ligger i `src/routes`. Delad toppdel/navigation/sidfot ligger i `src/routes/__root.tsx`, utformningen i `src/styles.css`. `src/routeTree.gen.ts` genereras automatiskt. Paketet innehåller källkod och konfiguration, men inte repositorymetadata, installerade beroenden, byggresultat eller hemliga miljövariabler.

Ingen Lovable Cloud-databas är ansluten till denna informationsapp. Uppgifter om BFF, React/MUI, rtj-management och operaton i den tekniska loggen avser **den separata ärendeprototypen**, vars fullständiga källkod inte finns i detta projekt och därför inte kan ingå i exporten.

PDF-referenserna i appens `.asset.json` använder Lovable-specifika adresser (`/__l5e/assets-v1/...`). För en fristående återskapning: kopiera paketets faktiska PDF-filer till den nya appens publika filkatalog och ersätt länkarna. Länkar i denna Markdown pekar på `bilagor/` i ZIP-paketet.

### Externa länkar

- Publicerad informationsapp: https://sprint-egen-sotning-app.lovable.app
- Medborgardemo: https://rtj.sundsvall.dev/
- Handläggardemo: https://rtj.sundsvall.dev/admin

De externa demotjänsternas tillgänglighet och funktion har inte kontrollerats i denna export. Eventuella testinloggningsuppgifter i sidinnehållet är dokumenterade demouppgifter; inga privata kontouppgifter eller miljöhemligheter exporteras.

### Att kontrollera vid fortsatt arbete

Exporten bevarar aktuellt innehåll utan sakändringar. Vissa formuleringar kan därför skilja sig mellan sprintlogg, teknisk logg, guider och restlista. Exempel: den tekniska loggens sidbeskrivning säger fortfarande tre utvecklingsdagar trots två sprintdagar plus förberedelser; handläggarguidens exempel på giltighetsdatum är inte exakt sex år; guidens generella uppgift om status ”Ny” bör stämmas av mot Karins automatiska godkännande. Original-PDF och webbguide ska jämföras innan innehåll revideras. Betrakta historiska beslut och planerade aktiviteter som dokumentation, inte som bevis på färdig funktionalitet.

## Sidor och innehåll

Nedan följer alla 15 innehållssidor i huvudnavigationens ordning, med demosidorna sist. Innehållet är hämtat från den renderade förhandsvisningen; gemensam huvudnavigation och sidfot är inte upprepade. Visuell layout återges inte exakt i Markdown, men tabeller, listor, länkar och steg finns med. Källkoden i ZIP-paketet bevarar den exakta strukturen.

## Processen

**Sida:** `/`

Egensotning Prototyp POC

# Prototyp-sprint för *egensotning*

Två dagar för att tillsammans med räddningstjänsten ta fram en körande prototyp som ersätter dagens manuella process — från medborgarens ansökan till handläggarens beslut.

---

Projekt

Ansökan om egensotning

Format

Prototyp-sprint

Datum

2 dagar, tis–ons  
2–3 juni 2026, 08:30–17:00
Om syftet

## Varför en prototyp-sprint?

Kontext

Dagens process för "Ansökan om egensotning" är manuell, går genom flera olika system och har otydligheter längs vägen. Räddningstjänsten har själva pekat ut fyra utvecklingsfrågor. Sprinten är inte ett designmöte — det är ett byggmoment. Vi tar fram en körande prototyp som visar att lösningen håller.

Utan sprint

### Vi planerar och hoppas

- Otestade antaganden byggs in i kravspecen
- Verksamhet och utvecklare designar var för sig
- Beslut om processen skjuts framåt i tiden
- Tekniska val fattas utan verksamhetens perspektiv

Med sprint

### Vi bygger och verifierar

- En körande prototyp att klicka i, inte rita
- Gemensam bild — verksamhet och IT tillsammans
- Beslut om brandskyddskontroll och tidsbegränsning landade
- Trovärdig grund för fortsatt utveckling

Vår hypotes

Om vi bygger en e-tjänst på Mina sidor för medborgaren och ett nytt handläggargränssnitt för räddningstjänsten — med AI-stöd för utbildningsbevis och automatisk koppling till fastighetsregistret — kan vi byta ut det gamla ärendesystemet, minska handpåläggningen radikalt och förbättra uppföljningen via tidsbegränsade beslut.

### Fyra frågor sprinten ska besvara

Frågorna kommer direkt från räddningstjänsten:

01

#### Rätt ägare?

Hur säkerställer vi att sökanden fortfarande äger fastigheten?

02

#### Tidsbegränsning?

Hur byggs tidsbegränsade beslut utan administrativ börda?

03

#### Brandskyddskontroll?

Hur löser vi behovet av senaste BSK utan att fastna i gamla system?

04

#### AI-läsning?

Kan AI läsa utbildningsbeviset och föreslå en bedömning?

Processöverblick

## Sprintens upplägg

Dag 1

### Medborgarens ansökan

Förmiddag startar med AI-test mot riktiga utbildningsbevis och gemensamt beslut om brandskyddskontroll-frågan. Resten av dagen bygger vi medborgarens flöde: inloggning, formulär, fastighetsuppslag, uppladdning av bevis. Dagen avslutas med att verksamheten klickar igenom hela flödet.

Dag 2

### Handläggarens vy + slutdemo

Förmiddag: genomgång med handläggare av ärendekö, beslutsmall och tidsbegränsning. Eftermiddag: bygga handläggarvyn, koppla ihop hela kedjan, justera. Dagen avslutas med slutdemo och handlingsplan för fortsättningen.

Stretch

### Preliminärt — om tid finns

Om vi är klara med marginal: använd resterande tid till att återanvända grundplåten för "Ansökan om tillstånd att hantera brandfarlig och explosiv vara". Inte ett mål — ett bevis på att lösningen är generaliserbar.

---

## Dagsschema

**Sida:** `/dagsschema`

 Detaljerad plan

# Dagsschema

Timme för timme genom sprintens två dagar. Markerade pass är de kritiska besluts- och demomomenten.
## Dag 1 — Medborgarens ansökan Tis 2/6

| Tid | Pass | Vad händer |
| --- | --- | --- |
| 08:30–09:00 | Uppstart | Hypotes, processkarta, dagens mål. Bekräfta status på förberedelserna. |
| 09:00–09:30 | AI-test | Klarar AI:n att läsa riktiga utbildningsbevis och hitta namn + utbildningstyp? |
| 09:30–10:00 | BSK-beslut | Hur löser vi brandskyddskontroll-frågan? Bestäms gemensamt. |
| 10:15–12:00 | Bygger del 1 | Inloggning, ansökningsformulär, fastighetsuppslag. |
| 13:00–13:15 | Avstämning | Var står vi? Något som blockerar? |
| 13:15–14:30 | Bygger del 2 | Uppladdning av bevis, AI-läsning, kvittens och statusvy. |
| 14:30–15:30 | Genomklick | Verksamheten testar hela flödet. Feedback direkt. |
| 15:30–16:30 | Justering | Bygg in feedback. Förbered överlämning till dag 2. |
| 16:30–17:00 | Avslut | Vad är klart? Vad tas med imorgon? |

## Dag 2 — Handläggarens vy Ons 3/6

| Tid | Pass | Vad händer |
| --- | --- | --- |
| 08:30–09:00 | Uppstart | Status från igår. Dagens mål. |
| 09:00–10:30 | Genomgång | Med handläggare: ärendekö, beslutsmall, vanliga avslagsskäl. |
| 10:30–12:00 | Bygger del 1 | Ärendelista och detaljvy med all info samlad. |
| 13:00–14:30 | Bygger del 2 | Beslutsmall, automatiskt utskick, tidsbegränsning. |
| 14:30–15:30 | Helhetstest | Hela kedjan: ansökan → beslut → besked till medborgare. |
| 15:30–16:30 | Justering | Sista finputs. Förbered slutdemo och handlingsplan. |
| 16:30–17:30 | Slutdemo | Räddningstjänsten klickar igenom. Handlingsplan landar. |

---

## Förberedelser

**Sida:** `/forberedelser`

 Fas 0 · Förarbete

# Klart innan sprinten *börjar*

Vad utvecklarteamet och verksamheten ska ha på plats innan 2 juni så vi inte tappar tid på infrastruktur när sprinten startar.
Från utvecklarteamet

01

#### API-service uppe

Backend-tjänsten med datakontraktet definierat. Versionshanterad på GitHub.

02

#### Processmotor skissad

Grundflödet uppritat i processmotorn. Detaljer landar under sprinten.

03

#### Kodbas för gränssnittet

Tomt skelett för medborgarsidan och handläggarvyn, redo att fyllas på.

04

#### Fyra tjänster i Dokploy

Driftsättning konfigurerad och testad med en första, tom version.

05

#### Webbadress uppsatt

Riktig URL där tjänsten kommer exponeras under sprinten.

06

#### AI-nyckel klar

API-åtkomst för att testa AI-läsning av utbildningsbevis dag 1.

För verksamheten

"Dokploy" är vår plattform där tjänsterna körs, och "processmotorn" är verktyget som ritar upp ärendegången. Ni behöver inte göra något med dem — utvecklarteamet ansvarar för att de fungerar innan vi ses 2/6.

Från verksamheten

- **3–5 utbildningsbevis** att testa AI:n mot. Avidentifierade. Minst ett felaktigt.
- **2–3 exempel-fastigheter** från fastighetsregistret som testdata.
- **Nuvarande beslutsmall** — texten i ett godkännande idag.
- **3–5 typiska avslagsskäl** som mallen ska kunna hantera.
- **Diskussionsunderlag om tidsbegränsning** — 3 år? 5 år?
- **Verksamhetsrepresentanter bokade hela båda dagarna.** Inte bara uppstart och demo.

---

## Faser

**Sida:** `/faser`

 Det nya arbetssättet

# Sprintens fyra *faser*

Förberedelse, genomförande, utvärdering och fortsatt utveckling — så hänger arbetet ihop före, under och efter sprintdagarna.
Fas 0 — Förberedelse

### Teknisk grundplåt och verksamhetens material

Innan sprintdagarna är fyra tjänster konfigurerade i Dokploy, processmotorn skissad, kodbasen igång och datakontraktet definierat. Verksamheten har samlat in utbildningsbevis, exempel-fastigheter och beslutsmallar. Driftsättningskedjan testas senast 28/5 med en torrkörning så vi vet att den fungerar.

Fas 1 — Genomförande

### Två sprintdagar med tätt samarbete

Tvärfunktionellt team — verksamhet, processledare, utvecklare, arkitekt — arbetar i samma rum. Korta avstämningar morgon och efter lunch. Direkt feedback från verksamheten under bygget, inte bara på demo. AI används aktivt i kodning, modellering och dokumentation. Sprinten avslutas med slutdemo och handlingsplan.

Fas 2 — Utvärdering

### Reflektion och kunskapsöverföring

Resultatet utvärderas mot hypotesen — höll lösningen? Vad lärde vi oss? Lärdomar dokumenteras och processmodellen förfinas för framtida sprintar. Riskerna och prioriteringen från slutdemon utgör indata till fas 3.

Fas 3 — Fortsatt utveckling

### Från prototyp till produktion

Med en körande prototyp, en verifierad lösning och en prioriterad backlog som grund startar den faktiska produktionsutvecklingen. Inget slängs — utvecklingen tar vid där sprinten slutar. Målet är en driftsatt lösning som ersätter dagens manuella process.

Avgränsning

## Vad är *med*, vad sparar vi till senare?

Två dagar tvingar oss att vara skoningslösa. Vi fokuserar på det glada flödet — en ansökan som går rätt vägen från start till mål. Allt annat sparas till senare.

#### Med i prototypen

- Digital ansökan via fiktiv Mina sidor
- Fastighetsuppslag (testdata)
- Uppladdning av utbildningsbevis
- AI-läsning av utbildningsbevis
- Handläggarvy med ärendekö
- Beslutsmall + automatiskt utskick
- Tidsbegränsade beslut + förlängningsflöde

#### Sparas till senare

- Skarp BankID-inloggning
- Automatiskt upphörande vid ägarbyte
- Migrering av gamla ärenden
- Arkivering enligt arkivlagen
- Koppling till äldre system (Ritz)
- Skarpt mejlutskick
- Brandskyddskontroll — beslutas dag 1

För verksamheten

Tidsbegränsade beslut är *med* i prototypen tack vare den processmotor vi använder. Ni får se er önskan om "tidsbegränsning + enkel förlängning" levande redan vid sprintens slut — inte bara som en idé på papper.

---

## Leverabler

**Sida:** `/leverabler`

 Resultat

# Vad sprinten *lämnar ifrån sig*

Inte en färdig tjänst — men en körande prototyp och fattade beslut som den fortsatta utvecklingen kan bygga vidare på direkt.
01

#### Körande prototyp

Båda gränssnitten live på en riktig webbadress. Räddningstjänsten kan testa själva.

02

#### Kod på GitHub

Versionshanterat från dag 1. Fortsättningen startar inte från noll.

03

#### Ärendegång i processmotorn

Hela flödet modellerat, inklusive tidsbegränsning och förlängning.

04

#### Beslut som är fattade

BSK-frågan, tidsbegränsningens längd, vad som ersätter dagens system. Inte längre öppna frågor.

05

#### AI-utvärdering

Fungerar AI-läsning av utbildningsbevis? Konkret evidens — inte spekulation.

06

#### Handlingsplan

Vad som ska byggas i vilken ordning. Integrationer att skarpsätta. Risker att hantera.

För verksamheten

"GitHub" är platsen där koden lagras versionshanterat — varje ändring sparad och spårbar. "Processmotorn" är verktyget där ärendegången är ritad så att den både kan visas och köras.

Målet är inte en färdig lösning. Målet är att gå in i fortsättningen med *noll öppna frågor om vad som ska byggas* — bara om hur.

---

## Sprintlogg

**Sida:** `/sprintlogg`

 Löpande dokumentation

# Sprint*logg*

Noteringar, beslut och aktiviteter dokumenterade dag för dag — så att ingenting tappas mellan sprintens pass.
## Dag 1 — Medborgarens ansökan Tis 2/6

Noteringar

- **AI för dokumentverifiering.** Processmotorn integrerar med AI-plattformen *Eneo* för att kontrollera dokumentation. *Avgränsas och exemplifieras inte i nuvarande sprint.*
- **Automatisera kompletteringsutskick.** Önskemål att processmotorn sköter hanteringen. Dagens e-tjänst kräver att handläggare manuellt för över PDF till Daedalos och fyller på ärendet.
- **Upphörande vid flytt.** Hur säkerställer vi att beslutet upphör om sökanden flyttar från fastigheten?
- **Tal till text** för räddningstjänsten generellt — värt att titta vidare på.
- **Annan adress än folkbokföring.** Skapa möjlighet att ange annan adress/fastighet.
- **Loggning.** Viktig del — vi behöver bestämma vad som ska visas i gränssnittet.
- **Notifiering vid ändring/komplettering** av ärende ska finnas. Gäller inte byte av handläggare.
- **Kundbild** läggs till i prototypen.
- **Automatiserade beslut** erbjuds i version 1, men manuellt steg ska finnas som möjlighet.
- **Öppna upp för fler ärendetyper.** Frågeställning — hur bygger vi denna del så att den kan återanvändas för handläggning av andra ärendetyper?

Beslut

- **Tre parametrar för beslut.** Utbildningsbevis, koppling till berörd fastighet och ett BSK-beslut (brandskyddskontroll). Fastighetskopplingen säkerställs via våra API:er (fastighetsdata från Lantmäteriet samt invånarregister). Utbildningsbeviset bifogas i ärendet — vi utreder om AI kan verifiera. Ansvar att redovisa godkänd BSK läggs på sökanden att bifoga, då integration mot RITZ (system hos sotaren) saknas.
- **Statistik och uppföljning** ska erbjudas i handläggar-/administratörsgränssnittet. *Avgränsas och exemplifieras inte i nuvarande sprint.*
- **En applikation, två gränssnitt.** Hanteringen byggs i en applikation med en del för medborgaren (Mina sidor) och en del för handläggare/administratör. Inga automatiserade avslag. Ansökan kan endast göras av privatperson — inte av företag.
- **Dagens e-tjänst ersätts** av ett webbformulär direkt på Mina sidor.
- **En fastighet per beslut.** Vill man ansöka om egensotning på flera fastigheter krävs ett ärende per fastighet.

Aktiviteter

- **Behörighet uppsatt.** AD-koppling (fake ID) för administratör/handläggare och Bank-ID för medborgare (mockad).
- **Gränssnitt justerat** efter befintlig e-tjänst och information på Medelpads räddningstjänsts hemsida.
- **Dokumentuppladdning** möjliggjord för BSK och utbildningsbevis.
- **Lab-/dev-miljö uppsatt** där ett ärende kan registreras på Mina sidor, skickas in och öppnas i handläggar-/administratörsgränssnitt.

## Dag 2 — Handläggarens vy Ons 3/6

Noteringar

- **UX/UI-designer** behöver granska lösning.
- **Geografisk avgränsning.** Lägg till en regel att ansökan inte kan skickas in om fastigheten inte finns inom relevant kommun.
- **Obligatoriska bilagor.** Gör det obligatoriskt att bifoga två filer (BSK och utbildningsbevis).
- **Rapportör** är inte väsentligt för processen — det räcker med namn. Justeras i gränssnittet.
- **Motivering vid annan fastighet.** Vi lägger till funktionalitet för att kunna motivera ansökan om egensotning på annan fastighet där man inte är folkbokförd eller ägare till.
- **Avslagstext.** Vid avslag behövs ingen specifik beslutstext — det läggs under motivering.
- **Förklarande text** ska läggas till för begreppet *"sotningsintervall"*.

Beslut

- **Grafiskt gränssnitt** utgår från [sverigesraddningstjanster.se](https://sverigesraddningstjanster.se/).
- **Beslut på Mina sidor.** Beslut finns på Mina sidor och notifieras via mail eller telefon. Val av notifieringssätt görs av medborgaren på Mina sidor.
- **Begäran om komplettering.** Statusen väljs i handläggningsgränssnittet och meddelande skrivs till sökande. Meddelandet finns på Mina sidor och sökande notifieras.
- **Beslutsmallar.** Vid automatiskt godkännande skapas beslutsmall av systemet och sparas på Mina sidor — sökande notifieras. Vid avslag editeras mallen manuellt med anledning. Vid manuellt godkännande är det valfritt att editera mall eller använda en automatiskt genererad.
- **Handläggare krävs.** För att kunna godkänna eller avslå ett ärende behöver ärendet ha en handläggare.
- **Giltighetstid 6 år.** Vi utgår från att ett beslut om egensotning är giltigt i 6 år. Detta kan ändras efter slutgiltigt beslut hos respektive räddningstjänst.

Aktiviteter

- **Registreringsgränssnittet** justeras efter nya behov — fokus på bilagor och visualisering av status.
- **Gränssnittet anpassas** efter grafisk design.
- **Handläggningsgränssnitt** tas fram i en första version med fokus på att besluta i ärendet, statusar och möjlighet att byta handläggare.
- **Mallhantering** diskuteras och förslag tas fram för test.
- **Påminnelse vid utgång.** Beslut om egensotning är giltigt i prototypen i 6 år. När 90 dagar återstår skickas meddelande ut till kund om att en ny förenklad ansökan behöver göras.

---

## Teknisk logg

**Sida:** `/teknisk-logg`

 Bakom kulisserna

# Teknisk *logg*

Frontend och backend dag för dag — commits, moduler och leveranser från BFF + React/MUI och tjänsterna rtj-management och operaton.
Översikt

## Tre dagar i *siffror*

Egensotnings-POC:en byggdes färdig under sprinten. Frontend (BFF + React/MUI) och backend (rtj-management + operaton) loggas separat per dag.

17

Commits

~26 400

Rader tillagda

2

Tjänst-repon

2 + 1

Sprintdagar + förberedelser

Förberedelser · Måndag 1 juni 2026

## Grund & infrastruktur

Frontend BFF + React/MUI

Grundplåten på plats — BFF + React-frontend, admin-inloggning och tema.

- **Grundplåt för BFF + frontend**

  Initial POC-uppsättning av Express BFF och React/MUI-frontend.
- **Admin-inloggning via SAML**

  Mot fejk-SSO-IdP (ersatte tidig Entra-mock) med AD-grupp-allowlist.
- **Admin-dashboard**

  Hämtar inloggad användare via Employee 2.0. Wrapper- och profil-dialog-komponenter.
- **Tema**

  Ljust/mörkt läge, fonter, knapp-radius och 1080 px-layout.
- **Employee delar API\_BASE\_URL med Citizen**

  Förenkling av konfigurationen.

Backend rtj-management + operaton

Två tjänst-repon initierade med Dockerfile och integrationskontrakt.

- **operaton: POC-stacken in i repot**`4090b99`

  1 786 rader. "add rtj poc stuff".
- **operaton: multistegs-Dockerfile**`00f1ffc`

  Källbaserade Dokploy/CI-byggen, plus .dockerignore.
- **rtj-management: integrationskontrakt**`b22ea5c`

  964 rader. Uppfräschat operaton-kontrakt, service-/mapper-enhetstester och multistegs-Dockerfile.
- **Metarepo: docker-compose + underlag**

  Lokal stack via compose. Importerade besluts-docx/pdf, statistik-xlsx, .oeflow-flöde och sprint-HTML.

Dag 1 · Tisdag 2 juni 2026

## Egensotningsdomänen + automatik

Frontend BFF + React/MUI

MVC-flöde för ärenden, ansökningsformulär och stora API-kontraktslyftet.

- **MVC-flöde för ärenden + engagements**

  Inklusive firmatecknare.
- **Ansökningsformulär för medborgare**

  Med uppladdning och visning av dokument.
- **Obligatoriska, typade bilagor**

  Separata fält för Brandskyddskontroll (BSK) och Utbildningsintyg. Servern taggar category.
- **UUID-check-util + städskript för orphan-ärenden**

  Bakåtkompatibel validering.
- **API-kontraktslyft (v2.2)**

  Ett-anrops-ansökan (multipart application + filer), process-historik/audit, status-badges och vertikal stepper.
- **Personnummermaskning i BFF**

  Fullständigt personnummer exponeras aldrig mot klienten.
- **Dokploy-deploy + härdad nginx-proxy**

  Två tjänster. Proxyn resolvar backend per request — frontend 502:ar inte vid uppstart. BACKEND\_URL = Dokploys app-namn.

Backend rtj-management + operaton

Verifieringssteg, atomär submit och fröet till LBE-domänen.

- **rtj: automatiska kontroller, auto-godkännande och sotningsobjekt**`c9db3b7`

  4 017 rader / 49 filer. De tre verifieringsstegen (bilaga finns, folkbokförd, återansökan) och per-eldstad-objekt.
- **rtj: ett-anrops ansökningsinskickning (multipart)**`6cd0dd5`

  724 rader. Atomär submit som skapar errand + detaljer + sotningsobjekt + sökande-stakeholder + bilagor och startar processen i en transaktion.
- **rtj: första BRANDFARLIG\_VARA-modulen**`7af0721`

  2 911 rader / 38 filer. Fröet till LBE-domänen.
- **operaton: egensotning verify-worker + omdesignad BPMN**`1a01854`

  Verifieringsworker kopplad till ny processdesign.

Dag 2 · Onsdag 3 juni 2026

## LBE-expansion, beslut/PDF, demo-prep

Frontend BFF + React/MUI

Mock-BankID, redigering, beslutsmallar, händelselogg och 502-tålighet.

- **Mock-BankID med flera testanvändare**

  Parallella listor CITIZEN\_PERSON\_ID / CITIZEN\_PERSON\_NUMBER. Lösenordsskyddad dialog med personval (visar första 8 tecknen av personId). Namnet hämtas från Citizen 3.0.
- **Uppdatera ärende (medborgare)**

  Redigera samtliga uppgifter (utom id/personnummer) så länge ärendet inte är avgjort. Orkestrerar errand, egensotning-details, intressent och sotningsobjekt i ett anrop. Loggas för båda roller.
- **Beslutsmallar via Templating 2.1**

  Dialog med förhandsgranskning + fri beslutstext. Besluts-PDF (lagrad vid manuellt beslut, annars renderad on-demand). Mina beslut-vy och inbäddad PDF-visare. Personnummer maskas i PDF:en.
- **Tilldela handläggare**

  "Tilldela mig själv" / "ta över ärendet". Status sätts till Pågående vid tilldelning. Spärrat på beslutade/avslagna ärenden.
- **Händelselogg**

  Loggar vem som gjort vad (via Notes). Handläggaridentitet döljs för medborgaren, som bara ser sina egna händelser.
- **Beslutsfattning**

  Godkänn/Avslå visas endast när ärendet är tilldelat och pågående.
- **Sökandens namn på ärendekortet**

  Tydligare identifiering.
- **Graciös 502-hantering**

  Tydlig "tjänsten tillfälligt otillgänglig"-felruta med försök-igen-knapp. React Query-retry med backoff mot rtj-flakighet.
- **Manuell granskning neutralt presenterad**

  Visas som "Pågående/Behandlas" för medborgaren (orsaken döljs). Handläggaren ser fullständig orsak. Avslöjande alert togs bort på medborgarsidan.

Backend rtj-management + operaton

Stor LBE-expansion, läsbart ärendenummer, mottagningsbevis och demo-reset.

- **rtj: LBE — brandfarlig & explosiv vara + tillståndsmodell (permit)**`8e53530`

  9 926 rader / 109 filer — dagens största leverans.
- **rtj: LBE — remiss, återkallande, anläggningstyp + statusutökningar**`4740cae`

  2 607 rader / 74 filer (v2).
- **rtj: läsbart errandNumber RTJ-<år>-<hex>**`787f919`

  Genereras vid skapande.
- **rtj: egensotning — personnummer-validering + två typade bilagor**`3d0aa41`

  Robust citizen-felhantering.
- **rtj: refaktor av bilagetyp**`2195487`

  sotningsprotokoll → brandskyddskontroll.
- **rtj: mottagningsbevis vid tilldelning**`1d313c6`

  408 rader. Skickas när handläggare tilldelas.
- **rtj: nattlig DB-reset 03:00 för demo**`589dde3`

  Säkrar reproducerbar demo-miljö.
- **operaton: LBE verify-workers + BPMN**`955ef09`

  1 271 rader. Brandfarlig & explosiv vara.
- **operaton: LBE permit-/remiss-/återkalla-workers + BPMN-wiring (v2)**`0d0d6eb`

  805 rader.
- **operaton: nattlig process-reset 03:00**`c0ad5af`

  Speglar DB-resetten.

Konkreta artefakter

## Vad som *tillkom* i koden

Nya domänmoduler i rtj-management

permit remiss maintenance types/brandfarligvara types/explosivvara core/egensotning (utbyggt) attachments decisions statushistory notifications

Nya operaton-workers

VerifyEgensotningWorker VerifyBrandfarligVaraWorker VerifyExplosivVaraWorker CreatePermitWorker RtjRevokePermitWorker RtjCreateRemissWorker RtjAddErrandDecisionWorker RtjUpdateErrandWorker

Nya Flyway-migrationer (V5–V12)

brandfarlig\_vara egensotning\_details egensotning\_sotningsobjekt explosiv\_vara permit egensotning\_decision\_validity remiss anlaggning\_typ

---

## Restlista

**Sida:** `/restlista`

 Fortsatt utveckling

# Rest*lista*

Verksamhetens restlista och den tekniska backloggen samkörda — utanför prototypens omfång, interna fixar inom scope och utredningsfrågor som behöver klarläggas innan bygge.
Sammankört underlag

## Verksamhet & teknik i *samma lista*

Stommen följer verksamhetens officiella restlista — punkter som identifierats under sprinten men ligger utanför prototypens omfång. Den kompletteras här av den tekniska backloggen: interna fixar inom prototypens scope och utredningsfrågor som behöver klarläggas innan bygge. Storlek: **S** / **M** / **L**. "Utredning" = klarläggande krävs innan bygge.

Restlista (R1–R6)

## Utanför prototypens *omfång*

Sex punkter som ligger utanför prototypen och tas omhand i fortsatt utveckling.

R1

### Meddelandefunktion mellan handläggare och sökande

M–L · utredning

Strukturerad kommunikation mellan handläggare och medborgare. Omfattar bl.a. handläggarens "kräver komplettering"-meddelande som visas i medborgarens ärende, samt **notis via mejl**.

Teknisk not BFF:en skickar inga mejl idag — rtj-management/Messaging äger notifieringar. Utred om en notifikation/process-message kan trigga mejl, annars behövs integration mot Messaging-API:et.

R2

### Statistik i handläggargränssnittet

M

Statistikvy för att följa arbetsflödet: antal ärenden per status, handläggningstid, ärenden per handläggare, kö/genomströmning m.m. Beror delvis på R5 (tidsregistrering) och på om alla ärendetyper ligger i samma lista (se Ö2).

R3

### AI-granskning av bilagor (utbildningsintyg + BSK)

L · PoC/utredning

Låt AI verifiera att uppladdade dokument verkligen är ett **utbildningsintyg** resp. en **brandskyddskontroll (BSK)**, integrerat mot ärendehanteringssystemet (Eneo).

Teknisk not Öppen fråga: ska granskningen ske **vid uppladdning** (synkront, blockerande) eller i **processmotorn** (asynkront)? Kräver PoC kring modellval, prompt och placering i flödet.

R4

### Dokumentation när fastighetsägaren skiljer sig från sökanden

M

Rutiner och flöde för när sökanden inte är folkbokförd/ägare på fastigheten (t.ex. sommarstuga). I formuläret: "Gäller ansökan annan fastighet?" → ange fastighetsbeteckning → följdfråga "Äger du fastigheten? (ja/nej)" → vid nej, kräv motivering. Ge handläggaren detta som underlag vid manuell granskning.

R5

### Tidsregistrering med paus-funktion

M

Registrera nedlagd handläggningstid per ärende, med möjlighet att **pausa** när ärendet ligger hos sökande för komplettering. Underlag till statistik (R2).

R6

### Automatisk återkallelse av beslut

M–L · utredning

Dra automatiskt tillbaka ett beslut vid **adressändring** (sökanden flyttar / ändrad folkbokföring) eller vid **underkänd brandskyddskontroll (BSK)**. Mallens villkorstext anger redan att medgivandet upphör vid ägarbyte och kan återkallas vid brister.

Teknisk not Kräver: trigger/övervakning av ändringar + återkallelseflöde + notifiering till medborgaren.

Inom prototypens scope (I1–I7)

## Interna fixar & *förtydliganden*

Punkter från den interna sprint-checklistan som ligger inom prototypen men ändå bör åtgärdas.

I1

### Status "Behandlas" → "Ny" när ingen handläggare är tilldelad

S

Admin-chippen ska visa **"Ny"** för ärenden utan tilldelad handläggare i stället för "Behandlas"/manuell granskning. Statusbaserad + tilldelnings-medveten etikett.

I2

### Redigerbar "Motivering" i beslutsmallen

M · designbeslut Påbörjad · pausad

Hela motiveringen ska kunna redigeras (förifylld standardtext, en enda "Motivering"-rubrik, obligatorisk, ingen separat "Beslutstext"). Kräver att mallen renderar motiveringen från en parameter.

Teknisk not **Arkitektonisk gaffel:** mallen i repot via `render/direct` vs uppdatera den delade Templating-servern — beslut krävs innan bygge.

I3

### Sök/filter i admin-ärendelistan

M

Sökfält + filter, bl.a. per **"modul"/ärendetyp**. Knyter an till R2 och Ö2.

I4

### Validera fastighetsbeteckning mot Lantmäteriet

L · utredning

Kontrollera att fastigheten ligger i rätt distrikt (Ånge/Timrå/Sundsvall); annars felmeddelande "fastigheten ligger i fel område". Utred om Lantmäteri-API finns via WSO2.

I5

### Giltighetstid på beslut + notifiering

M · utredning

Läs giltighetsdatum (`egensotning-details.validFrom/validUntil`) och notifiera medborgaren när beslutet närmar sig utgång. Klargör regel (tillsvidare eller X år). Överlappar delvis R6.

I6

### Förtydliga redigering av fastighetsbeteckning

S

UI-hint i formuläret: användaren kan/ska ändra fastighetsbeteckningen om ansökan **inte** gäller den som hämtas från Citizen (folkbokföringsadressen). Knyter an till R4.

I7

### Revidera "uppdatera ärende"

S–M · regelklargörande

Skilj tydligt på **inskickat** vs **pågående** — vad får medborgaren ändra efter inskick (t.ex. lägga till/uppdatera bilaga vs ändra allt)?

Utredningsfrågor (Ö1)

## Att *klargöra* innan kod

- Ö1

  **En lista för alla ärendetyper?.** Ska egensotning, brandfarlig vara m.fl. ligga i samma admin-lista eller separeras? Styr R2 och I3.

---

## Retrospektiv

**Sida:** `/retrospektiv`

 Sprint avslutad

# Retro*spektiv*

Vad vi tar med oss från sprinten — korta post-it-lappar och längre skrivna reflektioner kring framgångsfaktorer, förbättringsområden och utfall.
Översikt

## Sprinten i siffror

14

Framgångs­lappar

8

Förbättrings­lappar

6

Utfalls­lappar

4

Skrivna reflektioner

Framgångsfaktorer

## Det som *fungerade*

Fjorton observationer från teamet om vad som bidrog till att sprinten gick bra. Gruppen pekade särskilt på team-dynamiken, avgränsningen av processen och den tekniska förberedelsen.

Team & samarbete

Positivt team

Bra team med olika kompetenser och erfarenheter

Positiv inställning hos alla

Duktiga och pedagogiska systemutvecklare

Ger förståelse i process på båda sidor

Bra med verksamheten i samma rum

Process & avgränsning

Bra att vi började med en enklare process för att komma igång

Lagom långt (hade inte orkat längre)

Snabbt arbete

Ser snabbt resultat

Bra puls och fokus

Teknik & resultat

Bra prepp av backend och processmotor

Flödet för ärendehantering "fungerar"

WSO2-integration fungerar bra i Dokploy

Skrivna reflektioner

Att börja i liten skala och fokusera på en avgränsad process var ett bra angreppssätt. Att starta i större omfattning hade sannolikt blivit en alltför tung och komplex puckel att hantera initialt. Genom att börja med egensotning kunde vi som verksamhet få en känsla för vad som faktiskt är möjligt, utan att riskera att tappa kontrollen över omfattningen. Det gav oss också möjlighet att snabbt få fram en "färdig produkt" som gick att testa i praktiken, vilket skapade både motivation och tydlighet i projektet.

Arbetssättet med korta slag och ett nära samarbete med systemutvecklarna var en annan tydlig framgångsfaktor. Att kontinuerligt få se deras framsteg gjorde att vi kunde upptäcka och justera detaljer direkt, innan något hann byggas in för djupt. Detta arbetssätt minimerade risken för större fel och skapade en gemensam förståelse för både behov och lösningar.

Detta gjorde även att man fick en känsla att fortsätta på detta arbetssätt — det vill säga steg för steg. Nästa gång kan vi kanske testa brandfarlig vara. Därefter explosiv vara, därefter tillsyn och så vidare. Och hela tiden bygga på en tydlig dashboard. Ett sådant arbetssätt kommer även minimera risken att vi byter system och de upplevs som kaos för handläggare — här skulle processen ske gradvis och med deras hjälp.

Förbättringsområden

## Det vi vill *göra annorlunda*

Åtta observationer från teamet om vad som kunde gått bättre. Gruppen pekade särskilt på förberedelsearbetet innan sprinten — och risken att fastna i detaljer under själva sprinten.

Förberedelse innan sprinten

Förbereda grundplåt bättre. Preppa auth-flödet

Skulle haft AI-resurs säkrad

Mer klart innan

Hade vi kunnat leverera underlag tydligare?

Ta med bra grejer från andra system

Mer tekniska delar ska vara förberedda innan

Under sprinten

Lite fastna i onödiga detaljer

Involvera beställare/stakeholder mer i kod-session

Skrivna reflektioner

I grunden är arbetssättet väldigt bra, och betydligt bättre än det som ofta sker med större glapp mellan verksamhet och utvecklare. Men en lärdom skulle kunna vara att vi som verksamhet behöver bli bättre på att veta **när vi behöver vara med i rummet och när systemutvecklarna behöver arbetsro**. Det handlar både om att ge dem möjlighet att fokusera, men också om att vår ordinarie verksamhet ska kunna fortsätta utan onödiga avbrott.

Vid längre utvecklingspass hade det sannolikt varit mer effektivt att vi arbetade i kontorsutrymmet utanför, och att systemutvecklarna eller projektledaren kallade in oss när de behövde vår input eller ville visa något på en större, centrerad skärm. Det hade skapat en bättre balans mellan tillgänglighet och effektivitet.

Utfall

## Hur det *blev*

Sex observationer om resultatet av sprinten — hur långt vi kom, hur produkten ser ut och hur arbetssättet upplevdes.

Positiva omdömen

Mycket nöjd med arbetssättet

Produkten ser väldigt bra ut, nöjd!

Imponerande mycket gjort på två dagar

Förväntningar mot utfall

Ungefär som förväntat hur långt vi hann

Hade trott att vi skulle hunnit längre

Förväntat lite mer användarvänligt system

Skrivna reflektioner

Vi är positivt överraskade över hur långt vi faktiskt hann. Trots att AI-motorn och vissa detaljer ännu inte är helt färdiga känns vägen dit inte särskilt lång. Det innebär att vi inom en relativt snar framtid kan börja testa lösningen i skarpt läge och utvärdera vad den faktiskt klarar av — och därmed sparar oss tid och resurser.

Det öppnar också för möjligheten att ta fram ännu bättre statistik över hur mycket tid som frigörs i handläggningen av egensotningar, vilket i sin tur kan stärka både verksamhetsutvecklingen och eventuellt ge incitament för fortsatt utveckling av nytt ärendehanteringssystem.

---

## Principer

**Sida:** `/principer`

 Principer

# Bärande *principer*

Sex principer som ligger till grund för hur vi arbetar tillsammans under de två dagarna, plus avstämningens dagliga rytm.
🎯

#### Ägarskap

Förstå varför, inte bara vad. Ta ansvar utan att vänta på instruktioner.

💬

#### Kommunikation

Prata direkt. Ge feedback omedelbart. Tystnad är det största hindret.

⏱

#### Tempo

Varje timme räknas. Agera med tillräckligt bra information — inte perfekt.

🔄

#### Omfamna förändring

Ändringar är bevis på att processen fungerar, inte på dålig planering.

👥

#### Teamet framför individen

Är du klar men en kollega fastnat? Hjälp kollegan.

🤖

#### AI-accelererat

Använd AI aktivt i kodning, modellering och dokumentation — hela tiden.

"Allt kokar ner till en sak: vi är här för att tillsammans lösa ett verkligt problem på kortast möjliga tid."

Daglig rytm

## Avstämningens struktur — varje dag

01

#### Genomgång av gårdagen

Vad är klart, vad pågår, var står vi i förhållande till dagens mål?

02

#### Demo av ny funktionalitet

Om något nytt levererats — visa det. Även halvfärdigt. Det är poängen.

03

#### Frågor, hinder och synk

Öppen dialog. Lyft blockeringar direkt. Vänta inte till imorgon.

---

## Deltagare

**Sida:** `/deltagare`

 Teamet

# Deltagare

Rollerna från Sundsvalls kommun, Räddningstjänsten Medelpad och Jämtlands räddningstjänst som genomförde sprinten tillsammans.

- Enhetschef, MRF
- Avdelningschef, MRF
- Handläggare, Jämtlands räddningstjänst
- Systemutvecklare, Sundsvalls kommun
- Systemutvecklare, Sundsvalls kommun
- Chefsarkitekt, Sundsvalls kommun
- IT-strateg, Sundsvalls kommun

---

## Demo-översikt

**Sida:** `/demo`

 Demo

# Demo — *välj scenario*

Tre fristående demoflöden — välj testperson och ladda ner guide och tillhörande bilagor.
Demon består av tre fristående flöden. Varje testperson har sin egen guide och sina egna bilagor — välj det scenario du vill gå igenom.

Demo-URL (medborgare)

[rtj.sundsvall.dev](https://rtj.sundsvall.dev/)

Demo-URL (handläggare)

[rtj.sundsvall.dev/admin](https://rtj.sundsvall.dev/admin)

Välj scenario

## Tre fristående *flöden*

[Medborgare

### Karin Boström

Happy-path: komplett ansökan med godkänd brandskyddskontroll och utbildningsintyg — leder till automatiskt godkännande.

Öppna Karins demo →](https://sprint-egen-sotning-app.lovable.app/demo/karin)[Medborgare

### Anna Sundberg

Manuell hantering: ansökan med problematiska dokument (BSK med anmärkning, fel utbildningstyp, fel namn) — kräver handläggare.

Öppna Annas demo →](https://sprint-egen-sotning-app.lovable.app/demo/anna)[Handläggare

### Handläggargränssnittet

Logga in i admin, hitta inkomna ärenden, tilldela dig själv och fatta beslut.

Öppna handläggardemon →](https://sprint-egen-sotning-app.lovable.app/demo/handlaggare)

---

## Demo – Karin Boström

**Sida:** `/demo/karin`

 Demo · Medborgare

# Karin Boström — *happy-path*

Komplett ansökan med godkänd brandskyddskontroll och utbildningsintyg som leder till automatiskt godkännande.
Medborgare · Happy-path

## Karin Boström — *komplett ansökan*

Karin är fastighetsägare på Köpmangatan 5 och har alla papper i ordning. När hon skickar in sin ansökan om egensotning matchar bilagorna kraven och systemet kan fatta beslut automatiskt.

 [📄

Guide — Karins ansökan (PDF)

Samma steg som nedan, i nedladdningsbart format för utskrift eller offline-bruk.

Demoguide\_Karin\_Ansokan.pdf

Ladda ner](bilagor/Demoguide_Karin_Ansokan.pdf)

1

### Logga in på *Mina sidor*

För att logga in som medborgare, gå till demo-URL:

Demo-URL

<https://rtj.sundsvall.dev/>

Klicka på **"Logga in med BankID"**. En dialog öppnas där du kan välja en testanvändare — för att demon ska fungera ihop med våra exempelfiler, välj **Karin Boström**.

Användare Karin Boström

Lösenord password

Övriga testanvändare (Anna Sundberg, Erik Lindqvist) finns för att kunna testa flera samtidiga ärenden. För Karin-flödet håller vi oss till Karin.

#### Bekanta dig med gränssnittet

Du landar på **"Din översikt"** med två snabbknappar: *Ny ansökan om egensotning* och *Mina ärenden*. I sidomenyn (de tre strecken) finns: Översikt, Ny ansökan, Mina ärenden och Mina beslut.

2

### Välj att skapa *ett nytt ärende*

Välj **"Skapa nytt ärende"** och därefter **"Ansökan om egen sotning"**. Du kan också utforska tidigare ärenden för att se hur historiken visas.

3

### Fyll i *ansökningsformuläret*

Använd uppgifterna nedan — samma fiktiva person och fastighet som i bilagorna, så att AI-valideringen känner igen att dokumenten matchar sökanden.

| Fält | Värde |
| --- | --- |
| Personuppgifter | |
| Förnamn | Karin |
| Efternamn | Boström |
| E-post | Din egen e-postadress (för beslut och kommunikation) |
| Telefon | 070-123 45 67 |
| Gatuadress | Köpmangatan 5 |
| Postnummer | 861 33 |
| Ort | TIMRÅ |
| Uppgifter om sotningsobjekten | |
| Fastighetsbeteckning | TIMRÅ BÖLE 1:10 |
| Äganderätt | Kryssa i "Jag äger fastigheten" |
| Sotningsobjekt 1 | |
| Typ | Braskamin |
| Fabrikat | Valfritt — t.ex. Contura |
| Tillverkningsår | Valfritt — t.ex. 2015 |
| Bränsleslag | Valfritt — t.ex. Ved |
| Bränslemängd/år | Valfritt — t.ex. 3 m³ |
| Sotningsintervall | Valfritt — t.ex. 156 veckor |

Tips: Uppgifterna i sotningsobjektet kommer från brandskyddskontrollen på Köpmangatan 5. Öppna gärna `BSK_Kopmangatan_5.pdf` bredvid och kolla att uppgifterna stämmer.

4

### Bifoga *två dokument*

Två dokument krävs: en brandskyddskontroll (BSK) och ett utbildningsintyg. För Karin är båda godkända och utan anmärkningar — det är därför vi använder hennes profil för att demonstrera **automatiskt godkännande**.

- 📄

  BSK\_Kopmangatan\_5.pdf

  Ladda upp under Brandskyddskontroll (BSK)

  [Ladda ner](bilagor/BSK_Kopmangatan_5.pdf)
- 📄

  Kursintyg\_Bostrom.pdf

  Ladda upp under Utbildningsintyg

  [Ladda ner](bilagor/Kursintyg_Bostrom.pdf)

Vill du istället testa manuell hantering med problematiska dokument? Logga ut och välj Anna Sundbergs flöde.

5

### Skicka in *ansökan*

När fälten är ifyllda och båda dokumenten uppladdade, klicka på **"Skicka ansökan"**.

Vad händer nu?

AI-stödet granskar dokumenten. Eftersom Karins dokument är godkända får ärendet ett **automatiskt godkännande** och en bekräftelse skickas till din angivna e-post. Processen fattar inga automatiska avslag — för att se manuell handläggning, använd Annas flöde.

 [← Tillbaka Demo-översikten](https://sprint-egen-sotning-app.lovable.app/demo)  [Nästa scenario → Anna Sundberg · manuell hantering](https://sprint-egen-sotning-app.lovable.app/demo/anna)

---

## Demo – Anna Sundberg

**Sida:** `/demo/anna`

 Demo · Medborgare

# Anna Sundberg — *manuell hantering*

Ansökan med problematiska bilagor som måste hanteras manuellt av handläggare.
Medborgare · Manuell hantering

## Anna Sundberg — *problematiska bilagor*

Anna är fastighetsägare på Storgatan 1 men hennes papper är inte i ordning. Brandskyddskontrollen har anmärkningar, ett utbildningsintyg är av fel typ och ett annat är utfärdat till någon annan. Ansökan måste hanteras manuellt av en handläggare.

 [📄

Guide — Annas ansökan (PDF)

Samma steg som nedan, i nedladdningsbart format för utskrift eller offline-bruk.

Demoguide\_Anna\_Ansokan.pdf

Ladda ner](bilagor/Demoguide_Anna_Ansokan.pdf)

1

### Logga in på *Mina sidor*

För att logga in som medborgare, gå till demo-URL:

Demo-URL

<https://rtj.sundsvall.dev/>

Klicka på **"Logga in med BankID"**. En dialog öppnas där du kan välja en testanvändare — välj **Anna Sundberg** för detta flöde.

Användare Anna Sundberg

Lösenord password

Övriga testanvändare (Karin Boström, Erik Lindqvist) finns för att kunna testa flera samtidiga ärenden. För Anna-flödet håller vi oss till Anna.

#### Bekanta dig med gränssnittet

Du landar på **"Din översikt"** med två snabbknappar: *Ny ansökan om egensotning* och *Mina ärenden*. I sidomenyn finns: Översikt, Ny ansökan, Mina ärenden och Mina beslut.

2

### Välj att skapa *ett nytt ärende*

Välj **"Skapa nytt ärende"** och därefter **"Ansökan om egen sotning"**.

3

### Fyll i *ansökningsformuläret*

Använd uppgifterna nedan — samma fiktiva person och fastighet som i Annas bilagor.

| Fält | Värde |
| --- | --- |
| Personuppgifter | |
| Förnamn | Anna |
| Efternamn | Sundberg |
| E-post | Din egen e-postadress (för beslut och kommunikation) |
| Telefon | 070-123 45 67 |
| Gatuadress | Storgatan 1 |
| Postnummer | 852 30 |
| Ort | SUNDSVALL |
| Uppgifter om sotningsobjekten | |
| Fastighetsbeteckning | SUNDSVALL STENSTADEN 1:23 |
| Äganderätt | Kryssa i "Jag äger fastigheten" |
| Sotningsobjekt 1 | |
| Typ | Braskamin |
| Fabrikat | Valfritt — t.ex. Contura |
| Tillverkningsår | Valfritt — t.ex. 2015 |
| Bränsleslag | Valfritt — t.ex. Ved |
| Bränslemängd/år | Valfritt — t.ex. 3 m³ |
| Sotningsintervall | Valfritt — t.ex. 156 veckor |

4

### Bifoga *två dokument*

Två dokument krävs: en brandskyddskontroll (BSK) och ett utbildningsintyg. För Anna är dokumenten avsiktligt problematiska — AI-stödet identifierar avvikelser och ärendet går vidare till **manuell handläggning** istället för automatiskt godkännande.

#### Bifoga BSK med anmärkning

- 📄

  BSK\_Storgatan\_1\_Anmarkning.pdf

  Ladda upp under Brandskyddskontroll (BSK) — innehåller två anmärkningar (sotbeläggning och skorstenshuv)

  [Ladda ner](bilagor/BSK_Storgatan_1_Anmarkning.pdf)

#### Välj ett av dessa kursintyg

Båda alternativen är problematiska på olika sätt och leder till manuell hantering — välj det du tycker är mest intressant att demonstrera.

Alternativ A — Fel utbildningstyp

Kursintyget gäller "Heta Arbeten" istället för "Egensotning". AI-stödet bör identifiera att utbildningstypen inte matchar kravet.

- 📄

  Kursintyg\_FelUtbildning\_Sundberg.pdf

  Utbildningsbevis avser inte egensotning

  [Ladda ner](bilagor/Kursintyg_FelUtbildning_Sundberg.pdf)

Alternativ B — Fel person

Kursintyget gäller Johan Lennart Pettersson — inte sökanden Anna Sundberg. AI-stödet bör identifiera att namnet inte matchar sökanden.

- 📄

  Kursintyg\_FelNamn.pdf

  Utbildningsbevis är utfärdat till annan person

  [Ladda ner](bilagor/Kursintyg_FelNamn.pdf)

5

### Skicka in *ansökan*

När fälten är ifyllda och dokumenten uppladdade, klicka på **"Skicka ansökan"**.

Vad händer nu?

AI-stödet identifierar avvikelserna i underlaget. Processen fattar inga automatiska avslag — istället går ärendet vidare till **manuell handläggning**. Följ handläggar-guiden för att se hur ärendet tas emot, granskas och beslutas.

 [← Föregående Karin Boström · happy-path](https://sprint-egen-sotning-app.lovable.app/demo/karin)  [Nästa scenario → Handläggargränssnittet](https://sprint-egen-sotning-app.lovable.app/demo/handlaggare)

---

## Demo – Handläggning

**Sida:** `/demo/handlaggare`

 Demo · Handläggare

# Handläggargränssnittet

Logga in i admin, hitta inkomna ärenden, tilldela dig själv och fatta beslut.
Handläggare

## Handläggargränssnittet — *granska och besluta*

Som handläggare loggar du in i admin-gränssnittet och går igenom inkomna ärenden, tilldelar dig själv och fattar beslut. Guiden förutsätter att du först gjort en ansökan som medborgare — annars finns inget ärende att handlägga. Den fungerar oavsett vilken testanvändare du valt i Del 1.

 [📄

Guide — Handläggning (PDF)

Samma steg som nedan, i nedladdningsbart format för utskrift eller offline-bruk.

Demoguide\_Handlaggning.pdf

Ladda ner](bilagor/Demoguide_Handlaggning.pdf)

6

### Logga in i *handläggargränssnittet*

Öppna en ny webbläsarflik och gå till handläggargränssnittets URL:

Handläggar-URL

<https://rtj.sundsvall.dev/admin>

Klicka på **"Logga in med Test SSO"**. En dialog öppnas där du kan välja en testanvändare. Välj **Tilda Chef (admin)** för denna demo — den har full behörighet att hantera och besluta i ärenden.

Användare Tilda Chef (admin)

Lösenord password

Övriga testanvändare finns för att demonstrera olika behörighetsnivåer: **Hampus Handläggare (editor)** har också full behörighet, medan **Vera Läsare (viewer)** bara kan se ärenden utan att fatta beslut. För denna guide håller vi oss till Tilda.

7

### Översikt över *verksamheten*

Första vyn är en statistiksida med en överblick över egensotningsärendena.

| Nyckeltal | Beskrivning |
| --- | --- |
| Totalt | Hur många ärenden som inkommit totalt. |
| I kö (otilldelade) | Ärenden som ännu inte tilldelats någon handläggare. |
| Beslutade | Ärenden där beslut är fattat — godkänt eller avslag. |
| Snitt handläggningstid | Genomsnittlig tid från inkommen ansökan till fattat beslut. |

På sidan finns också två diagram: **Ärenden per status** och **Ärenden per handläggare**. Du kan filtrera statistiken på *Allt*, *30 dagar* eller *12 mån* i övre högra hörnet.

Gör så här

Klicka på den röda knappen **"Visa inkomna ärenden"** för att gå vidare till ärendelistan.

8

### Hitta din *ansökan* i listan

Du kommer till en lista över **Inkomna ärenden**. Här ser du alla ärenden med ärendenummer, titel, status, sökandes e-post och inkommet datum. Längst upp finns en **filterfunktion** där du kan söka eller filtrera på datumintervall.

Gör så här

Leta upp den ansökan du själv just skickat in — den ska ha status **"Ny"** och din egen e-postadress som sökande. Klicka på ärenderaden för att öppna ärendet.

9

### Granska och *tilldela* ärendet till dig själv

Nu ser du hela ärendet med all information samlad:

- **Översikt** — sökandens namn, e-post, fastighetsbeteckning och adress.
- **Sotningsobjekt** — typ, fabrikat, bränsleslag, sotningsintervall.
- **Händelselogg** — statusändringar (t.ex. Inskickad → Behandlas).
- **Intressenter** — sökanden med kontaktuppgifter.
- **Bilagor** — utbildningsintyg och brandskyddskontroll, möjliga att ladda ner och granska.

Ärendet har just nu status **"Ny"** och ligger under **"Behandlas"** i handläggningsprocessen i höger sidopanel.

Gör så här

Klicka på knappen **"Tilldela mig själv"** i sidopanelen till höger. Statusen ändras till **"Pågående"** och du blir registrerad som ansvarig handläggare.

10

### Fatta beslut — *godkänn ansökan*

När du tagit över ärendet visas två knappar längst ned: **Godkänn** (grön) och **Avslå** (röd). En info-ruta bekräftar att du tilldelats som handläggare.

Klicka på **"Godkänn"**. En förhandsgranskning av beslutet öppnas — det är beslutsdokumentet som kommer att skickas till sökanden.

#### Beslutsdokumentet innehåller

|  |  |
| --- | --- |
| Beslutsdatum | Dagens datum. |
| Ärendenummer + beslutsid | Unika referenser för spårbarhet. |
| Sökande + fastighet | Sökandens namn, fastighetsbeteckning och adress. |
| Beslutet | "Ansökan om egensotning beviljas." |
| Sotningsobjekt som omfattas | Tabell över de objekt beslutet gäller. |
| Motivering | Räddningstjänstens bedömning av att sökanden har tillräcklig kunskap. |
| Villkor | När medgivandet gäller, dokumentationskrav och ägarbytes-klausul. |
| Lagstöd | 3 kap. 4 § andra stycket lagen (2003:778) om skydd mot olyckor (LSO). |
| Hur du överklagar | Information om överklagandeprocessen till Länsstyrelsen. |

Gör så här

Granska beslutet. Om du vill ändra något, klicka på **"Redigera"**. När du är nöjd, klicka på den gröna knappen **"Godkänn"** nederst till höger för att fatta beslutet.

11

### Ärendet är *beslutat*

När du klickat Godkänn:

- Ärendets status ändras till **"Beslutad"**.
- Handläggningsprocessen visar nu fyra avklarade steg: Inskickad, Behandlas, Pågående, Beslutad.
- Beslutet kan laddas ner som PDF och visas inbäddat i ärendevyn.
- Ett meddelande **skickas automatiskt till sökandens e-post** med information om att beslutet finns att se på Mina sidor.

Beslutet har också tilldelats ett **giltighetsdatum** (t.ex. 2026-06-10 till 2032-09-01). Tidsbegränsningen är byggd som en timer i processmotorn — när giltigheten närmar sig sitt slut kan systemet automatiskt skicka en påminnelse om förlängning.

12

### Återgå till *Mina sidor* för att se beslutet · valfritt

Vill du se hur beslutet ser ut från medborgarens perspektiv? Då gör du så här:

- **A.** Logga ut från handläggargränssnittet — klicka på person-ikonen uppe till höger och välj **"Logga ut"**.
- **B.** Stäng webbläsarfönstret helt innan du loggar in som medborgare igen.
- **C.** Gå tillbaka till [rtj.sundsvall.dev](https://rtj.sundsvall.dev/) och logga in som **Karin Boström** (eller den testanvändare du använde).
- **D.** Öppna **"Mina beslut"** i sidomenyn. Där ser du en lista över fattade beslut med ärendenummer, titel, status, datum och giltighet. Klicka på **"Visa"** eller **"Ladda ner"** för att se beslutsdokumentet.

Klart!

Du har nu sett hela kedjan: medborgarens ansökan → handläggarens granskning → beslut → medborgarens bekräftelse. Detta är processen vi vill automatisera och förenkla — och som du sett finns redan grundflödet på plats.

 [← Föregående Anna Sundberg · manuell hantering](https://sprint-egen-sotning-app.lovable.app/demo/anna)  [Avsluta → Tillbaka till demo-översikten](https://sprint-egen-sotning-app.lovable.app/demo)