# Beslut

Beslut som styr lösningen för Räddningstjänsten. I beslut före B9 kallas den prototypen. Nya beslut läggs till sist med datum.

## B1. Syfte (2026-11-17)

Prototypen visar hur räddningstjänstens behov kan lösas. Den är inte en workshop. Det som återanvänds och det som saknas presenteras för IT.

## B2. Lösningen är en fristående tjänst (2026-11-17)

Den riktiga lösningen byggs som en fristående tjänst och inte i SupportManagement, så att den kan användas av alla räddningstjänster i Sverige. Tjänster som redan finns återanvänds, men ärendehanteringen är egen. Prototypen är därför inte bunden till Drakens gränssnitt eller till faserna registrera, granska, utreda, besluta och följa upp.

## B3. Utgångspunkt: sprinten om egen sotning (2026-11-17)

Prototypen bygger vidare på koden från sprinten med Räddningstjänsten Medelpad (2–3 juni 2026): `api-service-rtj-management` och `web-app-raddningstjansten`. Ärendetjänsten har en modul per ärendetyp med egna tabeller, och har redan egen sotning, brandfarlig vara, explosiv vara, tillstånd och remiss.

## B4. Riktig kod, provad efter deploy (2026-11-17)

Det nya byggs som riktig kod i kopian av sprintens repon, i ett eget privat repo med en Compose-tjänst i Dokploy. Koden provas efter varje deploy. Verksamheten går bara in på en adress, med en startsida som leder till Mina sidor och Handläggarstödet.

## B5. Myndighetsbeslutet följer AoT:s modell (2026-11-17)

I Draken AoT ligger remiss, beslut, kontrollpunkter och protokoll inne i SupportManagement. Det finns ingen egen tjänst för dem. Prototypen bygger därför samma modell i ärendetjänsten: remissens status och bilagor, beslutets utfall, villkor, giltighetstid och lagrum, yttrandets fyra utfall och protokollets kontroll- och åtgärdspunkter. Då känns arbetet likadant för handläggare som använder båda, och remisser kan utbytas utan översättning. Fristående tjänster som redan finns återanvänds: Party Assets för tillstånd, Messaging, Party, Citizen, Operaton, Eneo och Billing Preprocessor. Templating används inte: mallarna är få, och ligger i ärendetjänsten (se [MALLAR.md](MALLAR.md)).

## B6. Processmotorn (2026-11-17)

I steg 1 till 4 simuleras processmotorn i `mockgw`: processer startas och tar emot meddelanden, men inga steg körs där. I steg 5 körs processmotorn på riktigt med en processmodell per ärendetyp. Det som är simulerat märks i prototypen.

Tillägg 2026-12-23: egen sotning körs i den riktiga processmotorn (`operaton/`). Brandfarlig och explosiv vara simuleras fortfarande, eftersom deras processmodeller väntar på meddelanden som webben inte skickar.

Tillägg 2026-12-30: även brandfarlig och explosiv vara körs i den riktiga processmotorn. Handläggaren styr i handläggarvyn och processen följer med. Kopplingarna till polisen, miljökontoren, övriga remissinstanser och NATEV är simulerade, se [MILJOER.md](MILJOER.md#simulerade-kopplingar-till-andra-system).

Tillägg 2026-12-30: tillståndsprocesserna följer räddningstjänstens riktlinje för LBE-tillstånd. Polisen underrättas när ansökan om explosiv vara kommer in, handläggaren ringer sökanden i stället för att processen mejlar, tiderna bevakas och ett återkallat tillstånd tas bort ur registren. DAEDALOS är också simulerat.

## B7. Det tidigare underlaget är kravkälla (2026-11-17)

Den tidigare AI-prototypen för Draken Räddningstjänsten och dess gapanalys (48 punkter) används som underlag för behoven. Ingen kod tas därifrån.

## B8. Påhittad data (2026-11-17)

Alla personer, företag, anläggningar och ärenden är påhittade. Personnumren har rätt kontrollsiffra men tillhör inga personer i demon. Testpersonerna från sprinten (Anna Sundberg och Karin Boström) återanvänds så att demon hänger ihop.

## B9. Under utveckling, inte bara en prototyp (2026-12-24)

Lösningen beskrivs som under utveckling, inte bara som en prototyp. Det ska framgå i README och i webbarna att den kontinuerligt förändras och att den ibland kan vara trasig. Etiketten Nytt i prototypen heter därför Nytt i tjänsten. Tekniska namn, som användaren `prototyp` i lösenordsrutan, ändras inte, eftersom driftsättningen och testarnas inloggning beror på dem.

## B10. Inga riktiga personuppgifter i repot (2026-12-24)

Repot ska kunna göras publikt. Namn på deltagare, privata e-postadresser och personnummer som kan tillhöra någon får därför inte finnas i filerna. Adressen som e-posten i utveckling går till anges i `EPOST_OMDIRIGERAS_TILL` och har inget standardvärde.

## B11. Avsteg från verksamhetens dokument dokumenteras (2026-12-30)

Ändringar i en process stäms alltid av mot verksamhetens dokument i [krav](krav/README.md). Alla avsteg dokumenteras i samma katalog. Regeln står i [AGENTS.md](../AGENTS.md), så att alla AI-verktyg följer den.

## B12. Meddelanden skickas på förbundets eget sätt (2026-12-30)

Bara Medelpad kan räkna med Sundsvalls meddelandetjänst. Därför skickar ärendetjänsten all e-post genom en modul där sättet är utbytbart: `messaging`, `smtp` eller, bara i utveckling, `simulerad`. Valet står i [förbundets fil](FORBUND.md), hemligheterna i driftmiljön. Webben och processmotorn skickar genom samma modul, så att spärren mot riktiga mottagare finns på ett ställe. Se [MILJOER.md](MILJOER.md#e-post). Digital post ingår inte.
