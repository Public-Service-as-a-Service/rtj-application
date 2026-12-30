# Räddningstjänsten

> **Under utveckling.** Det här är inte bara en prototyp, utan en lösning som byggs vidare på. Den förändras
> kontinuerligt: funktioner, texter och data kan ändras eller försvinna utan förvarning. Ibland kan den vara trasig.

En gemensam tjänst för räddningstjänstens ansökningar, tillstånd och tillsyn. Verksamheten provar den medan den byggs.
Verksamheten går bara in på en adress. Startsidan leder till **Mina sidor** och **Handläggarstödet**.
All data är påhittad. Läs `docs/BESLUT.md` och `docs/PLAN.md` för bakgrund och byggordning.
Läs [AGENTS.md](AGENTS.md) innan du ändrar något. Reglerna gäller både människor och AI-verktyg.

Lösningen bygger på koden från sprinten om egen sotning (juni 2026):
`api-service-rtj-management` (ärendetjänsten) och `web-app-raddningstjansten` (Mina sidor och handläggarvyn).
Processmotorn och processmodelleraren är kopior av Sundsvalls `api-service-operaton` och `web-app-operaton-modeler`.

## Innehåll

| Mapp | Vad det är |
|---|---|
| `proxy/` | Ingången. Lösenord på allt (`SITE_PASSWORD`) och vidare till frontend |
| `web/frontend/` | Startsidan, Mina sidor och handläggarstödet (React) |
| `web/backend/` | BFF:n mellan webben och ärendetjänsten (Express) |
| `rtj-management/` | Ärendetjänsten (Java). Profilen `utveckling` pekar alla anrop till `mockgw`, utom Eneo. Skapar även beslut och brev som PDF, från [mallarna](docs/MALLAR.md) i `src/main/resources/documents` |
| `forbund/` | Inställningarna som skiljer förbunden åt, [en fil per förbund](docs/FORBUND.md). Så [sätter du upp ett nytt förbund](docs/NYTT-FORBUND.md) |
| `mockgw/` | Gateway med påhittade svar i stället för WSO2, Citizen, Employee, Messaging och Lantmäteriet. Kan även simulera Eneo ([så här](docs/MILJOER.md)). Skickar processerna vidare till `operaton/` |
| `operaton/` | Processmotorn Operaton med räddningstjänstens processmodeller och workers (Java). I utvecklingsmiljön körs egen sotning, brandfarlig vara och explosiv vara här, med [simulerade kopplingar](docs/MILJOER.md#simulerade-kopplingar-till-andra-system) till andra system |
| `operaton-modeler/` | Webbapp för att rita och publicera processmodeller till Operaton. Ingår inte i utvecklingsmiljöns Compose-tjänst |
| `docs/` | Beslut, byggplan och [miljöerna](docs/MILJOER.md) utveckling, test och produktion. Verksamhetens kravdokument finns i [`docs/krav/`](docs/krav/README.md), med avstegen från dem |

## Sätta upp i Dokploy (görs en gång)

1. Lägg filerna i ditt privata repo (se *Ladda upp* nedan).
2. Dokploy: ditt Project, **Create Service → Compose**. Välj repot, branch `main`, Compose Path `./docker-compose.yml`. Stäng av **Autodeploy**.
3. Fliken **Environment**: klistra in `.env.example` och fyll i värdena.
4. Fliken **Domains**: lägg till adressen i `PUBLIC_URL` på tjänsten **rtjp-proxy**, port **80**, med HTTPS. Startsidans domän pekas på **rtjp-info**, port **80**. Deploya igen när en domän har ändrats.
5. **Deploy.** Första bygget tar en stund, eftersom ärendetjänsten byggs med Maven.

## Prova efter deploy (steg 1)

1. Öppna adressen i ett privat fönster. Du ska få en lösenordsruta (användare `prototyp`).
2. Startsidan visas med två kort.
3. **Mina sidor:** logga in som Karin Boström. Ansök om egen sotning med Karins demodokument. Ansökan ska godkännas automatiskt.
4. **Mina sidor:** logga in som Anna Sundberg och ansök med dokumentet som har anmärkning. Ansökan ska gå till manuell granskning.
5. **Handläggarstöd:** logga in som Tilda Chef med Test SSO. Annas ärende ska finnas i listan, och ett beslut ska gå att fatta med beslut som PDF.

## Om något inte fungerar

- **Loggar:** Dokploy → tjänsten → **Logs**. Börja med `rtj-management`, sedan `bff`, `mockgw` och `rtjp-operaton`. Svarar det "Processmotorn svarar inte" har motorn inte startat klart än, det tar någon minut efter en deploy.
- **`mockgw`** loggar varje anrop den svarar på som `[STUBB ...]`, och anrop utan stubb som `[SAKNAS]`. Skicka `[SAKNAS]`-raderna, så läggs stubbar till.
- **Bygget av `rtj-management` stoppar:** skicka de sista raderna ur bygget.

## Börja om

Allt sparas i databasen tills du nollställer. **Fresh Volumes** i Dokploy och sedan **Deploy** tömmer databasen.

## Ladda upp

Repot har cirka 430 filer. GitHubs webbuppladdning tar högst 100 filer åt gången.
- **Första gången, enklast:** GitHub Desktop. Klona det tomma repot, packa upp zip-filen i mappen, gör en commit och tryck **Push**.
- **På webben:** ladda upp i omgångar om högst 100 filer, en mapp i taget (`rtj-management/src/main/java` är störst). Kontrollera att `.gitignore` och `rtj-management/.dockerignore` följde med, eftersom filer som börjar med punkt hoppas över av vissa datorer.

Senare ändringar är små och laddas upp mapp för mapp, med en lista över vilka filer som ska bytas.

## Licens

MIT, se [LICENSE](LICENSE).
