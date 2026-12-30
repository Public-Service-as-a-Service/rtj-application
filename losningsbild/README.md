# Lösningsbilden

Alla delar i lösningen och vad som är byggt, simulerat eller saknas. Den öppnas i en egen flik från tjänstens startsida, på
`/losningsbild`. Den ligger i `rtjp-proxy`, bakom samma lösenord som resten, och finns därför bara i utvecklingsmiljön.

- `losningsbild.py` ritar sidan ur koden när `rtjp-proxy` byggs, och ritar om den när koden har ändrats. Sidan finns inte i repot.
- Varje del har regler som pekar på rader i koden. Den första som stämmer avgör läget och texten.
- Stämmer ingen regel visas delen som "Behöver kontrolleras", och kontrollen `lösningsbilden` på GitHub blir röd tills regeln är
  uppdaterad. Driftsättningen stoppas inte.
- Det som inte går att läsa ur koden är `Manuell` och har ett datum för senaste kontroll.
- Pekar en ny regel på en fil utanför `proxy/Dockerfile.dockerignore` måste filen läggas till där.

Prova lokalt: `python3 losningsbild/losningsbild.py` (kräver inget paket).
