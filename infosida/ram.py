"""Toppdel, meny och sidfot som alla sidor på startsidan delar. Använder bara Pythons standardbibliotek."""
import html
import re

PROTOTYP = "__PUBLIC_URL__"  # Byts mot tjänstens adress (PUBLIC_URL) av nginx när sidan visas
UNDER_UTVECKLING = ('<aside class="utveckling" aria-label="Under utveckling"><p><strong>Under utveckling.</strong> Lösningen är inte bara '
                    'en prototyp, utan byggs vidare på. Den förändras kontinuerligt och kan ibland vara trasig.</p></aside>')


def ny_flik(sida: str) -> str:
    """Tjänsten öppnas i en ny flik, så att guiden kan vara öppen medan man testar."""
    return re.sub(
        r'<a ([^>]*?)href="(' + re.escape(PROTOTYP) + r'[^"]*)"([^>]*)>(.*?)</a>',
        lambda m: f'<a {m.group(1)}href="{m.group(2)}"{m.group(3)} target="_blank" rel="noopener">{m.group(4)}'
                  f'<span class="dold"> (öppnas i ny flik)</span></a>',
        sida, flags=re.S)


def ram(titel: str, innehall: str, aktiv: str, djup: str = "", undernav: str = "", skript: str = "") -> str:
    """Gemensam toppdel, navigation och sidfot."""
    return ny_flik(_ram(titel, innehall, aktiv, djup, undernav, skript))


def _ram(titel: str, innehall: str, aktiv: str, djup: str, undernav: str, skript: str) -> str:
    nav = [("index.html", "Start", "start"), ("behov.html", "Behov och lösning", "behov"),
           ("testguide.html", "Testguide", "testguide"), ("losningsbild.html", "Lösningsbild", "losningsbild"),
           ("sprint/index.html", "Sprinten juni 2026", "sprint")]
    # Lösningsbilden är bred och öppnas i en egen flik
    egen_flik = ' target="_blank" rel="noopener"'
    lankar = "".join(
        f'<a href="{djup}{h}"{" aria-current=\"page\"" if k == aktiv else egen_flik if k == "losningsbild" else ""}>{n}'
        f'{"<span class=\"dold\"> (öppnas i ny flik)</span>" if k == "losningsbild" != aktiv else ""}</a>' for h, n, k in nav)
    return f"""<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>{html.escape(titel)} – Räddningstjänsten Medelpad</title>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Fraunces:ital,wght@0,400;0,500;1,400;1,500&family=Inter+Tight:wght@400;600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="{djup}stil.css">
<link rel="icon" href="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><text y='.9em' font-size='90'>🚒</text></svg>">
</head>
<body>
<a class="hoppa" href="#innehall">Hoppa till innehållet</a>
{UNDER_UTVECKLING}
<header class="topp">
  <div class="topp-inre">
    <a class="logo" href="{djup}index.html">Räddningstjänsten <span>Medelpad</span></a>
    <nav class="nav" aria-label="Huvudmeny">{lankar}</nav>
    <a class="knapp" href="{PROTOTYP}">Öppna tjänsten</a>
  </div>
</header>
{undernav}
<main id="innehall">
{innehall}
</main>
<footer><div class="inre"><span>Sundsvalls kommun, DigIT, och Medelpads räddningstjänstförbund</span><span>Under utveckling. All data i tjänsten är påhittad</span></div></footer>
{skript}
</body>
</html>
"""
