# AGENTS.md

Regler för alla som ändrar i det här repot, både människor och AI-verktyg. [README.md](README.md) beskriver mapparna
och `docs/` resten. För `operaton/` gäller även [operaton/AGENTS.md](operaton/AGENTS.md).

## Verksamhetens dokument styr processen

`docs/krav/` innehåller verksamhetens egna dokument: riktlinjen för tillstånd och tillsyn av brandfarliga och explosiva
varor (LBE) och processbeskrivningen för tillsyn enligt lagen om skydd mot olyckor (LSO). Tjänsten ska
följa dem. Alla avsteg ska vara dokumenterade i samma katalog.

När du ändrar en process:

1. Läs de avsnitt i dokumentet som ändringen berör, även processkartorna. De är bilder, så läs dem som bilder.
2. Jämför hela det ändrade flödet med dokumentet, inte bara raderna du ändrar.
3. Följ dokumentet. Går det inte, eller ber någon om något annat, skriv avsteget i dokumentets avstegsfil i samma pull
   request: vad dokumentet säger, vad tjänsten gör och varför. Hitta inte på ett skäl. Är det okänt, skriv det.
4. Ta bort avsteg som ändringen rättar.
5. Skriv i pull requesten vilka avsnitt du har jämfört med, och vilka avsteg som är nya, ändrade eller borttagna. Skriv
   det även när det inte finns några.

En process är mer än processmodellen. Regeln gäller allt som påverkar vad som görs, i vilken ordning, av vem, när och med
vilket besked:

- processmodellerna i `operaton/operaton-app/src/main/resources/bpmn/` och workers i `operaton/`
- handläggningen i `web/backend/src/controllers` och `web/backend/src/services`, och stegen i handläggarvyn
- regler, giltighetstider och mallar i `rtj-management/`
- remisser, giltighetstider och påminnelser i `forbund/`

Ändra aldrig i verksamhetens dokument. Kommer en ny version, gå igenom hela avstegsfilen mot den.

| Dokument | Avsteg |
|---|---|
| [Riktlinje och processbeskrivning LBE](docs/krav/Riktlinje_och_processbeskrivning_LBE_rev_2026.pdf) | [AVSTEG-LBE.md](docs/krav/AVSTEG-LBE.md) |
| [Processbeskrivning Tillsyn LSO](docs/krav/Processbeskrivning_LSO_uppdaterad_2026.pdf) | Inte jämförd med tjänsten än. Skapa `docs/krav/AVSTEG-LSO.md` vid det första avsteget |

## Repot är publikt

- Skriv aldrig in riktiga personuppgifter, privata adresser, lösenord eller nycklar. Det gäller även testdata, commits,
  pull requests och metadata i filer. Alla personer och ärenden är påhittade (B8 och B10 i [BESLUT.md](docs/BESLUT.md)).
- Hemligheter står i driftmiljön. `.env.example` och `.env.drift.example` visar bara vilka som behövs.

## Tjänsten delas av flera förbund

- Skriv aldrig in ett förbunds namn, kommuner, adresser, taxor eller tider i koden eller i en processmodell. De läses ur
  förbundets fil i `forbund/`, se [FORBUND.md](docs/FORBUND.md). En kontroll på GitHub stoppar brott mot regeln.
- Ett nytt fält ska finnas i alla filer i `forbund/` och beskrivas i FORBUND.md.

## Miljöer och säkerhet

- Utanför produktion får e-post och SMS aldrig nå riktiga mottagare. Kringgå inte `EPOST_OMDIRIGERAS_TILL` eller
  `SMS_OMDIRIGERAS_TILL`.
- Simulerade kopplingar får bara vara på i utveckling. I test och produktion ska steget stanna med ett fel, så att ingen
  tror att något är skickat.
- Anrop mellan tjänsterna kräver en egen nyckel per anropare. Öppna inga portar och lägg inga tjänster på nätet `default`.
- Allt detta beskrivs i [MILJOER.md](docs/MILJOER.md).

## Arbetssätt

- Skriv på svenska: texter i tjänsten, dokumentation, commits och pull requests. Dokumentationen i `operaton/` är på
  engelska.
- Arbeta i en gren och öppna en pull request mot `main`. Merga inte utan ett uttryckligt ja från den som ansvarar för repot.
- Uppdatera dokumentationen som ändringen berör i samma pull request. Beslut som styr lösningen läggs sist i
  [BESLUT.md](docs/BESLUT.md), med datum.
- Lösningsbilden på tjänstens startsida läses ur koden vid varje bygge. Blir kontrollen `lösningsbilden` röd har du ändrat något som bilden visar:
  uppdatera delen i `losningsbild/losningsbild.py`, både läget och texten. Ändrar du något som är `Manuell` där, uppdatera även datumet.
- Beskriv i pull requesten vad som är ändrat, vilka tester som är körda med resultat, och vad som måste kontrolleras före
  driftsättning, särskilt i processmotorn och `operaton/operaton-workers-rtjmanagement`. Skriv också vad som inte är provat.

## Tester

Kör testerna för det du har ändrat innan du öppnar en pull request. Alla körs också på GitHub.

| Del | Kommando |
|---|---|
| `rtj-management/`, `operaton/` | `mvn verify` (Java 25 och Docker) |
| `web/backend/`, `web/frontend/` | `yarn type-check` och `yarn test` |
| `mockgw/` | `npm test` |
| `losningsbild/` | `python3 -m unittest discover -s losningsbild` och `python3 losningsbild/losningsbild.py --kontrollera` |
| Uppgifter om förbund | `node .github/scripts/kontrollera-forbund.mjs` |

- Kör `mvn verify` i `rtj-management/` före varje pull request, utom när bara dokumentation är ändrad.
- Sänk aldrig kraven på testtäckning och undanta ingen kod från dem.
- Ett nytt test för en ändring eller rättning ska falla på den gamla koden.
- Hoppa inte över och stäng inte av tester eller kontroller för att få grönt.
