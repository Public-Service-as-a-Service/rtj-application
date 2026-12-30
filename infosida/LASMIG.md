# Startsidan (rtjmedelpad.sundsvall.dev)

Den gemensamma ingången för verksamheten: lösningen i korthet, hur man testar, länkar till dokumentationen
och knappen Öppna tjänsten. Under Sprinten juni 2026 finns sprintens informationsapp, återskapad från
exporten i docs/sprint-egensotning (innehållet oförändrat, demolänkarna bytta mot tjänsten).

- Sidorna: Start, Behov och lösning (behov.html), Testguide (testguide.html, bockarna sparas i webbläsaren) och sprinten.
  Dokumentationen för IT ligger i Claude-dokumentet och länkas från startsidan.
- `public/` är det som visas. Den byggs av `bygg.py` och ligger färdig i repot, så Dokploy behöver inte bygga den.
- Ändra text: redigera `innehall.py` (behov per område), `block.py` (testguiden), `bygg.py` (startsidan) eller `docs/sprint-egensotning/OVERLAMNING.md` (sprinten) och kör
  `python3 bygg.py` (kräver `pip install markdown`).
- **Lösningsbilden** (`losningsbild.html`) finns inte i repot. Den ritas av `losningsbild.py` när containern byggs, ur koden som den
  beskriver, och ritas om när koden har ändrats. Varje del har regler som pekar på rader i koden. Stämmer ingen regel visas delen
  som "Behöver kontrolleras", och kontrollen `infosida` på GitHub blir röd tills regeln är uppdaterad. Det som inte går att läsa ur
  koden är `Manuell` och har ett datum för senaste kontroll.
  Prova lokalt: `python3 losningsbild.py` (kräver inget paket) och `python3 -m unittest`.
- Toppdelen och menyn på alla sidor står i `ram.py`.
- Länkarna till tjänsten är platshållaren `__PUBLIC_URL__` i filerna. Den byts mot `PUBLIC_URL` när sidan visas.
- Raden Under utveckling överst på alla sidor står i `ram.py` (`UNDER_UTVECKLING`).
- Dokploy: tjänsten `rtjp-info` i docker-compose, port 80. Domänen rtjmedelpad.sundsvall.dev pekas hit.
