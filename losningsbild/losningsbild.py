"""
Ritar lösningsbilden (losningsbild.html): alla delar i lösningen och vad som är byggt, simulerat eller saknas.

Bilden läses ur koden varje gång rtjp-proxy byggs (se proxy/Dockerfile) och visas på /losningsbild, bara i utveckling. Varje del har regler som pekar på rader i koden.
Den första regeln som stämmer avgör märkningen och texten. Stämmer ingen visas delen som "Behöver kontrolleras",
i stället för med en gammal uppgift. Det som inte går att läsa ur koden är Manuell, med datum för senaste kontroll.

Kör: python3 losningsbild.py                  (skriver sidan)
     python3 losningsbild.py --kontrollera    (skriver inget, fel om någon del behöver kontrolleras)
"""
import datetime
import re
import sys
from dataclasses import dataclass, field
from html import escape
from pathlib import Path

ROT = Path(__file__).resolve().parent.parent
UT = Path(__file__).resolve().parent / "losningsbild.html"

LAGE = {
    "f": "Implementerat",
    "v": "Implementerat, provisoriskt",
    "m": "Mockat, klient klar",
    "k": "Mockat, koppling saknas",
    "s": "Saknas",
    "o": "Behöver kontrolleras",
}
FORKLARING = {
    "f": "byggt och i bruk i utvecklingsmiljön",
    "v": "fungerar, men uppgifterna ska flyttas",
    "m": "koden är klar för det riktiga systemet",
    "k": "påhittade svar, kopplingen måste byggas",
    "s": "inget i koden än",
    "o": "koden har ändrats, bildens regel måste ses över",
}

UTV = "docker-compose.yml"
DRIFT = "docker-compose.drift.yml"
MOCK = "mockgw/server.js"
RTJ = "rtj-management/src/main/java/se/sundsvall/rtjmanagement"
RTJ_UTV = "rtj-management/src/main/resources/application-utveckling.yml"
MOTOR = "operaton/operaton-app/src/main/resources"
MOTOR_UTV = f"{MOTOR}/application-utveckling.yml"
WEBB = "web/backend/src"
# Här letar bilden efter kopplingar som ännu saknas
KALLKOD = [UTV, DRIFT, "mockgw", "rtj-management/src/main", "operaton/*/src/main", "web/backend/src"]
KODFILER = {".ts", ".js", ".java", ".yml", ".yaml", ".bpmn"}


@dataclass
class Villkor:
    ok: bool
    underlag: str


@dataclass
class Regel:
    lage: str
    text: str
    villkor: list
    etikett: str = ""


@dataclass
class Manuell:
    """En uppgift som inte går att läsa ur koden. Ändra datumet när den är kontrollerad."""
    lage: str
    text: str
    kontrollerad: str
    etikett: str = ""


@dataclass
class Del:
    titel: str
    regler: list
    lage: str = "o"
    text: str = "Koden har ändrats. Se över regeln."
    etikett: str = ""
    underlag: list = field(default_factory=list)
    kontrollerad: str = ""

    def __post_init__(self):
        regler = self.regler if isinstance(self.regler, list) else [self.regler]
        for r in regler:
            if isinstance(r, Manuell) or all(v.ok for v in r.villkor):
                self.lage, self.text, self.etikett = r.lage, r.text, r.etikett
                self.kontrollerad = getattr(r, "kontrollerad", "")
                self.underlag = [] if self.kontrollerad else list(dict.fromkeys(v.underlag for v in r.villkor))
                return
        self.underlag = list(dict.fromkeys(v.underlag for r in regler for v in r.villkor))


class Kod:
    """Läser koden. `andringar` byter innehållet i enskilda filer, för testerna (None = filen finns inte)."""

    def __init__(self, rot: Path = ROT, andringar: dict | None = None):
        self.rot, self.andringar = rot, andringar or {}

    def las(self, fil: str) -> str:
        if fil in self.andringar:
            return self.andringar[fil] or ""
        p = self.rot / fil
        return p.read_text(encoding="utf-8") if p.is_file() else ""

    def filer(self, monster: str) -> list[str]:
        finns = {p.relative_to(self.rot).as_posix() for p in self.rot.glob(monster) if p.is_file()}
        return sorted(finns - {f for f, t in self.andringar.items() if t is None})

    def har(self, fil: str, monster: str) -> Villkor:
        return Villkor(bool(re.search(monster, self.las(fil), re.M)), fil)

    def utan(self, fil: str, monster: str) -> Villkor:
        """Filen finns, men innehåller inte mönstret."""
        text = self.las(fil)
        return Villkor(bool(text) and not re.search(monster, text, re.M), fil)

    def finns(self, monster: str) -> Villkor:
        return Villkor(bool(self.filer(monster)), monster.split("/**")[0])

    def ingenstans(self, ord: str) -> Villkor:
        """Ordet nämns inte i någon källkod. Dyker det upp måste någon ta ställning till vad som är byggt."""
        filer = set()
        for k in KALLKOD:
            for p in self.rot.glob(k):
                filer.update([p] if p.is_file() else p.rglob("*"))
        namn = {p.relative_to(self.rot).as_posix() for p in filer if p.suffix in KODFILER and p.is_file() and "node_modules" not in p.parts}
        traff = next((n for n in sorted(namn | set(self.andringar)) if re.search(ord, self.las(n), re.I)), None)
        return Villkor(traff is None, traff or "nämns inte i koden")


def lista(ord: list[str]) -> str:
    return ord[0] if len(ord) == 1 else f"{', '.join(ord[:-1])} och {ord[-1]}" if ord else ""


def bild_delar(k: Kod) -> dict[str, list[Del]]:
    """Alla delar i bilden, per ruta i lagerbilden."""
    har, utan, finns, ingenstans = k.har, k.utan, k.finns, k.ingenstans

    def modul(*mappar):
        return [finns(f"{RTJ}/{m}/**/*.java") for m in mappar]

    def mockad(tjanst):
        return har(RTJ_UTV, rf"^  {tjanst}:\n(?:    .*\n)*?    url: \S*mockgw")

    def riktig(tjanst):
        return har(RTJ_UTV, rf"^  {tjanst}:\n(?:    .*\n)*?    url: (?!\S*mockgw)\S+")

    simulerade = re.search(r"^  simulated:\n    systems: *(\S*)", k.las(MOTOR_UTV), re.M)
    system = [s for s in (simulerade.group(1).split(",") if simulerade else []) if s]
    namn = {"polisen": "Polisen", "miljokontoret": "miljökontor", "remissinstans": "övriga remissinstanser", "natev": "NATEV", "daedalos": "Daedalos"}
    simulerat = lista([namn.get(s, s) for s in system])

    def simulerad(s):
        return Villkor(s in system, MOTOR_UTV)

    def inkopplad(s):
        return Villkor(bool(simulerade) and s not in system, MOTOR_UTV)

    modeller = [Path(f).stem for f in k.filer(f"{MOTOR}/bpmn/*.bpmn")]
    laddas = re.search(r"deploy-at-startup: *(\S+)", k.las(MOTOR_UTV))
    i_utv = [Path(m).stem for m in laddas.group(1).split(",")] if laddas else []
    i_drift = re.search(r"\$\{PROCESSMODELLER:-([^}]*)\}", k.las(DRIFT))
    drift = [Path(m).stem for m in i_drift.group(1).split(",")] if i_drift else []

    def process(*m):
        return Villkor(all(x in modeller and x in i_utv for x in m), MOTOR_UTV)

    def i_driften(m):
        if m in drift:
            return "Ingår i driftfilen."
        return f"Avstängd i test och produktion{' tills de riktiga kopplingarna finns' if system else ''}."

    workers = [f for f in k.filer("operaton/*/src/main/**/*Worker.java")
               if "workers-simulated" not in f and re.search(r"^@TopicWorker\(", k.las(f), re.M)]
    migreringar = len(k.filer("rtj-management/src/main/resources/db/migration/*.sql"))
    forbund = len(k.filer("forbund/*.yml"))
    kontroller = len(re.findall(r"^  [\w-]+:\n    name:", k.las(".github/workflows/ci.yml"), re.M))
    brev = [f for f in k.filer("rtj-management/src/main/resources/documents/*.html") if not Path(f).name.startswith("_")]

    return {
        "inloggning": [
            Del("BankID via OneGate", [
                Regel("m", "Testperson väljs. Produktion startar inte utan OneGate.",
                      [har(f"{WEBB}/config/miljo.ts", "SAML_CITIZEN_ENTRY_SSO"), utan(UTV, "SAML_CITIZEN_ENTRY_SSO")]),
                Regel("f", "Riktig inloggning i utveckling.", [har(UTV, "SAML_CITIZEN_ENTRY_SSO")])]),
            Del("AD-inloggning (SAML)", [
                Regel("m", "Testpersoner används i utveckling. Riktig SAML kräver adress och grupper.", [har(UTV, r"SAML_ENTRY_SSO: \S*ingen-idp\.invalid")]),
                Regel("f", "Riktig inloggning i utveckling.", [har(UTV, r"SAML_ENTRY_SSO: (?!\S*invalid)\S+")])]),
        ],
        "webb": [
            Del("Webbingång", [Regel("f", "Gemensamt lösenord i utveckling. Test och produktion går direkt till webben.", [har(UTV, "SITE_PASSWORD"), finns("proxy/Dockerfile")])]),
            Del("Mina sidor och Handläggarstöd", [Regel("f", "React. Ansökningar, tillstånd, tillsyn, anläggningar och fakturaunderlag.",
                                                     [finns("web/frontend/src/routes/citizen/*.tsx"), finns("web/frontend/src/routes/admin/**/*.tsx")])]),
            Del("Webbens backend (BFF)", [Regel("f", "Express. Inloggning, behörighet och en del ärendelogik som bör flytta till ärendetjänsten.", [finns(f"{WEBB}/controllers/*.ts")])]),
            Del("Sessionslager", [Regel("f", "Krypterade filer på volymen. Omstart loggar inte ut.", [har(f"{WEBB}/utils/session-store.ts", "createCipheriv")])]),
            Del("Handläggarlista", [Regel("k", "Testnamn i koden får webbens notiser, även i produktion.", [har(f"{WEBB}/services/notis.service.ts", r"testHandlaggare\(\)")])]),
        ],
        "arende": [
            Del("Ärenden och bilagor", [Regel("f", "Status, historik, anteckningar", modul("core", "attachments", "statushistory", "notes"))]),
            Del("Egen sotning", [Regel("f", "Kontroll, giltighet, återkallelse", modul("types/egensotning"))]),
            Del("Brandfarlig och explosiv vara", [Regel("f", "Ansökan och kontroll", modul("types/brandfarligvara", "types/explosivvara"))]),
            Del("Dokument och mallar", [Regel("f", f"{len(brev)} egna mallar, PDF skapas här", [*modul("documents"), finns("rtj-management/src/main/resources/documents/*.html")])]),
            Del("Tillstånd och beslut", [Regel("f", "Egna tabeller", modul("permit", "decisions"))]),
            Del("Remiss", [Regel("f", "Registreras här, skickas av processen", [*modul("remiss"), har(f"{MOTOR}/bpmn/explosiv-vara.bpmn", "remissinstans-send-remiss")])]),
            Del("Notiser och e-post", [Regel("f", "Statistik. E-post via Messaging eller egen server", [
                *modul("notifications", "statistics", "meddelanden"), har(f"{RTJ}/forbund/Forbund.java", "meddelanden"),
                finns(f"{RTJ}/meddelanden/integration/messaging/*.java"), finns(f"{RTJ}/meddelanden/integration/smtp/*.java")])]),
            Del("Tillsyn och överklagan", [
                Regel("v", "Sparas som anteckningar", [har(f"{WEBB}/controllers/tillsyn.controller.ts", "handelse"),
                                                       Villkor(not finns(f"{RTJ}/**/tillsyn/**/*.java").ok, RTJ)])]),
        ],
        "data": [
            Del("Anläggningar", [Regel("v", "JSON-fil i webbens backend", [har(f"{WEBB}/services/anlaggning.service.ts", r"writeFileSync\(FIL")])]),
            Del("Fakturaunderlag och behörigheter", [Regel("v", "JSON-filer i webbens backend", [
                har(f"{WEBB}/services/fakturering.service.ts", r"writeFileSync\(FIL"), har(f"{WEBB}/services/behorighet.service.ts", r"writeFileSync\(")])]),
            Del("Databas", [Regel("f", f"MariaDB, {migreringar} migreringar via Flyway. Bilagor lagras också här.",
                                  [har(UTV, r"image: mariadb"), finns("rtj-management/src/main/resources/db/migration/*.sql")])]),
            Del("Flera förbund", [Regel("f", f"En fil och en installation per förbund. {forbund} filer finns.", [finns("forbund/*.yml")])]),
        ],
        "motor": [
            Del("Operaton", [Regel("f", "Körs i utveckling, finns i driftfilen.", [har(UTV, r"^  rtjp-operaton:"), har(DRIFT, r"^  operaton:")])]),
            Del("Workers", [Regel("f", f"{len(workers)} riktiga, till exempel beslut, status och e-post.", [Villkor(bool(workers), "operaton/")])]),
            Del("Process: egen sotning", [Regel("f", f"Körs i utvecklingsmiljön. {i_driften('egensotning')}", [process("egensotning")])]),
            Del("Process: brandfarlig och explosiv vara", [Regel("f", f"Körs i utvecklingsmiljön. {i_driften('explosiv-vara')}", [process("brandfarlig-vara", "explosiv-vara")])]),
            Del("Motorns kopplingar", [
                Regel("k", f"Simuleras: {simulerat}.", [Villkor(bool(system), MOTOR_UTV)]),
                Regel("f", "Ingen koppling är simulerad.", [Villkor(bool(simulerade) and not system, MOTOR_UTV)])]),
            Del("Övriga processer", [Regel("s", "Tillsyn, remissvar och överklagan har ingen modell.",
                                           [Villkor(set(modeller) == {"egensotning", "brandfarlig-vara", "explosiv-vara"}, f"{MOTOR}/bpmn")])]),
        ],
        "gemensamma": [
            Del("Citizen", [Regel("m", "Folkbokföring. Nattlig kontroll av flytt finns i koden.", [mockad("citizen")]), Regel("f", "Folkbokföring. Riktig i utveckling.", [riktig("citizen")])]),
            Del("Employee", [Regel("m", "Handläggarens namn och organisation.", [har(UTV, r"EMPLOYEE_MOCK_BASE_URL: \S*mockgw")]),
                             Regel("f", "Handläggarens namn och organisation. Riktig i utveckling.", [utan(UTV, "EMPLOYEE_MOCK_BASE_URL")])]),
            Del("LegalEntity, firmatecknare", [Regel("m", "Vilka företag sökanden får företräda.", [har(f"{WEBB}/services/engagement.service.ts", "engagements/person"), har(UTV, r"^      API_BASE_URL: \S*mockgw")]),
                                               Regel("f", "Vilka företag sökanden får företräda. Riktig i utveckling.", [har(UTV, r"^      API_BASE_URL: (?!\S*mockgw)\S+")])]),
            Del("Messaging", [Regel("m", "E-post loggas. Kan skickas till utvecklingsadressen.", [mockad("messaging"), har(MOCK, "EPOST_OMDIRIGERAS_TILL")]),
                              Regel("f", "Riktig i utveckling, bara till utvecklingsadressen.", [riktig("messaging")])]),
            Del("Eneo, granskning", [Regel("f", "Läser intyg och brandskydd. Riktig i utveckling.", [riktig("eneo"), har(UTV, r"ENEO_URL: \$\{ENEO_URL")]),
                                     Regel("m", "Läser intyg och brandskydd. Simulerad i utveckling.", [mockad("eneo")])]),
            Del("Eneo, hjälp", [Regel("k", "Svar ur en inbyggd lista. Anropet saknar token.", [har(f"{WEBB}/controllers/behorighet.controller.ts", r"await fetch\(`\$\{API_BASE_URL\}/eneo/hjalp"), har(MOCK, r"eneo\\/hjalp")])]),
            Del("Bolagsdata", [Regel("k", "Uppgifter per företag. Anropet saknar token.", [har(f"{WEBB}/controllers/anlaggning.controller.ts", r"await fetch\(`\$\{API_BASE_URL\}/legalentity")])]),
            Del("Party", [Regel("s", "Gemensamt id för person och företag. Nämns i beslut B5.", [ingenstans(r"/party/|party-api|partyclient")])]),
            Del("Party Assets", [Regel("s", "Register över gällande tillstånd. Nämns i beslut B5.", [ingenstans(r"party-?assets")])]),
            Del("Billing Preprocessor", [Regel("s", "Tar emot fakturaunderlag.", [ingenstans(r"billing-?preprocessor")])]),
        ],
        "externa": [
            Del("Lantmäteriet, fastighet", [Regel("m", "Klienten går direkt, inte via WSO2. Behöver avtal och nycklar.", [har(RTJ_UTV, r"registerbeteckning:\n\s+url: \S*mockgw")]),
                                            Regel("f", "Klienten går direkt, inte via WSO2. Riktig i utveckling.", [har(RTJ_UTV, r"registerbeteckning:\n\s+url: (?!\S*mockgw)\S+")])]),
            Del("Lantmäteriet, lagfart", [Regel("k", "Fast lista med ägare. Annan produkt än beteckningen.", [har(f"{WEBB}/controllers/anlaggning.controller.ts", "/lantmateriet/agare"), har(MOCK, "LAGFARNA")])]),
            Del("Alkohol och tobak", [Regel("k", "Remissen skapas här, svaret når inte Draken AoT.", [har(f"{WEBB}/controllers/remiss.controller.ts", "/aot/remisser"), har(MOCK, r"\\/aot\\/remisser")])]),
            Del("Daedalos", [
                Regel("k", "Samma insatsrapport oavsett nummer. Tillstånd registreras inte.", [simulerad("daedalos"), har(MOCK, "insatsrapport")]),
                Regel("k", "Tillstånd registreras. Samma insatsrapport oavsett nummer.", [inkopplad("daedalos"), har(MOCK, "insatsrapport")], "Delvis mockat")]),
            Del("Raindance", [Regel("k", "En fil skapas men skickas inte.", [har(f"{WEBB}/controllers/fakturering.controller.ts", r"Raindance i .*\(simulerat\)")])]),
            Del("NATEV", [
                Regel("k", "Påhittad referens i stället för registrering.", [simulerad("natev")]),
                Regel("k", "Processen registrerar. För hand blir det en påhittad referens.", [inkopplad("natev"), har(f"{WEBB}/controllers/tillstand.controller.ts", r"`NATEV-.*Math\.random")], "Delvis mockat"),
                Regel("f", "Tillståndet registreras av processen.", [inkopplad("natev"), utan(f"{WEBB}/controllers/tillstand.controller.ts", r"`NATEV-.*Math\.random")])]),
            Del("Länsstyrelsen", [Regel("k", "Påhittat diarienummer vid överklagande.", [har(f"{WEBB}/controllers/overklagan.controller.ts", "/domstol/overlamning"), har(MOCK, r"domstol\\/overlamning")])]),
            Del("Sotarens kontroller", [Regel("k", "Underkänd kontroll utlöses med en knapp.", [har("web/frontend/src/components/EgenSotningTillagg.tsx", r'simuleraBevakning\(.*"BSK_UNDERKAND"')])]),
            Del("Polisen och miljökontor", [
                Regel("k", "Remissen skickas från processen, men mottagaren är simulerad.", [simulerad("polisen"), simulerad("miljokontoret")]),
                Regel("f", "Remissen skickas från processen.", [inkopplad("polisen"), inkopplad("miljokontoret")]),
                Regel("k", f"Simuleras fortfarande: {lista([namn[s] for s in ('polisen', 'miljokontoret') if s in system])}.", [Villkor(bool(simulerade), MOTOR_UTV)], "Delvis mockat")]),
            Del("Ritz och äldre ärenden", [Regel("s", "Koppling och flytt av gamla ärenden. Sparat från sprinten.", [ingenstans(r"ritz-?(?:api|client|url|integration)|integration[./]ritz")])]),
        ],
        "drift": [
            Del("Automatiska tester", [Regel("f", f"{kontroller} kontroller på GitHub vid varje ändring.", [Villkor(kontroller > 0, ".github/workflows/ci.yml")])]),
            Del("Utvecklingsmiljö", Manuell("f", "Driftsatt i Dokploy.", "2026-12-30")),
            Del("E-postspärr", [Regel("f", "Bara produktion når riktiga mottagare.", [
                har(f"{RTJ}/meddelanden/service/MeddelandeService.java", "omdirigeraTill"), har(RTJ_UTV, r"omdirigera-till: \$\{EPOST_OMDIRIGERAS_TILL")])]),
            Del("Test och produktion", Manuell("m", "Driftfil finns. Inte provad med riktiga tjänster.", "2026-12-30", "Förberett")),
            Del("Skydd mellan tjänster", [Regel("f", "Stängt nät och en egen nyckel per anropare.", [
                har(DRIFT, r"databaser:\n    internal: true"), har(DRIFT, "NYCKEL_WEBB"), *modul("anropare"), finns("operaton/operaton-core/src/main/**/CallerKeyFilter.java")])]),
            Del("Arkiv och gallring", Manuell("s", "Sparat från sprinten.", "2026-12-30")),
            Del("Åtkomstlogg, viruskontroll", [Regel("s", "Vem läste vad, och kontroll av filer.", [ingenstans(r"åtkomstlogg|clamav|viruskontroll")])]),
            Del("Backup och övervakning", Manuell("s", "Med provad återläsning och larm.", "2026-12-30")),
        ],
    }


# Ritningen: samma lager som i målarkitekturen, uppifrån och ned.
BREDD, HOJD = 1480, 1892
OVERSKRIFT = {"inloggning": "Inloggning", "webb": "Webben", "arende": "Ärendetjänsten", "data": "Ärendetjänsten, data", "motor": "Processmotor",
              "gemensamma": "Kommunens tjänster", "externa": "Andra system och myndigheter", "drift": "Drift och säkerhet"}


def rader(text: str, bredd: float, tecken: float) -> list[str]:
    ut, rad = [], ""
    for ord in text.split():
        if rad and len(f"{rad} {ord}") * tecken > bredd:
            ut.append(rad)
            rad = ord
        else:
            rad = f"{rad} {ord}".strip()
    return [*ut, rad]


class Ritning:
    def __init__(self):
        self.ut: list[str] = []
        self.trangt: list[str] = []

    def ruta(self, x, y, w, h, d: Del):
        self.ut.append(f'<g class="b {d.lage}"><rect x="{x}" y="{y}" width="{w}" height="{h}" rx="3"/>'
                       f'<text class="tag" x="{x + 12}" y="{y + 19}">{escape(d.etikett or LAGE[d.lage])}</text>')
        yy = y + 38
        for rad in rader(d.titel, w - 22, 8.0):
            self.ut.append(f'<text class="t" x="{x + 12}" y="{yy}">{escape(rad)}</text>')
            yy += 18
        yy += 1
        for rad in rader(d.text, w - 22, 6.5):
            self.ut.append(f'<text class="d" x="{x + 12}" y="{yy}">{escape(rad)}</text>')
            yy += 16
        if yy - 10 > y + h:
            self.trangt.append(d.titel)
        self.ut.append("</g>")

    def lager(self, x, y, w, h, titel, under, indrag=16):
        self.ut.append(f'<rect class="z" x="{x}" y="{y}" width="{w}" height="{h}" rx="4"/>'
                       f'<text class="zt" x="{x + indrag}" y="{y + 27}">{escape(titel)}<tspan class="zs" dx="12">{escape(under)}</tspan></text>')

    def pil(self, punkter, text="", x=0, y=0, saknas=False, slut=False, bada=False):
        m = "am" if saknas else "ab"
        self.ut.append(f'<polyline class="a{" miss" if saknas else ""}" points="{punkter}" marker-end="url(#{m})"{f" marker-start=\"url(#{m})\"" if bada else ""}/>')
        for i, rad in enumerate(text.split("|") if text else []):
            self.ut.append(f'<text class="al{" missl" if saknas else ""}" x="{x}" y="{y + i * 15}" text-anchor="{"end" if slut else "start"}">{escape(rad)}</text>')

    def person(self, x, titel, text):
        self.ut.append(f'<g class="p"><rect x="{x}" y="30" width="270" height="62" rx="31"/><circle cx="{x + 34}" cy="54" r="7"/><path d="M{x + 21} 76a13 12 0 0 1 26 0z"/>'
                       f'<text class="t" x="{x + 60}" y="58">{titel}</text><text class="d" x="{x + 60}" y="76">{text}</text></g>')


def rita(k: Kod, d: dict[str, list[Del]]) -> Ritning:
    r = Ritning()
    r.person(40, "Sökande", "Privatperson eller företag")
    r.person(340, "Handläggare och chef", "Räddningstjänsten")
    for x, w, del_ in zip((850, 1150), (270, 290), d["inloggning"]):
        r.ruta(x, 16, w, 92, del_)

    r.lager(30, 160, 1420, 196, "Webben", "det enda som användarna når")
    for (x, w), del_ in zip(((50, 230), (330, 270), (680, 300), (1030, 190), (1240, 190)), d["webb"]):
        r.ruta(x, 204, w, 132, del_)
    r.pil("175,92 175,156")
    r.pil("475,92 475,156")
    r.pil("280,270 326,270")
    r.pil("600,270 676,270", "/api", 622, 262)
    r.pil("980,270 1026,270")
    r.pil("900,204 900,112", "inloggning", 890, 146, slut=True)
    r.pil("960,204 960,132 1295,132 1295,112")

    r.lager(30, 420, 890, 400, "Ärendetjänsten, rtj-management", "Java, en modul per område")
    r.lager(950, 420, 500, 400, "Processmotor", "styr ärendets steg")
    nyckel = k.har(DRIFT, "NYCKEL_WEBB").ok
    r.pil("830,336 830,416", "egen nyckel" if nyckel else "Anropen saknar inloggning|mellan tjänsterna", 818, 392 if nyckel else 378, saknas=not nyckel, slut=True)
    r.pil("935,336 935,880", "även direkt från|webbens backend", 925, 848, slut=True)
    for i, del_ in enumerate(d["arende"]):
        r.ruta(50 + (i % 4) * 214, 464 + (i // 4) * 106, 204, 96, del_)
    for i, del_ in enumerate(d["data"]):
        r.ruta(50 + i * 214, 676, 204, 124, del_)
    for (x, y, h), del_ in zip(((970, 464, 84), (1210, 464, 84), (970, 556, 130), (1210, 556, 130), (970, 694, 116), (1210, 694, 116)), d["motor"]):
        r.ruta(x, y, 220, h, del_)

    r.ut.append('<g class="gw"><rect x="100" y="884" width="1350" height="62" rx="3"/><text class="t" x="122" y="911">WSO2, API-gateway</text>'
                '<text class="d" x="122" y="931">I utveckling svarar mockgw i stället för WSO2. Test och produktion har inställningar och behöver adresser och nycklar.</text></g>')
    r.pil("480,820 480,880", "uppslag, e-post, AI-granskning", 492, 856)
    r.pil("1200,820 1200,880", "processerna går vidare till Operaton", 1212, 856, bada=True)

    r.lager(100, 990, 1350, 300, "Kommunens gemensamma tjänster", "de flesta nämns i beslut B5")
    r.pil("775,946 775,986")
    for i, del_ in enumerate(d["gemensamma"]):
        r.ruta(120 + (i % 5) * 264, 1034 + (i // 5) * 124, 250, 112, del_)

    r.lager(30, 1350, 1420, 300, "Andra system och myndigheter", "en ny integration per system om inget annat anges", 50)
    r.pil("1301,1270 1301,1390", "underlag till faktura", 1309, 1328, saknas=True)
    r.pil("100,915 64,915 64,1346", "nya integrationer", 74, 1328, saknas=True)
    r.pil("40,820 40,1390")
    for i, del_ in enumerate(d["externa"]):
        r.ruta(50 + (i % 5) * 278, 1394 + (i // 5) * 124, 264, 112, del_)

    r.lager(30, 1680, 1420, 196, "Drift, säkerhet och information", "gäller hela lösningen")
    for i, del_ in enumerate(d["drift"]):
        r.ruta(50 + i * 174, 1724, 162, 132, del_)
    return r


STIL = """<style>
:root{--text:#1a1f2b;--sekundar:#4a5160;--linje:#d5d8dd;--kort:#fff;color-scheme:light}
*{box-sizing:border-box}
body{margin:0;background:#f5f6f7;color:var(--text);font:1rem/1.6 Mulish,system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
main{max-width:94.5rem;margin:0 auto;padding:2rem 1.25rem 3rem}
h1{font-size:1.9rem;line-height:1.2;margin:0 0 .5rem}.ingress{color:var(--sekundar);max-width:46rem;margin:0 0 1.5rem}
details{background:var(--kort);border:1px solid var(--linje);border-radius:.75rem;padding:1rem 1.25rem}summary{cursor:pointer;font-weight:600}
.tabellram{overflow-x:auto;margin-top:1rem}table{border-collapse:collapse;width:100%;font-size:.95rem}th,td{border:1px solid var(--linje);padding:.55rem .75rem;text-align:left;vertical-align:top}th{background:#eceef1}
.nyckel{display:flex;flex-wrap:wrap;gap:.5rem 1.5rem;padding:0;margin:0 0 1.5rem;list-style:none;font-size:.95rem}
.nyckel li{display:flex;gap:.55rem;align-items:center}.nyckel svg{flex:none;width:28px;height:20px}
.bildram{overflow-x:auto;border:1px solid var(--linje);border-radius:.75rem;background:var(--kort);padding:.75rem}
.bild{display:block;width:100%;min-width:1180px;height:auto}
.bild text{fill:var(--text)}.z{fill:#e6e9ed}.zt{font-size:18px;font-weight:700}.zs{font-size:14px;font-weight:400}
.b rect{fill:#fff;stroke:var(--text);stroke-width:1.4}.b.v rect{stroke-dasharray:6 4}.b.m rect{fill:#f3cf6b}.b.k rect{fill:#e8954a}
.b.s rect{fill:#b93219;stroke:#b93219}.b.s text{fill:#fff}.b.o rect{fill:#e6e3f3;stroke:#3f3a72;stroke-width:3;stroke-dasharray:3 3}
.tag{font-size:12.5px;font-weight:600}.t{font-size:15.5px;font-weight:700}.d{font-size:13px}
.p rect{fill:none;stroke:var(--text);stroke-width:1.4}.p circle,.p path{fill:var(--text)}.gw rect{fill:#f3cf6b;stroke:var(--text);stroke-width:1.4}
.a{fill:none;stroke:var(--text);stroke-width:1.7}.a.miss{stroke:#a82c15;stroke-dasharray:6 4}.mb{fill:var(--text)}.mm{fill:#a82c15}.al{font-size:13px}.bild .missl{fill:#a82c15;font-weight:600}
td code{overflow-wrap:anywhere;font-size:.85em}
</style>"""


def sida(k: Kod, idag: datetime.date) -> tuple[str, list[str]]:
    """Sidan, och de delar som någon måste se över."""
    delar = bild_delar(k)
    ritning = rita(k, delar)
    alla = [d for grupp in delar.values() for d in grupp]
    antal = {lage: sum(d.lage == lage for d in alla) for lage in LAGE}
    nyckel = "".join(
        f'<li><svg class="b {lage}" viewBox="0 0 28 20" aria-hidden="true"><rect x="2" y="2" width="24" height="16" rx="2"/></svg>'
        f'<span><strong>{LAGE[lage]}</strong> ({n}): {FORKLARING[lage]}</span></li>' for lage, n in antal.items() if n)
    tabell = "".join(
        f'<tr><td>{OVERSKRIFT[g]}</td><td>{escape(d.titel)}</td><td>{escape(d.etikett or LAGE[d.lage])}</td><td>{escape(d.text)}</td>'
        f'<td>{f"Satt för hand, kontrollerad {d.kontrollerad}" if d.kontrollerad else "<br>".join(f"<code>{escape(u)}</code>" for u in d.underlag)}</td></tr>'
        for g, grupp in delar.items() for d in grupp)
    manuella = [f"{d.titel} ({d.kontrollerad})" for d in alla if d.kontrollerad]
    marken = "".join(f'<marker id="{i}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse"><path class="{c}" d="M0 0L10 5L0 10z"/></marker>'
                     for i, c in (("ab", "mb"), ("am", "mm")))
    innehall = f"""<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Lösningsbilden – Räddningstjänsten</title>
{STIL}
</head>
<body>
<main>
<h1>Lösningsbilden</h1>
<p class="ingress">Alla delar i lösningen och hur långt de har kommit i utvecklingsmiljön. Bilden läses ur koden vid varje bygge där den har ändrats. Den här byggdes {idag.isoformat()}.</p>
<ul class="nyckel">{nyckel}</ul>
<div class="bildram" tabindex="0" role="region" aria-label="Lösningsbilden, kan rullas i sidled">
<svg class="bild" viewBox="0 0 {BREDD} {HOJD}" role="img" aria-label="Lösningens delar i lager: webb, ärendetjänst, processmotor, kommunens tjänster, andra system och drift. Samma uppgifter finns i listan under bilden."><defs>{marken}</defs>{"".join(ritning.ut)}</svg>
</div>
<p>Streckade röda pilar är kopplingar som saknas. Den långa pilen till vänster är anropet från ärendetjänsten direkt till Lantmäteriet.</p>
<p>Det här går inte att läsa ur koden utan sätts för hand, med datum för senaste kontroll: {escape(lista(manuella))}.</p>
<details><summary>Alla delar som lista, med filerna som märkningen bygger på</summary>
<div class="tabellram"><table><thead><tr><th scope="col">Lager</th><th scope="col">Del</th><th scope="col">Läge</th><th scope="col">Beskrivning</th><th scope="col">Underlag</th></tr></thead><tbody>{tabell}</tbody></table></div></details>
</main>
</body>
</html>
"""
    fel = [f"{d.titel}: ingen regel stämmer med koden. Se över {', '.join(d.underlag)} och regeln i losningsbild/losningsbild.py." for d in alla if d.lage == "o"]
    fel += [f"{t}: texten får inte plats i rutan. Korta den i losningsbild/losningsbild.py." for t in ritning.trangt]
    return innehall, fel


if __name__ == "__main__":
    resultat, att_se_over = sida(Kod(), datetime.date.today())
    for rad in att_se_over:
        print(rad, file=sys.stderr)
    if "--kontrollera" in sys.argv[1:]:
        print("Lösningsbilden stämmer med koden." if not att_se_over else f"{len(att_se_over)} delar måste ses över.")
        sys.exit(1 if att_se_over else 0)
    # Ett bygge stoppas aldrig: delarna visas som "Behöver kontrolleras".
    UT.write_text(resultat, encoding="utf-8")
    print("Klart:", UT.name)
