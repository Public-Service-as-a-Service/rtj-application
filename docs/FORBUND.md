# Förbundets inställningar

Varje förbund har en egen installation av samma kod. Det som skiljer förbunden åt står i en fil per förbund i mappen
`forbund/`. Installationen väljer fil med variabeln `FORBUND`, till exempel `FORBUND=medelpad` för `forbund/medelpad.yml`.

| Fält | Används till |
|---|---|
| `namn` | Brevhuvud, sidfot, avsändarnamn och hälsning i e-post |
| `formelltNamn` | Brevhuvud, och dit ett överklagande skickas |
| `avsandare` | Adressen som e-post skickas från |
| `kommuner[].namn` | Vilka fastigheter som kan söka egen sotning. Skrivs som i fastighetsbeteckningen |
| `kommuner[].lansstyrelse` | Länsstyrelsen i överklagandehänvisningen, till exempel `Länsstyrelsen i Västernorrlands län` |

Alla fält är obligatoriska. Tjänsten startar inte om `FORBUND` saknas eller om filen är ofullständig, och loggen visar vad
som är fel.

Länsstyrelsen väljs efter kommunen som fastighetsbeteckningen börjar med. Går kommunen inte att utläsa, och förbundet
ligger i flera län, står det "länsstyrelsen i det län där fastigheten ligger".

## Vad som läser filen

Bara ärendetjänsten (`rtj-management`) läser filen än så länge. Webben och processmotorn har fortfarande Medelpads
uppgifter i koden, och installationen kan därför inte användas av ett annat förbund ännu.

## Ändra eller lägga till ett förbund

1. Ändra filen, eller kopiera `medelpad.yml` till en ny. Filnamnet får innehålla a–z, siffror och bindestreck.
2. Kör `mvn verify` i `rtj-management`. Testerna kontrollerar alla filer i mappen.
3. Driftsätt. Filen byggs in i tjänsten, så en ändring gäller först efter ett nytt bygge.

`provforbundet.yml` är ett påhittat förbund för tester. Tjänsten startar inte med det i produktion.

Lösenord, adresser till andra system och AD-grupper står inte i filen utan i Dokploy, se [MILJOER.md](MILJOER.md).
