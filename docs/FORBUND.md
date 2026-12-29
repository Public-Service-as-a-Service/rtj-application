# Förbundets inställningar

Varje förbund har en egen installation av samma kod. Det som skiljer förbunden åt står i en fil per förbund i mappen
`forbund/`. Installationen väljer fil med variabeln `FORBUND`, till exempel `FORBUND=medelpad` för `forbund/medelpad.yml`.

| Fält | Används till |
|---|---|
| `namn` | Rubriken på webbens sidor, brevhuvud, sidfot, avsändarnamn och hälsning i e-post |
| `formelltNamn` | Brevhuvud, dit ett överklagande skickas och direktionen i tjänsteskrivelser |
| `kortnamn` | Förkortningen på sidan om behörigheter |
| `avsandare` | Adressen som e-post skickas från |
| `polisensEpost` | Polisens registrator, som får begäran om yttrande när någon söker tillstånd för explosiv vara |
| `inloggningsknapp` | Texten på knappen där handläggarna loggar in |
| `logotyp` | Valfri. Bildfil i samma mapp, `svg` eller `png`. Utan den visas tjänstens vanliga symbol |
| `riktlinjeLbe` | Valfri. Hänvisningen till riktlinjen i förelägganden och hjälptexter. Avsnittsnumren är Medelpads, så utelämna fältet om förbundet har en annan riktlinje |
| `kommuner[].namn` | Vilka fastigheter som kan söka egen sotning, och valen i webbens listor. Skrivs som i fastighetsbeteckningen |
| `kommuner[].lansstyrelse` | Länsstyrelsen i ärendetjänstens och processernas beslut och i processernas e-post, till exempel `Länsstyrelsen i Västernorrlands län` |
| `kommuner[].lansstyrelseKortnamn` | Länsstyrelsen i webbens sidor och beslut, till exempel `Länsstyrelsen Västernorrland` |

Övriga fält är obligatoriska. Tjänsterna startar inte om `FORBUND` saknas eller om filen är ofullständig, och loggen visar vad
som är fel.

Länsstyrelsen har två skrivsätt eftersom Medelpads granskade texter använder båda.

Länsstyrelsen väljs efter kommunen som fastighetsbeteckningen börjar med. Går kommunen inte att utläsa, och förbundet
ligger i flera län, står det "länsstyrelsen i det län där fastigheten ligger".

## Vad som läser filen

Ärendetjänsten (`rtj-management`), processmotorn (`operaton`) och webbens backend (`web/backend`) läser filen. Webbsidan hämtar det den behöver från
backend (`/api/forbund`), så samma bygge av `web/frontend` passar alla förbund.

Processmodellerna är gemensamma för alla förbund. De hämtar uppgifterna med uttryck, som också kan användas i modelleraren:

| Uttryck | Ger |
|---|---|
| `${forbund.namn()}` | `namn` |
| `${forbund.formelltNamn()}` | `formelltNamn` |
| `${forbund.avsandare()}` | `avsandare` |
| `${forbund.polisensEpost()}` | `polisensEpost` |
| `${forbund.getLansstyrelse(execution)}` | Länsstyrelsen för fastigheten i ärendet |

Ärendetjänsten skickar med länsstyrelsen när processen startar. Skriv aldrig in ett förbunds namn eller adress i en modell.
Ett test stoppar Medelpads uppgifter.

Det här är fortfarande Medelpads i koden, och en installation kan därför inte tas i drift av ett annat förbund ännu:

- webben: vem som får remisser och samråd, taxa och konton, sotningsfrister
- demodata, startsidans text om sprinten och informationssidan (`infosida/`), som bara används i utveckling

## Ändra eller lägga till ett förbund

1. Ändra filen, eller kopiera `medelpad.yml` till en ny. Filnamnet får innehålla a–z, siffror och bindestreck.
2. Kör `mvn verify` i `rtj-management` och `operaton`, och `yarn test` i `web/backend`. Testerna kontrollerar alla filer i mappen.
3. Driftsätt. Filen byggs in i tjänsterna, så en ändring gäller först efter ett nytt bygge.

`provforbundet.yml` är ett påhittat förbund för tester. Tjänsterna startar inte med det i produktion. Byt `FORBUND` på
`rtjp-rtj`, `rtjp-operaton` och `rtjp-bff` i `docker-compose.yml` för att prova det i utveckling.

Lösenord, adresser till andra system och AD-grupper står inte i filen utan i Dokploy, se [MILJOER.md](MILJOER.md).
