"""
Bygger startsidan för Räddningstjänsten Medelpad (rtjmedelpad.sundsvall.dev) som statiska sidor i public/.

- Startsidan: lösningen, hur man testar, dokumentationen och knappen Öppna tjänsten.
- Sprintens sidor: återskapade från exporten av sprintens informationsapp (docs/sprint-egensotning/OVERLAMNING.md).
  Innehållet bevaras; demolänkarna byts mot tjänsten och PDF-länkarna mot filerna i public/bilagor.

Kör: python3 bygg.py   (kräver paketet markdown)
"""
import html
import re
from pathlib import Path

import markdown

from block import BLOCK
from innehall import ARENDEN, OMRADEN, PERSONER

ROT = Path(__file__).parent
UT = ROT / "public"
EXPORT = ROT.parent / "docs" / "docs" / "sprint-egensotning" / "OVERLAMNING.md"

PROTOTYP = "__PUBLIC_URL__"  # Byts mot tjänstens adress (PUBLIC_URL) av nginx när sidan visas
DOK = "https://claude.ai/artifact/6ZxXrp9uKKv6rdjhiTziX1"
IT_DOK = f"{DOK}#768a5e28-3039"  # Dokumentationen för IT (Claude-dokumentet)
UNDER_UTVECKLING = ('<aside class="utveckling" aria-label="Under utveckling"><p><strong>Under utveckling.</strong> Lösningen är inte bara '
                    'en prototyp, utan byggs vidare på. Den förändras kontinuerligt och kan ibland vara trasig.</p></aside>')
STATUSFARG = {"Ingår": "ingar", "Vårt förslag": "forslag", "Kopplingen kommer senare": "senare", "Ingår inte": "inte"}

# Sprintens sidor i huvudnavigationens ordning: sökväg i exporten -> (fil, namn i menyn)
SIDOR = [
    ("/", "index", "Processen"), ("/dagsschema", "dagsschema", "Dagsschema"), ("/forberedelser", "forberedelser", "Förberedelser"),
    ("/faser", "faser", "Faser"), ("/leverabler", "leverabler", "Leverabler"), ("/sprintlogg", "sprintlogg", "Sprintlogg"),
    ("/teknisk-logg", "teknisk-logg", "Teknisk logg"), ("/restlista", "restlista", "Restlista"), ("/retrospektiv", "retrospektiv", "Retrospektiv"),
    ("/principer", "principer", "Principer"), ("/deltagare", "deltagare", "Deltagare"), ("/demo", "demo", "Demo"),
    ("/demo/karin", "demo-karin", None), ("/demo/anna", "demo-anna", None), ("/demo/handlaggare", "demo-handlaggare", None),
]
FIL = {s: f for s, f, _ in SIDOR}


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
           ("testguide.html", "Testguide", "testguide"), ("sprint/index.html", "Sprinten juni 2026", "sprint")]
    lankar = "".join(
        f'<a href="{djup}{h}"{" aria-current=\"page\"" if k == aktiv else ""}>{n}</a>' for h, n, k in nav)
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


def startsida() -> str:
    kort = "".join(f'<a class="kort" href="behov.html#{k}"><h3>{n}</h3><p>{t}</p></a>' for k, n, t, *_ in OMRADEN)
    innehall = f"""
<section aria-labelledby="losningen">
  <h2 id="losningen" class="sektion-rubrik">Lösningen i <em>korthet</em></h2>
  <p class="sektion-ingress">En tjänst för räddningstjänstens ansökningar, tillstånd, tillsyn och uppföljning. Den är byggd så att fler räddningstjänster kan använda den.</p>
  <div class="rutnat">
    <div class="kort"><h3>Mina sidor</h3><p>Den som söker loggar in med BankID, ansöker, följer sina ärenden, kompletterar, får beslut och kan överklaga.</p></div>
    <div class="kort"><h3>Handläggarstödet</h3><p>Alla ärenden i en arbetskö med föreslagna nästa steg, notiser, meddelanden, fakturering och statistik.</p></div>
    <div class="kort"><h3>Anläggningen i centrum</h3><p>Som verksamhetskortet i Daedalos. Tillsyn, remisser och ändringar startas därifrån.</p></div>
  </div>
</section>

<section id="testa" aria-labelledby="testa-rubrik">
  <h2 id="testa-rubrik" class="sektion-rubrik">Så <em>testar</em> ni</h2>
  <p class="sektion-ingress">Testet följer processen i 13 block. Ärendena från ett block används i nästa, så gör blocken i ordning. Allt tar 4–5 timmar och kan delas upp på flera dagar.</p>
  <ol class="steg">
    <li><strong>Öppna testguiden</strong> och läs förberedelserna. <a href="testguide.html">Testguiden</a></li>
    <li><strong>Öppna tjänsten</strong> och ange lösenordet ni har fått. <a href="{PROTOTYP}">Öppna tjänsten</a></li>
    <li><strong>Välj vem du är</strong> på tjänstens startsida: Karin eller Anna på Mina sidor, eller Hampus, Tilda eller Vera i handläggarstödet.</li>
    <li><strong>Följ blocken</strong> i testguiden och bocka av stegen. Bockarna sparas i din webbläsare.</li>
  </ol>
  <p class="notis" style="margin-top:1rem">Ärendena ligger kvar mellan testtillfällena. Börjar ni om från början finns knappen Nollställ demodata på tjänstens startsida.</p>
</section>

<section id="dokumentation" aria-labelledby="dok-rubrik">
  <h2 id="dok-rubrik" class="sektion-rubrik"><em>Dokumentation</em></h2>
  <p class="sektion-ingress">Era behov och hur lösningen fungerar, testguiden och en teknisk beskrivning för IT.</p>
  <div class="rutnat">
    <a class="kort" href="behov.html"><h3>Behov och lösning</h3><p>Era behov per område, hur lösningen fungerar, var det testas och frågorna att ta ställning till.</p><span class="till">Öppna →</span></a>
    <a class="kort" href="testguide.html"><h3>Testguide</h3><p>13 block i processens ordning, med personerna och ärendena som återanvänds.</p><span class="till">Öppna →</span></a>
    <a class="kort" href="{IT_DOK}"><h3>För IT</h3><p>Arkitektur, återanvända och nya tjänster, arbetspaket och kravspårning.</p><span class="till">Öppna →</span></a>
  </div>
  <h3 style="margin-top:2rem">Områdena</h3>
  <div class="rutnat">{kort}</div>
</section>

<section aria-labelledby="sprint-rubrik">
  <h2 id="sprint-rubrik" class="sektion-rubrik">Bakgrund: sprinten om <em>egensotning</em></h2>
  <p class="sektion-ingress">Lösningen bygger vidare på prototyp-sprinten med räddningstjänsten den 2–3 juni 2026. Där finns processen, loggarna, restlistan, retrospektiven och deltagarna.</p>
  <a class="knapp sekundar" href="sprint/index.html">Läs om sprinten</a>
</section>
"""
    hjalte = f"""
<div class="hjalte">
  <p class="ovan">Medelpads räddningstjänstförbund · Sundsvalls kommun</p>
  <h1>En samlad lösning för <em>räddningstjänsten</em></h1>
  <p class="ingress">Från ansökan och tillstånd till tillsyn, fakturering och uppföljning. Lösningen är under utveckling. Här ser ni hur era behov kan lösas och testar det som är byggt hittills.</p>
  <ul class="meta">
    <li><span class="etikett">Projekt</span>Räddningstjänsten Medelpad</li>
    <li><span class="etikett">Läge</span>Under utveckling</li>
    <li><span class="etikett">Omfattning</span>112 behov och krav</li>
  </ul>
  <div class="knappar"><a class="knapp" href="{PROTOTYP}">Öppna tjänsten</a><a class="knapp sekundar" href="testguide.html">Öppna testguiden</a></div>
</div>"""
    return ram("Start", innehall, "start").replace('<main id="innehall">', ny_flik(hjalte) + '\n<main id="innehall">', 1)


OPPNA_HASH = """<script>
// Öppna det avsnitt som länken pekar på, och följ länkar inom sidan.
function oppnaHash() {
  const id = decodeURIComponent(location.hash.slice(1));
  const el = id && document.getElementById(id);
  if (el && el.tagName === "DETAILS") { el.open = true; el.scrollIntoView(); }
}
window.addEventListener("hashchange", oppnaHash);
oppnaHash();
</script>"""


def behovssida() -> str:
    delar = []
    for k, namn, kort, ingress, rader, block, prototyp, fragor in OMRADEN:
        tabell = "".join(
            f'<tr><td>{html.escape(b)}</td><td>{html.escape(s)}</td><td><span class="status {STATUSFARG[st]}">{st}</span></td></tr>'
            for b, s, st in rader)
        testa = ", ".join(f'<a href="testguide.html#block-{n}">block {n}</a>' for n in block)
        fr = ("<h3>Frågor att ta ställning till</h3><ul>" + "".join(f"<li>{html.escape(f)}</li>" for f in fragor) + "</ul>") if fragor else ""
        delar.append(f"""<details id="{k}" class="avsnitt">
<summary><span class="namn">{namn}</span><span class="kort-text">{kort}</span></summary>
<div class="avsnitt-inre">
<p>{html.escape(ingress)}</p>
<div class="tabellram"><table><thead><tr><th scope="col">Behov</th><th scope="col">Så fungerar det</th><th scope="col">Status</th></tr></thead><tbody>{tabell}</tbody></table></div>
<h3>Testa</h3><p>I testguiden: {testa}.</p>
<h3>I tjänsten</h3><p>{html.escape(prototyp)}</p>
{fr}
</div></details>""")
    innehall = f"""<h1 class="sektion-rubrik">Behov och <em>lösning</em></h1>
<p class="sektion-ingress">Era behov per område och hur lösningen fungerar. Fäll ut det område ni vill läsa. Siffrorna inom parentes är punkterna i ert underlag; R och I är sprintens restlista.</p>
<div class="statusrad"><span class="status ingar">Ingår</span> byggt enligt ert underlag <span class="status forslag">Vårt förslag</span> byggt, men ni har inte bestämt hur <span class="status senare">Kopplingen kommer senare</span> fungerar med påhittade svar från ett annat system <span class="status inte">Ingår inte</span></div>
{"".join(delar)}
<h2 style="margin-top:2.5rem">Det som inte ingår</h2>
<ul>
<li>Brandskyddskontroll, eftersom räddningstjänsten inte utför den.</li>
<li>Riskbaserad prioritering, lista över förfallna tillsyner, externa register och serveringstillstånd från Alkohol och tobak (punkt 8–11) kommer i en senare etapp.</li>
<li>Att öppna mejl i Outlook (23) och beslut till direktionen (30) hanteras inte.</li>
</ul>"""
    return ram("Behov och lösning", innehall, "behov", skript=OPPNA_HASH)


def testguidesida() -> str:
    personer = "".join(f"<tr><td>{p}</td><td>{r}</td></tr>" for p, r in PERSONER)
    arenden = "".join(f'<tr><td><strong>{k}</strong></td><td>{a}</td><td><a href="#block-{s}">Block {s}</a></td><td>{u}</td></tr>' for k, a, s, u in ARENDEN)
    delar = []
    for nr, titel, minuter, md in BLOCK:
        rader = []
        raknare = iter(range(1, 1000))
        kropp = markdown.markdown(md, extensions=["sane_lists"])
        kropp = re.sub(r"<li>\[ \] (.*?)</li>",
                       lambda m: f'<li class="bock"><label><input type="checkbox" data-steg="b{nr}-{next(raknare)}"> <span>{m.group(1)}</span></label></li>',
                       kropp, flags=re.S)
        kropp = kropp.replace("<h3>", "<h4>").replace("</h3>", "</h4>")
        delar.append(f"""<details id="block-{nr}" class="avsnitt block" data-block="{nr}">
<summary><span class="namn">Block {nr}: {titel}</span><span class="kort-text">cirka {minuter} minuter <span class="framsteg" aria-live="polite"></span></span></summary>
<div class="avsnitt-inre">{kropp}</div></details>""")
    innehall = f"""<h1 class="sektion-rubrik"><em>Testguide</em></h1>
<p class="sektion-ingress">Testet följer processen i 13 block. Ärenden som skapas i ett block används i senare block, så gör blocken i ordning. Allt tar 4–5 timmar och kan delas upp på flera dagar, eftersom ärendena ligger kvar.</p>

<h2>Innan ni börjar</h2>
<ol class="steg">
<li><strong>Öppna tjänsten</strong> och ange lösenordet ni har fått. <a href="{PROTOTYP}">Öppna tjänsten</a></li>
<li><strong>Börjar ni om från början:</strong> tryck Nollställ demodata under Testdata på tjänstens startsida. Gör det bara när ni vill ta bort allt som tidigare testare har skapat.</li>
<li><strong>Välj person</strong> på tjänstens startsida. Byt person genom att logga ut.</li>
<li><strong>Bocka av stegen</strong> här. Bockarna sparas i din webbläsare, så du ser var du var när du kommer tillbaka.</li>
</ol>

<details class="avsnitt"><summary><span class="namn">Personerna</span><span class="kort-text">vem du loggar in som</span></summary>
<div class="avsnitt-inre"><div class="tabellram"><table><thead><tr><th scope="col">Person</th><th scope="col">Roll</th></tr></thead><tbody>{personer}</tbody></table></div>
<p>På Karins och Annas översikt i tjänsten finns testdokument att bifoga. Inga e-postmeddelanden skickas på riktigt.</p></div></details>

<details class="avsnitt"><summary><span class="namn">Ärendena som återanvänds</span><span class="kort-text">var de skapas och används</span></summary>
<div class="avsnitt-inre"><div class="tabellram"><table><thead><tr><th scope="col">Kallas</th><th scope="col">Ärende</th><th scope="col">Skapas i</th><th scope="col">Används i block</th></tr></thead><tbody>{arenden}</tbody></table></div></div></details>

<h2 style="margin-top:2rem">Blocken</h2>
{"".join(delar)}
<p style="margin-top:1.5rem"><button type="button" class="knapp sekundar" id="rensa">Ta bort mina bockar</button></p>

<h2 style="margin-top:2rem">När ni är klara</h2>
<p>Låt ärendena ligga kvar tills alla som ska testa har gjort det. Inför nästa testomgång: tryck Nollställ demodata under Testdata på tjänstens startsida.</p>"""
    skript = OPPNA_HASH + """<script>
// Bockarna sparas i webbläsaren (localStorage), per steg.
const NYCKEL = "rtj-testguide-bockar";
let bockar = {};
try { bockar = JSON.parse(localStorage.getItem(NYCKEL) || "{}"); } catch (e) { bockar = {}; }
const spara = () => { try { localStorage.setItem(NYCKEL, JSON.stringify(bockar)); } catch (e) {} };
function visaFramsteg() {
  document.querySelectorAll("details.block").forEach((d) => {
    const alla = d.querySelectorAll("input[data-steg]");
    const klara = [...alla].filter((i) => i.checked).length;
    const f = d.querySelector(".framsteg");
    f.textContent = klara ? `· ${klara} av ${alla.length} klara` : "";
    d.classList.toggle("klart", klara === alla.length && alla.length > 0);
  });
}
document.querySelectorAll("input[data-steg]").forEach((i) => {
  i.checked = !!bockar[i.dataset.steg];
  i.addEventListener("change", () => { if (i.checked) bockar[i.dataset.steg] = true; else delete bockar[i.dataset.steg]; spara(); visaFramsteg(); });
});
document.getElementById("rensa").addEventListener("click", () => {
  if (!confirm("Ta bort alla dina bockar i testguiden?")) return;
  bockar = {}; spara(); document.querySelectorAll("input[data-steg]").forEach((i) => (i.checked = false)); visaFramsteg();
});
visaFramsteg();
</script>"""
    return ram("Testguide", innehall, "testguide", skript=skript)


def sprintsidor() -> None:
    text = EXPORT.read_text(encoding="utf-8")
    rader = text.split("\n")
    # Varje sida börjar med sin rubrik (## ...) direkt före raden **Sida:** `...`
    start = []
    for i, r in enumerate(rader):
        m = re.match(r"\*\*Sida:\*\* `([^`]+)`", r)
        if m:
            rubrik = next(j for j in range(i - 1, -1, -1) if rader[j].startswith("## "))
            start.append((m.group(1), rubrik, i))
    undernav_lankar = "".join(
        f'<a href="{f}.html"{" class=\"demo\"" if f == "demo" else ""}>{n}</a>' for _, f, n in SIDOR if n)
    for k, (sokvag, rubrik, sida) in enumerate(start):
        slut = start[k + 1][1] if k + 1 < len(start) else len(rader)
        md = "\n".join(rader[sida + 1:slut])
        # Nedladdningskort: [📄 … Ladda ner](bilagor/X.pdf) över flera stycken
        md = re.sub(
            r"\[📄\s*\n\n(.*?)\n\n(.*?)\n\n(.*?)\n\nLadda ner\]\((bilagor/[^)]+)\)",
            lambda m: f'\n\n<div class="nedladdning"><div><strong>{html.escape(m.group(1).strip())}</strong>'
                      f'<small>{html.escape(m.group(2).strip())}</small></div>'
                      f'<a class="knapp" href="../{m.group(4)}" download>Ladda ner</a></div>\n\n',
            md, flags=re.S)
        md = re.sub(r"\]\((bilagor/[^)]+)\)", r"](../\1)", md)
        # Stegnummer som står ensamma på en rad
        md = re.sub(r"(?m)^(\d{1,2})\s*$", r'<div class="steg-nr">\1</div>', md)
        # Sprintens demo har ersatts av tjänsten; Lovables interna länkar blir lokala
        md = md.replace("https://rtj.sundsvall.dev/admin", PROTOTYP).replace("https://rtj.sundsvall.dev/", PROTOTYP)
        md = md.replace("rtj.sundsvall.dev/admin", PROTOTYP).replace("rtj.sundsvall.dev", PROTOTYP)
        for s, f, _ in SIDOR:
            md = md.replace(f"https://sprint-egen-sotning-app.lovable.app{s})", f"{f}.html)")
        md = md.replace("https://sprint-egen-sotning-app.lovable.app)", "index.html)")
        kropp = markdown.markdown(md, extensions=["tables", "sane_lists"])
        kropp = re.sub(r"<table>", '<div class="tabellram"><table>', kropp).replace("</table>", "</table></div>")
        fil = FIL[sokvag]
        notis = ""
        if fil.startswith("demo"):
            notis = (f'<p class="notis">Så såg demon ut efter sprinten i juni 2026. Den har ersatts av tjänsten som nu utvecklas, '
                     f'och inloggningen och gränssnittet ser annorlunda ut i dag. Testa enligt <a href="../testguide.html">testguiden</a>.</p>')
        namn = next((n for s, f, n in SIDOR if s == sokvag and n), rader[rubrik].removeprefix("## ").replace("*", ""))
        aktiv_nav = undernav_lankar.replace(f'href="{fil}.html"', f'href="{fil}.html" aria-current="page"')
        if fil.startswith("demo-"):
            aktiv_nav = undernav_lankar.replace('href="demo.html" class="demo"', 'href="demo.html" class="demo" aria-current="page"')
        undernav = f'<nav class="undernav" aria-label="Sprintens sidor"><div class="undernav-inre">{aktiv_nav}</div></nav>'
        sid = ram(f"Sprinten: {namn}", f'<div class="sprint">{notis}{kropp}</div>', "sprint", "../", undernav)
        (UT / "sprint").mkdir(parents=True, exist_ok=True)
        (UT / "sprint" / f"{fil}.html").write_text(sid, encoding="utf-8")


if __name__ == "__main__":
    UT.mkdir(exist_ok=True)
    (UT / "index.html").write_text(startsida(), encoding="utf-8")
    (UT / "behov.html").write_text(behovssida(), encoding="utf-8")
    (UT / "testguide.html").write_text(testguidesida(), encoding="utf-8")
    sprintsidor()
    print("Klart:", sorted(p.relative_to(UT).as_posix() for p in UT.rglob("*.html")))
