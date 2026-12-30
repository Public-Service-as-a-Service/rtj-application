# Avsteg från LBE-riktlinjen

Här står allt i tjänsten som skiljer sig från [Riktlinje och processbeskrivning LBE](Riktlinje_och_processbeskrivning_LBE_rev_2026.pdf)
(fastställd 2026-05-03). Reglerna för filen står i [AGENTS.md](../../AGENTS.md).

Första genomgången gjordes 2026-12-30 mot koden för brandfarlig vara, explosiv vara, tillsyn, anmälningar och
överklagande. Verksamheten har inte tagit ställning till avstegen. Där orsaken är "Inte byggt" finns inget beslut om att
tjänsten ska vara så.

## Ta ställning till först

De här kan ge ett felaktigt beslut.

| Nr | Avsnitt | Riktlinjen | Tjänsten | Orsak |
|---|---|---|---|---|
| 1 | 3.9.1 | Ett tillstånd för explosiv vara får aldrig gälla mer än 3 år (19 b § LBE) | Slutdatumet flyttas fram till nästa fasta datum även för explosiv vara. Ett tillstånd från 2026-03-02 gäller till 2029-06-01, alltså nästan tre månader för länge | De fasta datumen används för alla tillstånd. Skälet är okänt |
| 2 | 3.8.1, 3.9.1 | Vid en mindre ändring behåller tillståndet sitt tidigare slutdatum. Särskilda skäl kan ge kortare tid | Handläggaren kan inte ange slutdatum. Alla tillstånd får full tid, även när handläggaren har motiverat att tillsyn inte behövs med att tiden blir densamma | Inte byggt |
| 3 | 3.4.1, 3.9.3 | Föreståndare och deltagare för explosiv vara godkänns med stöd av polisens yttrande | Bifall går att besluta innan polisen har svarat. Beslutet om godkännande hänvisar ändå till yttrandet | Handläggaren väljer ordningen själv. Ingen spärr är byggd |
| 4 | 3.7, 3.8 | Beslut om tillstånd fattas när ansökan är fullständig | Bifall går att besluta utan att ansökan är markerad som fullständig. Då skickas inget mottagningsbevis | Som nr 3 |
| 5 | 3.6.3, 3.8.1 | Ett avslag ska innebära förbud mot hanteringen | Handläggaren kan välja avslag utan förbud | Båda utfallen finns att välja. Skälet är okänt |
| 6 | 3.9.2 | Villkor ska inte vara att lagar och föreskrifter följs | Den föreslagna villkorstexten för brandfarlig vara börjar med att cisternerna ska kontrolleras enligt gällande föreskrifter | Skälet är okänt |

## Kopplingar som är simulerade

Riktlinjen förutsätter att uppgifterna når andra myndigheter och system. Tjänsten gör stegen, men inget skickas. I test och
produktion nekas därför ansökningar om tillstånden tills vidare. Se [MILJOER.md](../MILJOER.md#simulerade-kopplingar-till-andra-system).

| Nr | Avsnitt | Gäller |
|---|---|---|
| 7 | 3.4.1, A.6 | Underrättelse till polisen och begäran om yttrande |
| 8 | 3.4, A.1–A.5 | Remiss till miljökontor, länsstyrelse, MCF och övriga |
| 9 | 3.10 | Registrering i NATEV, och borttagning när ett tillstånd återkallas |
| 10 | 3.13, bilaga C | Registrering i DAEDALOS, och borttagning när ett tillstånd återkallas |
| 11 | A.2 | Kopia av beslutet till miljökontoret i Timrå |
| 12 | 3.11.3 | Överlämnande av överklagande till länsstyrelsen |

## Tillstånd

| Nr | Avsnitt | Riktlinjen | Tjänsten | Orsak |
|---|---|---|---|---|
| 13 | 3.2 | Ansökan tas även emot på blankett | Handläggaren kan inte registrera en ansökan. Den måste göras på Mina sidor | Inte byggt |
| 14 | 3.3 | Ett ärende skapas i DAEDALOS när ansökan kommer in | DAEDALOS får uppgifter först när tillståndet är beviljat | Inte byggt |
| 15 | 3.4 | Sökanden upplyses om remissinstansernas synpunkter | Remissvaren visas bara för handläggaren, som får kontakta sökanden själv | Inte byggt |
| 16 | 3.4.1 | Yttrandet gäller de personer som ska prövas | Remissen till polisen skickas av processen utan bilagor och utan uppgift om personerna | Processen kan inte välja bilagor. Den riktiga kopplingen behöver hämta dem |
| 17 | 3.5 | Kompletteringar skickas vidare till remissinstansen när de kommer in | Handläggaren får skicka en ny remiss för hand | Inte byggt |
| 18 | 3.6 | Sökanden får återkoppling inom tre veckor om att ansökan är inkommen och handläggs | Sökanden får inget besked när ansökan kommer in. Processen påminner bara handläggaren om den första kontrollen | Inte byggt |
| 19 | 3.6.1 | Första kontakten om komplettering tas per telefon | Telefon är förvalt, men handläggaren kan välja e-post direkt | Handläggaren väljer själv |
| 20 | 3.6.2 | Föreläggandet anger ett sista datum för varje handling | Ett gemensamt sista datum för alla handlingar. Processen påminner inte när det har passerat, men det syns i ärendet | Inte byggt |
| 21 | 3.8.2 | Tillstånd för en ny anläggning har normalt villkor om avsyning | Villkoret är förvalt, men handläggaren kan ta bort det utan att ange skäl | Handläggaren väljer själv |
| 22 | 3.8.3 | Avsyningen kommuniceras med sökanden, och ärendet avslutas genom beslut om inga brister finns | Sökanden får bara besked vid allvarliga brister. Inget beslut om avslut skapas. Processen påminner inte om att avsyningen ska göras | Inte byggt |
| 23 | 3.9 | Beslutet anger typ av förvaring, och för explosiv vara typ av hantering | Beslutet saknar förvaring för brandfarlig vara och typ av hantering för explosiv vara. Uppgifterna finns i ansökan | Inte byggt |
| 24 | 3.9.1, 4.2.4 | Den som har ett tillstånd påminns i god tid, och minst en gång per år | Påminnelsen syns på Mina sidor sex månader före slutdatum. Inget skickas, så den som inte loggar in ser den inte | Inte byggt |
| 25 | 3.13 | Handläggaren kontrollerar verksamhetskortet i DAEDALOS när ärendet avslutas | Tjänsten påminner inte om kontrollen | Inte byggt |
| 26 | A.2, A.3 | Alla tillståndsärenden i Timrå och Ånge skickas på remiss till kommunen | Tjänsten föreslår remissen för brandfarlig vara, men inte för explosiv vara. Handläggaren skickar den, och beslut går att fatta utan | Kommunerna har olika urval, så processen skickar den inte själv. Varför explosiv vara saknas är okänt |
| 27 | A.3 | Ånge meddelar inom fem dagar om de vill yttra sig. Annars avstår de | Alla remisser bevakas i tre veckor | Inte byggt |

## Återkallelse, vite och överklagande

| Nr | Avsnitt | Riktlinjen | Tjänsten | Orsak |
|---|---|---|---|---|
| 28 | 3.11.1 | Godkännandet av en föreståndare eller deltagare kan återkallas | Det går bara genom en anmälan om ändrade personer, och beslutet blir då ett avslag och inte en återkallelse | Inte byggt |
| 29 | 3.11.2 | Vite för LBE beslutas enligt 25 § LBE | Tjänsteskrivelsen till direktionen hänvisar till lagen om skydd mot olyckor, även när tillsynen gäller LBE | Skälet är okänt |
| 30 | 3.11.2 | Vitet anges med ett belopp per åtgärd och person, och med delgivningssätt | Ett belopp för alla åtgärder. Delgivningssätt saknas | Inte byggt |

## Tillsyn

| Nr | Avsnitt | Riktlinjen | Tjänsten | Orsak |
|---|---|---|---|---|
| 31 | Bilaga B | Tillsynen har en egen process | Tillsynen sköts i handläggarvyn. Processmotorn bevakar inga tider i den | Inte byggt |
| 32 | Bilaga B | Verksamheten aviseras före platsbesöket | Besöket bokas i ärendet, men verksamheten får inget besked | Inte byggt |
| 33 | 3.8.1, bilaga B | Tjänsteanteckningen kommuniceras innan ärendet avgörs | Beslut går att fatta utan kommunicering | Ingen spärr är byggd |
| 34 | 4.2.3 | Har en annan kommun utfärdat tillståndet underrättas den om tillsynen (22 a § FBE) | Tjänsten har inget steg för det | Inte byggt |
| 35 | 4.2.4 | Tillstånd som har löpt ut följs upp varje år, och behovet av tillsyn bedöms | Listan över tillstånd visar vilka som löper ut, men bedömningen kan inte dokumenteras där | Inte byggt |

## Anmälningar

| Nr | Avsnitt | Riktlinjen | Tjänsten | Orsak |
|---|---|---|---|---|
| 36 | 5.1.1 | Anmälan om användning eller flyttbart förråd görs i en egen e-tjänst | Handläggaren registrerar anmälan på en anläggning som redan finns | Inte byggt |
| 37 | 5.1.1 | Beslutet att inleda tillsyn eller inte dokumenteras med motivering | Handläggaren kan starta en tillsyn från anmälan, men tjänsten frågar inte efter bedömningen | Inte byggt |
| 38 | 5.1.1 | Anmälan debiteras enligt taxa | Anmälningar går inte att fakturera | Inte byggt |
| 39 | 5.1.3 | Polisens yttrande inhämtas om alla personer på tillståndet när någon ny anmäls | Alla personer prövas om, men remissen till polisen går inte att skicka från anmälan | Inte byggt |
| 40 | 5.1.3 | Nya personer registreras i NATEV | Registreringen görs bara när tillståndet beviljas | Inte byggt |
| 41 | 5.1.1–5.1.3 | Anmälan registreras i DAEDALOS | Anmälan finns bara i tjänsten | Inte byggt |
