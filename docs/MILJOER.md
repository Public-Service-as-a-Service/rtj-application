# Miljöer

| | Utveckling | Test | Produktion |
|---|---|---|---|
| Fil i Dokploy | `docker-compose.yml` | `docker-compose.drift.yml` | `docker-compose.drift.yml` |
| Miljön anges med | står i filen | `MILJO=test` | `MILJO=produktion` |
| E-post går till | `EPOST_OMDIRIGERAS_TILL` (måste anges) | `EPOST_OMDIRIGERAS_TILL` (måste anges) | riktiga mottagare |
| Externa tjänster | påhittade svar i `mockgw`, utom Eneo som är riktig | riktiga, testadresser | riktiga |
| Processmotorn | riktig för egen sotning, simulerad för övriga | egen motor (`OPERATON_URL`) | egen motor (`OPERATON_URL`) |
| Inloggning | välj person, inget lösenord | SAML, eller testpersoner med lösenord | SAML, och BankID via OneGate |
| Nollställa demodata | ja | nej | nej |
| Anläggningsregistret från början | påhittade anläggningar | tomt | tomt |
| Kontroll av dubbla ansökningar om egen sotning | av | på | på |

`MILJO` styr webbens backend. Ärendetjänsten och processmotorn har en Spring-profil med samma namn
(`SPRING_PROFILES_ACTIVE`): `utveckling`, `test` eller `produktion`. Test och produktion delar `application-drift.yml`.

## E-post

Ärendetjänsten, processmotorn och webbens backend byter mottagare precis innan e-posten skickas. Det gäller även adresser
som står i processmodellerna, som polisens i explosiv vara. Den tänkta mottagaren står i ämnesraden:
`[Till anna@example.se] Beslut i ditt ärende`.

- Utanför produktion startar tjänsterna inte om `EPOST_OMDIRIGERAS_TILL` är tom.
- I produktion startar de inte om den är satt, så att medborgarnas e-post inte hamnar fel i det tysta.
- SMS från processmotorn är spärrat utanför produktion, om inte `SMS_OMDIRIGERAS_TILL` är satt.

I utveckling loggas e-posten i `mockgw` men skickas inte. Fyll i `MESSAGING_URL`, `TOKEN_URL`, `CLIENT_KEY` och
`CLIENT_SECRET` för att få den till inkorgen. `mockgw` stoppar alla andra mottagare än `EPOST_OMDIRIGERAS_TILL`.

## Inloggningar vid omstart

Webbens backend sparar inloggningarna krypterade i `/data/sessioner` på volymen `rtjp-bff-data` (utveckling) eller `bff-data`
(test och produktion). De finns kvar efter en omstart eller ny deploy och tas bort när de har gått ut (20 minuter).
Inget behöver ställas in.

- Krypteringsnyckeln kommer från `SECRET_KEY`. Byts den loggas alla ut.
- Filerna fungerar för en instans av backend. Körs flera behövs Redis: sätt `SESSION_STORE=redis`, `REDIS_HOST` och vid behov
  `REDIS_PORT` och `REDIS_PASSWORD`. Tjänsten startar inte om Redis inte svarar. Redis ingår inte i compose-filerna, och
  anläggningsregistret, fakturorna och behörigheterna måste först flyttas från filerna på `/data`.
- Lokalt (utan `NODE_ENV=production`) sparas inloggningarna i minnet, om inte `SESSION_STORE=file` är satt.

## Processmotorn i utveckling

`rtjp-operaton` kör processen för egen sotning och har en egen databas, `rtjp-operaton-db`. Inget nytt behöver fyllas i:
databasen får samma lösenord som ärendetjänstens. Processmodellen läggs in när motorn startar, och bara om den har ändrats.

Ärendetjänsten anropar `mockgw`, som skickar egen sotning vidare till motorn och simulerar brandfarlig och explosiv vara.
Ärenden om egen sotning som startades före inkopplingen avslutas av simuleringen.

- Sätt `OPERATON_URL=simulerad` i Dokploy och deploya för att gå tillbaka till simuleringen. Den tar då över
  även de ärenden som väntar i motorn.
- Nollställs demodata ligger de borttagna ärendenas processer kvar i motorn. De stör inget.
- Motorns REST-gränssnitt (`/engine-rest`) och Cockpit saknar inloggning. Ge aldrig `rtjp-operaton` en egen domän.
- `NOTIS_HANDLAGGARE` (användarnamn med komma emellan) styr vilka som får notis när ett ärende behöver granskas. I test
  och produktion är listan tom om inget anges i motorns miljö (`INTEGRATION_RTJMANAGEMENT_CASEWORKERS`).

## Granskningen av bilagor i utveckling

Eneo granskar brandskyddskontrollen och utbildningsintyget i egen sotning på riktigt, med var sin assistent. Fyll i alla
`ENEO_*` i `.env.example`. Saknas något stoppar Dokploy driftsättningen och visar vilket. `ENEO_SPACE_ID` behövs inte i utveckling.

- Svarar inte Eneo, eller går svaret inte att tolka, går ärendet till manuell granskning. Handläggaren ser orsaken i
  ärendet, och den står i loggen för `rtjp-rtj`. Sådana fel stoppar alltså inte driftsättningen.
- Ärendetjänsten litar bara på certifikat från utfärdarna i dept44 och i `rtj-management/src/main/resources/truststore`.
  Står det `PKIX path building failed` i orsaken saknas utfärdaren till Eneos eller tokenadressens certifikat där.
- Vill du simulera granskningen, till exempel lokalt, sätt `ENEO_URL=http://rtjp-mockgw:8080/eneo`,
  `ENEO_TOKEN_URL=http://rtjp-mockgw:8080/token`, valfria UUID:n som assistenter och valfri text i övriga. Bilagor med
  "anmärkning" eller "fel" i filnamnet underkänns då, resten godkänns.

## Sätta upp test eller produktion

För ett nytt förbund, se [NYTT-FORBUND.md](NYTT-FORBUND.md).

1. Skapa en egen Compose-tjänst i Dokploy med Compose Path `./docker-compose.drift.yml`.
2. Klistra in `.env.drift.example` i fliken Environment och fyll i värdena. Obligatoriska värden är markerade med `:?` i filen. Dokploy visar vilket som saknas.
3. Peka domänen på tjänsten `frontend`, port 80.

`CHEF_GROUP` är AD-gruppen för chefer (flera skrivs med komma emellan). Chefen ser alla sakområden och sekretessmarkerade ärenden,
och styr behörigheter och register. Gruppen måste också finnas i `ADMIN_GROUP`, annars startar inte tjänsten.

`FORBUND` är namnet på förbundets fil i mappen `forbund`, till exempel `medelpad`. Webben, ärendetjänsten och processmotorn läser samma fil. Se [FORBUND.md](FORBUND.md).

Kommunkoden i anropen mellan tjänsterna är `vardkommun` i förbundets fil. `CITIZEN_URL` ska innehålla version och samma kod (`.../citizen/3.0/2281`), `MESSAGING_URL` bara version.

Med `COMPOSE_PROFILES=motor` startar filen även processmotorn, med processen för egen sotning. `OPERATON_URL` är då
`http://rtj-<MILJO>-operaton:8080`. Fler modeller anges med `PROCESSMODELLER`, till exempel `bpmn/egensotning.bpmn,bpmn/brandfarlig-vara.bpmn`.

Utan `COMPOSE_PROFILES` pekar `OPERATON_URL` på en motor som körs för sig, med samma miljö som profil. Den behöver `FORBUND` (samma värde som ovan), `RTJ_MANAGEMENT_URL`, `MESSAGING_URL`, `TOKEN_URL`, `CLIENT_KEY`, `CLIENT_SECRET`, `DB_HOST` och `DB_PASSWORD`.

Processmodelleraren skickar ingen e-post. Den har redan inställningar per miljö i `operaton-modeler/backend/.env.example.local`.
