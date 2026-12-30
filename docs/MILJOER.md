# Miljöer

| | Utveckling | Test | Produktion |
|---|---|---|---|
| Fil i Dokploy | `docker-compose.yml` | `docker-compose.drift.yml` | `docker-compose.drift.yml` |
| Miljön anges med | står i filen | `MILJO=test` | `MILJO=produktion` |
| E-post går till | `EPOST_OMDIRIGERAS_TILL` (måste anges) | `EPOST_OMDIRIGERAS_TILL` (måste anges) | riktiga mottagare |
| Externa tjänster | påhittade svar i `mockgw`, utom Eneo som är riktig | riktiga, testadresser | riktiga |
| Processmotorn | riktig, med simulerade kopplingar till andra system | egen motor (`OPERATON_URL`) | egen motor (`OPERATON_URL`) |
| Inloggning | välj person, inget lösenord | SAML, eller testpersoner med lösenord | SAML, och BankID via OneGate |
| Nollställa demodata | ja | nej | nej |
| Anläggningsregistret från början | påhittade anläggningar | tomt | tomt |
| Kontroll av dubbla ansökningar om egen sotning | av | på | på |

`MILJO` styr webbens backend. Ärendetjänsten och processmotorn har en Spring-profil med samma namn
(`SPRING_PROFILES_ACTIVE`): `utveckling`, `test` eller `produktion`. Test och produktion delar `application-drift.yml`.

## E-post

All e-post skickas av ärendetjänsten. Webbens backend och processmotorn ber den skicka. Förbundets fil avgör hur, med fältet
`meddelanden`:

| Värde | Skickar genom | Behöver |
|---|---|---|
| `messaging` | Sundsvalls meddelandetjänst, via WSO2 | `MESSAGING_URL`, `TOKEN_URL`, `CLIENT_KEY` och `CLIENT_SECRET` |
| `smtp` | förbundets egen e-postserver | `SMTP_HOST`, och vid behov `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` och `SMTP_KRYPTERING` |
| `simulerad` | inget, raden skrivs bara i loggen | bara i utveckling |

Saknas något startar inte ärendetjänsten, och loggen visar `Meddelanden kan inte skickas med ...` och vad som saknas.
Avsändaren är alltid `namn` och `avsandare` i förbundets fil.

Ett nytt sätt att skicka läggs till som en klass som implementerar `Meddelandeadapter` i
`rtj-management/.../meddelanden/integration`. Webben, processmotorn och spärren nedan behöver inte ändras.

### Spärren mot riktiga mottagare

Ärendetjänsten byter mottagare precis innan e-posten skickas, oavsett sätt. Det gäller även adresser som står i
processmodellerna. Den tänkta mottagaren står i ämnesraden: `[Till anna@example.se] Beslut i ditt ärende`.

- Utanför produktion startar ärendetjänsten inte om `EPOST_OMDIRIGERAS_TILL` är tom.
- I produktion startar den inte om den är satt, så att medborgarnas e-post inte hamnar fel i det tysta.
- Tjänsten kan inte skicka SMS.

### Egen e-postserver

- `SMTP_KRYPTERING` är `starttls` (standard, port 587) eller `tls` (oftast port 465). `ingen` går bara i utveckling.
- `SMTP_USER` och `SMTP_PASSWORD` anges tillsammans, eller inte alls om servern tar emot utan inloggning.
- Servern måste tillåta att `avsandare` i förbundets fil skickar, annars nekas e-posten eller hamnar i skräpposten.
- Ärendetjänsten litar bara på certifikat från utfärdarna i dept44 och i `rtj-management/src/main/resources/truststore`.
  Står det `PKIX path building failed` i loggen saknas utfärdaren till e-postserverns certifikat där.

### E-post i utveckling

E-posten loggas i `mockgw` men skickas inte. Fyll i `MESSAGING_URL`, `TOKEN_URL`, `CLIENT_KEY` och
`CLIENT_SECRET` för att få den till inkorgen. `mockgw` stoppar alla andra mottagare än `EPOST_OMDIRIGERAS_TILL`.

Med `MEDDELANDEADAPTER` provas ett annat sätt än det i förbundets fil, till exempel `smtp` med `SMTP_*`. Även då går e-posten
bara till `EPOST_OMDIRIGERAS_TILL`. Variabeln läses bara i utveckling.

## Skyddet mellan tjänsterna

Tjänsterna i en installation pratar direkt med varandra, inte via WSO2. Två lager skyddar dem.

**Stängt nät.** Bara tjänsten med domänen nås utifrån. Compose-filerna har tre nät:

| Nät | Tjänster |
|---|---|
| `webb` | sidorna och webbens backend |
| `tjanster` | webbens backend, ärendetjänsten, processmotorn och i utveckling `mockgw` |
| `databaser` | databaserna, ärendetjänsten och processmotorn. Ingen väg till internet |

Dokploy kopplar tjänsten med domänen till sitt gemensamma nät och till `default`. Lägg därför aldrig något annat på `default`,
och öppna inga portar. Låt **Isolated Deployment** vara avstängt i Dokploy: det lägger alla tjänster på ett och samma nät.

**En egen nyckel per anropare.** Mottagaren svarar 401 på alla anrop utan rätt nyckel, även till `/engine-rest`, Cockpit, `/actuator` och `/api-docs`.

| Variabel | Anropare | Mottagare |
|---|---|---|
| `NYCKEL_WEBB` | webbens backend | ärendetjänsten |
| `NYCKEL_PROCESSMOTOR` | processmotorn | ärendetjänsten |
| `NYCKEL_ARENDETJANST` | ärendetjänsten | processmotorn |

- Skapa var och en med `openssl rand -hex 32`. Alla ska vara olika, och varje installation ska ha egna.
- Saknas en av dem, eller är den kortare än 32 tecken, startar inte tjänsterna.
- Byt en nyckel genom att ändra den i Dokploy och deploya. Under bytet nekas anrop en kort stund. Processmotorn försöker igen själv.
- Står det `Nekade ett anrop utan godkänd nyckel` eller `Refused a call without an accepted key` i loggen har anroparen fel nyckel.
- I utveckling står `mockgw` mellan ärendetjänsten och motorn och kan simulera processerna. Den har därför båda deras nycklar.
- Utanför det interna nätet måste adresserna börja med `https://`, annars startar inte tjänsterna. Det gäller `OPERATON_URL`,
  `RTJ_MANAGEMENT_URL` och `RTJ_MANAGEMENT_BASE_URL`.

Nycklarna visar vilken tjänst som anropar, inte vilken handläggare.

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

`rtjp-operaton` kör processerna för egen sotning, brandfarlig vara och explosiv vara. Den har en egen databas, `rtjp-operaton-db`. Inget nytt behöver fyllas i:
databasen får samma lösenord som ärendetjänstens. Processmodellerna läggs in när motorn startar, och bara om de har ändrats.

Ärendetjänsten anropar `mockgw`, som skickar anropen vidare till motorn. Ärenden som startades före inkopplingen avslutas av simuleringen i `mockgw`.

I tillstånden styr handläggaren i handläggarvyn, och processen följer med:

1. När en ansökan om explosiv vara kommer in underrättar processen polisen direkt och begär yttrande inom tre veckor.
2. Processen kontrollerar att ansökan är fullständig. Saknas något ber den handläggaren ringa sökanden. Sökanden får inget mejl från processen.
3. När handläggaren skickar en remiss skickar processen den till mottagarens system och skriver referensen i ärendets historik.
4. Processen påminner handläggaren när ett remissvar är försenat, när första kontrollen inte är klar efter tre veckor och två veckor innan beslutet senast ska fattas.
5. När tillståndet är beviljat registrerar processen det i DAEDALOS, och explosiv vara även i NATEV. Vill kommunen ha en kopia av beslutet skickas den (`kopiaAvBeslut` i [förbundets fil](FORBUND.md)).
6. Processen är kvar så länge tillståndet gäller. Återkallas det efter en avsyning eller tillsyn tas det bort ur registren.

Påminnelserna syns i ärendets historik och som notis till ärendets handläggare. Har ärendet ingen handläggare får alla i `NOTIS_HANDLAGGARE` notisen.

Beslut, tillstånd, dokument och e-post om beslutet skapas i handläggarvyn, inte i processen.

### Simulerade kopplingar till andra system

Motorn har ingen riktig koppling till de här systemen än. De svarar med en påhittad referens som börjar med `SIMULERAD-`, och inget skickas.

Referensen styr märkningen "Simulerad, inget har skickats" på remisserna i handläggarvyn. Får en mottagare en riktig koppling försvinner märkningen på nya remisser dit, utan att webben ändras. En riktig koppling får därför aldrig svara med en referens som börjar så. Samråd i tillsynen har ingen koppling alls och är alltid märkta.

| System | Namn i inställningen | Ämne i processmodellen | Används i |
| --- | --- | --- | --- |
| Polismyndigheten, yttrande | `polisen` | `polisen-request-statement` | båda |
| Miljökontoret, samråd | `miljokontoret` | `miljokontoret-request-consultation` | båda |
| Miljökontoret, kopia av beslutet | `miljokontoret` | `miljokontoret-send-decision` | båda |
| Övriga remissinstanser | `remissinstans` | `remissinstans-send-remiss` | båda |
| NATEV, tillståndsregistret | `natev` | `natev-register-permit`, `natev-remove-permit` | explosiv vara |
| DAEDALOS, tillståndets giltighet och omfattning | `daedalos` | `daedalos-register-permit`, `daedalos-remove-permit` | båda |

Så byts en simulerad koppling mot en riktig:

1. Skriv en worker för systemet med samma ämne, samma indata och samma utdata (`referens` och `datum`).
2. Ta bort den simulerade workern i `operaton/operaton-workers-simulated`.
3. Ta bort systemets namn ur `integration.simulated.systems` i `application-utveckling.yml`.

Processmodellerna behöver inte ändras. Systemen simuleras bara i utveckling. I test och produktion stannar steget med ett fel
i motorn, så att ingen tror att en remiss eller registrering är gjord.

### Bra att veta

- Ett ärende följer den processmodell som gällde när det startade. Ändras modellen gäller den nya bara nya ärenden.
- Sätt `OPERATON_URL=simulerad` i Dokploy och deploya för att gå tillbaka till simuleringen. Den tar då över
  även de ärenden som väntar i motorn.
- Nollställs demodata ligger de borttagna ärendenas processer kvar i motorn. De stör inget.
- Motorns REST-gränssnitt (`/engine-rest`) och Cockpit kräver en nyckel. Cockpit går därför inte att öppna i webbläsaren. Ge ändå aldrig `rtjp-operaton` en egen domän.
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
Ta inte med modellerna för brandfarlig och explosiv vara förrän [kopplingarna till andra system](#simulerade-kopplingar-till-andra-system) finns på riktigt.
Tills dess nekas ansökningar om de tillstånden i test och produktion, eftersom deras process inte går att starta.

Utan `COMPOSE_PROFILES` pekar `OPERATON_URL` på en motor som körs för sig, med samma miljö som profil. Den behöver `FORBUND` (samma värde som ovan), `RTJ_MANAGEMENT_URL`, `DB_HOST`, `DB_PASSWORD`, `NYCKEL_ARENDETJANST` och `NYCKEL_PROCESSMOTOR` (samma värden som ovan).
Motorn måste också nå ärendetjänsten, och båda adresserna måste ha HTTPS. Compose-filen öppnar ingen väg in till ärendetjänsten,
så den vägen måste ordnas särskilt.
