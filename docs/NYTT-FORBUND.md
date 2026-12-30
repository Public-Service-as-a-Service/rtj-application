# Sätta upp tjänsten för ett nytt förbund

Varje förbund har en egen installation av samma kod. Ett nytt förbund behöver en fil med sina uppgifter och en egen
Compose-tjänst i Dokploy. Koden ändras inte. Börja med testmiljön, och sätt upp produktion när förbundet har godkänt den.

## Det här behövs innan ni börjar

**Från förbundet**

- Uppgifterna i [förbundets fil](FORBUND.md): namn, kommuner, länsstyrelser, remisser, giltighetstider, sotningsfrister, taxa och konton
- Vilken kommun som är värdkommun. Dess kommunkod används i anropen mellan tjänsterna
- Godkända texter i beslut och brev, se [MALLAR.md](MALLAR.md). Alla förbund har samma texter
- Hur e-posten ska skickas: genom Sundsvalls meddelandetjänst eller en egen e-postserver. För en egen server behövs adress, port,
  eventuell inloggning, och att servern tillåter avsändaradressen i förbundets fil
- AD-grupper för handläggare, chefer och eventuellt läsare
- En adress till testmiljön och en e-postadress som all e-post i test ska gå till

**Från plattformen**

Tjänsten använder Sundsvalls plattform. Någon behöver bekräfta att förbundet får använda den, och beställa:

- nyckel och hemlighet i WSO2 (`CLIENT_KEY`, `CLIENT_SECRET`) med åtkomst till personuppgifter, bolagsuppgifter, anställda, och meddelanden om förbundet använder meddelandetjänsten
- att avsändaradressen i förbundets fil får skicka e-post genom meddelandetjänsten, om förbundet använder den
- två assistenter i Eneo, för brandskyddskontroll och för utbildningsintyg i egen sotning, och nycklar till dem
- nycklar till Lantmäteriets API
- SAML-inloggning för handläggarna. Svarsadressen är `<PUBLIC_URL>/api/saml/login/callback`
- BankID via OneGate före produktion. Svarsadressen är `<PUBLIC_URL>/api/saml/citizen/login/callback`

**Server**

En server med Dokploy eller Docker Compose. Fyra tjänster byggs på servern, två av dem med Maven.

## 1. Lägg till förbundets fil

1. Kopiera `forbund/medelpad.yml` till en ny fil, till exempel `forbund/nyforbund.yml`. Namnet får innehålla a–z, siffror och bindestreck.
2. Byt **alla** uppgifter. Fälten beskrivs i [FORBUND.md](FORBUND.md). Kontrollera särskilt det här:
   - `meddelanden` är `messaging` eller `smtp`. Se [E-post](MILJOER.md#e-post).
   - `riktlinjeLbe` hänvisar till Medelpads avsnittsnummer. Ta bort raden om förbundet har en annan riktlinje.
   - `fakturering` innehåller påhittade belopp och konton, och `via` gäller bara Sundsvall. Ta bort `via` om det inte behövs.
   - `sotningsfrister.kalla` länkar till Medelpads webbplats.
3. Sök efter sådant som är kvar från Medelpad: `grep -niE "medelpad|mrf|sundsvall|timrå|ånge|2281|västernorrland" forbund/nyforbund.yml`. Det ska inte ge någon träff.
4. Öppna en pull request. Kontrollerna på GitHub läser filen och visar vilket fält som saknas eller är fel.
5. Merga. Filen byggs in i tjänsterna och måste därför finnas i `main` före nästa steg.

## 2. Sätt upp testmiljön

1. Skapa en Compose-tjänst i Dokploy med repot, branch `main` och Compose Path `./docker-compose.drift.yml`.
2. Klistra in [`.env.drift.example`](../.env.drift.example) i fliken **Environment** och fyll i värdena. `FORBUND` är filens namn utan `.yml`.
   Skapa egna värden till `NYCKEL_WEBB`, `NYCKEL_ARENDETJANST` och `NYCKEL_PROCESSMOTOR`, ett för varje, med `openssl rand -hex 32`.
3. Behåll `COMPOSE_PROFILES=motor`, så startas även processmotorn med processen för egen sotning. Den ska
   aldrig få en egen domän.
4. För att logga in som testpersoner utan SAML och BankID: fyll i `CITIZEN_PERSON_ID` och `CITIZEN_PERSON_NUMBER` (samma ordning i båda)
   och de två lösenorden. Personerna måste finnas i plattformens testmiljö.
5. Peka domänen på tjänsten `frontend`, port 80, med HTTPS.
6. Deploya. Första bygget tar en stund.

Utan Dokploy: spara värdena som `.env` i repots rot och kör `docker compose -f docker-compose.drift.yml up -d --build`.
Lägg en proxy med HTTPS framför `frontend`, för inloggningen fungerar inte utan HTTPS.

## 3. Kontrollera

| Prova | Det här ska hända |
|---|---|
| Öppna `/admin` | Knappen har förbundets text, och förbundets namn står i sidfoten |
| Logga in som handläggare och som chef | Förbundets namn står i sidhuvudet. Bara chefen kan se sidan **Organisation och behörighet**. Annars är grupperna fel i `ADMIN_GROUP` och `CHEF_GROUP` |
| Ansök om egen sotning för en fastighet i förbundet | Ansökan går att skicka. En fastighet i en annan kommun nekas |
| Vänta en minut och öppna ärendet | Ärendet är beslutat eller väntar på granskning. Står det kvar som inskickat når ärendetjänsten inte processmotorn |
| Bevilja ett ärende och öppna beslutet | Namn, giltighetstid och länsstyrelse är förbundets |
| Läs e-posten i testbrevlådan | Avsändaren är förbundets. Den riktiga mottagaren står i ämnesraden |
| Öppna ett tillståndsärende | Remissmottagaren och prislistan är förbundets |

Startar en tjänst inte, står orsaken i dess logg:

- `[MILJÖ] ...` i `bff`: en variabel eller förbundets fil har fel. Texten säger vilket.
- `NYCKEL_... saknas eller är för kort` i `bff`, `rtj` eller `operaton`: skapa nyckeln och deploya igen. Se [Skyddet mellan tjänsterna](MILJOER.md#skyddet-mellan-tjänsterna).
- `Meddelanden kan inte skickas med ...` i `rtj`: värdet som nämns saknas för det sätt som `meddelanden` i förbundets fil anger. Se [E-post](MILJOER.md#e-post).
- `Invalid UUID string` i `rtj`: `ENEO_SPACE_ID` och de två `ENEO_ASSISTANT_*` ska vara id:n i UUID-format, inte namn.
- `Förbundets fil ... är ofullständig` i `rtj` eller `operaton`: rätta fälten som räknas upp och deploya igen.

## 4. Sätt upp produktion

Gör om steg 2 i en ny Compose-tjänst, med egna hemligheter och nycklar och de här skillnaderna:

- `MILJO=produktion`
- `EPOST_OMDIRIGERAS_TILL` tom. Nu går e-posten till riktiga mottagare
- `OPERATON_URL=http://rtj-produktion-operaton:8080`
- `CITIZEN_AUTH_MODE=saml` och värdena för `SAML_CITIZEN_*`
- `CITIZEN_PERSON_*`, `CITIZEN_LOGIN_PASSWORD` och `EMPLOYEE_LOGIN_PASSWORD` tomma

Gå igenom steg 3 igen, och ordna säkerhetskopiering av volymerna `db-106`, `operaton-db` och `bff-data`.

## Begränsningar

- Guiden är provad från en tom server med ett påhittat förbund i test, med påhittade svar i stället för plattformen (WSO2, Eneo) och med testinloggning.
  SAML, BankID, Lantmäteriet, ett förbunds egen e-postserver och produktion är inte provade.
- Sidorna visar "Under utveckling" överst, även i produktion.
- Bara egen sotning har en färdig process. Processerna för brandfarlig och explosiv vara körs bara i utveckling, eftersom deras kopplingar till polisen, miljökontoren, övriga remissinstanser, NATEV och DAEDALOS är simulerade.
- Några funktioner är simulerade, till exempel registrering i NATEV och överlämning av överklaganden. De får inte användas skarpt.
- Exempeltexter i API-beskrivningarna nämner Sundsvall. De syns inte för användarna.
