import { useEffect, useState } from "react";
import {
  Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, FormGroup, Link, MenuItem, Paper, Stack, TextField, Typography,
} from "@mui/material";
import { CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import type { ErrandDetail, TillstandHandling } from "@/api/api-service";
import { adminAttachmentDownloadUrl, tillstandSteg, tillstandStegMedFiler } from "@/api/api-service";
import { FilVal } from "./FilVal";
import { Saknas } from "@/components/Saknas";
import { useAuth } from "@/auth/AuthContext";
import { apiErrorMessage } from "@/utils/apiError";
import { REMISSINSTANS, ROLL, slagForTyp, UTFALL } from "@/utils/tillstand";

/**
 * Nästa steg för ett tillstånd (Nytt i tjänsten), enligt MRF:s riktlinje och processbeskrivning LBE (rev. 2026).
 * Handläggaren väljer själv ordningen; panelen visar läget, handläggningstiden (tre månader, 17 § FBE) och föreslår
 * nästa steg. Avslag kvalitetsgranskas av en kollega.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const omDagar = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const plusDagar = (d: string, n: number) => new Date(new Date(d).getTime() + n * 86400000).toISOString().slice(0, 10);
/** Samråd per kommun enligt riktlinjens bilaga A. */
const SAMRAD: Record<string, string> = {
  Sundsvall: "Sundsvall: miljökontoret vill ha cisterner för diesel, eldnings- och spillolja, tankstationer, hantering i vattenskyddsområde och försäljningsställen (miljonamnden@sundsvall.se).",
  Timrå: "Timrå: alla tillståndsärenden på remiss till miljökontoret (miljo@timra.se), och en kopia av beslutet.",
  Ånge: "Ånge: alla tillståndsärenden på remiss till bygg- och miljökontoret (bygg.miljonamnden@ange.se). De meddelar inom fem dagar om de vill yttra sig.",
};
const AVSYN: Record<string, string> = { INGA_BRISTER: "Inga brister: villkoren är uppfyllda", BRISTER: "Brister: föreläggande med krav på åtgärd", ALLVARLIGA: "Allvarliga brister: hantering får inte påbörjas, tillståndet återkallas" };

/** Standardtext för motivering vid bifall (punkt 36), som handläggaren justerar. */
const STANDARDTEXT: Record<string, string> = {
  "explosiv-vara": "Sökanden har visat att hanteringen kan ske på ett säkert sätt och att föreståndare och övriga personer är lämpliga. Polismyndigheten har inte haft något att erinra. Förutsättningarna för tillstånd enligt 18 § lagen om brandfarliga och explosiva varor är därmed uppfyllda.",
  "brandfarlig-vara": "Sökanden har visat att hanteringen kan ske på ett säkert sätt och att föreståndaren har tillräcklig kompetens och befogenheter. Förutsättningarna för tillstånd enligt 18 § lagen om brandfarliga och explosiva varor är därmed uppfyllda.",
};

/** Föreslagen motivering per utfall. Handläggaren justerar den efter ärendet. */
function foreslagenMotivering(utfall: string, slag: string | undefined, ejLampliga: string): string {
  const bifall = slag ? STANDARDTEXT[slag] : "";
  switch (utfall) {
    case "BIFALL":
      return bifall;
    case "BIFALL_MED_VILLKOR":
      return `${bifall} För att hanteringen ska kunna ske på ett säkert sätt förenas tillståndet med villkor.`;
    case "AVSLAG":
      return ejLampliga
        ? `Tillstånd kan inte beviljas eftersom ${ejLampliga} inte har bedömts som lämplig enligt 19 § lagen om brandfarliga och explosiva varor.`
        : "Ansökan avslås eftersom sökanden inte har visat att hanteringen kan ske på ett säkert sätt. [Ange vilka krav som inte är uppfyllda.]";
    case "AVSLAG_MED_FORBUD":
      return `${ejLampliga ? `Tillstånd kan inte beviljas eftersom ${ejLampliga} inte har bedömts som lämplig enligt 19 § lagen om brandfarliga och explosiva varor.` : "Ansökan avslås eftersom hanteringen inte kan ske på ett säkert sätt. [Ange vilka krav som inte är uppfyllda.]"} Hantering av varorna förbjuds med stöd av 25 § lagen om brandfarliga och explosiva varor. Förbudet hävs när [ange vilka åtgärder som krävs].`;
    case "AVSKRIVS":
      return "Ansökan avskrivs eftersom [ange skäl, till exempel att sökanden har återkallat ansökan eller inte kompletterat i tid].";
    default:
      return "";
  }
}

const VILLKOR: Record<string, string> = {
  "explosiv-vara": "Förrådet ska vara låst och larmat. Föreståndaren ska vara närvarande vid uttag. Förteckning över varor ska föras och kunna visas vid tillsyn.",
  "brandfarlig-vara": "Cisternerna ska kontrolleras enligt gällande föreskrifter. Släckutrustning ska finnas vid varje pump. Föreståndaren ska anmäla ändringar i hanteringen till räddningstjänsten.",
};

function Steg({ klar, rubrik, children }: { klar: boolean; rubrik: string; children?: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ py: 1 }}>
      {klar ? <CheckCircle color="success" aria-label="Klart" /> : <RadioButtonUnchecked color="disabled" aria-label="Inte klart" />}
      <Box sx={{ flex: 1 }}>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>{rubrik}</Typography>
        {children}
      </Box>
    </Stack>
  );
}

export function NastaSteg({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const { user } = useAuth();
  const lage = data.tillstandLage;
  const slag = slagForTyp(data.errand.typeSlug);
  const explosiv = slag === "explosiv-vara";
  const id = data.errand.id!;
  const jag = user?.username ?? "";
  const kanAndra = user?.role === "editor";
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const [kompl, setKompl] = useState("");
  const [visaKompl, setVisaKompl] = useState(false);
  const [kanal, setKanal] = useState("TELEFON");
  const [anteckning, setAnteckning] = useState("");
  const [visaForel, setVisaForel] = useState(false);
  const [forelText, setForelText] = useState("");
  const [forelDatum, setForelDatum] = useState(omDagar(14));
  const [visaForl, setVisaForl] = useState(false);
  const [forlSkal, setForlSkal] = useState("");
  const [tillsynDatum, setTillsynDatum] = useState("");
  const [visaUndantag, setVisaUndantag] = useState(false);
  const [undantag, setUndantag] = useState("Ansökan gäller en mindre ändring av mängder i befintligt tillstånd. Tillståndstiden blir densamma som tidigare.");
  const [paverkarInte, setPaverkarInte] = useState(false);
  const [avsynUtfall, setAvsynUtfall] = useState("INGA_BRISTER");
  const kommun = data.anlaggning?.kommun ?? "";
  const kandKommun = kommun in SAMRAD;
  const [remiss, setRemiss] = useState({
    instans: explosiv ? "POLIS" : "MILJOKONTOR",
    recipient: explosiv ? "Polismyndigheten (registrator.nord@polisen.se)" : kommun === "Timrå" ? "Miljökontoret, Timrå kommun" : kommun === "Ånge" ? "Bygg- och miljökontoret, Ånge kommun" : kommun === "Sundsvall" ? "Miljökontoret, Sundsvalls kommun" : "",
    dueAt: omDagar(21),
  });
  const [svar, setSvar] = useState<Record<string, string>>({});
  const [utfall, setUtfall] = useState(data.tillstandLage?.anlaggning === "NY" ? "BIFALL_MED_VILLKOR" : "BIFALL");
  const [villkor, setVillkor] = useState(slag ? VILLKOR[slag] : "");
  // Ny anläggning: tillståndet förses i normalfallet med villkor om avsyning (16 § FBE, riktlinjen 3.8.2).
  const [avsynKravs, setAvsynKravs] = useState(data.tillstandLage?.anlaggning === "NY");
  const [motivering, setMotivering] = useState(foreslagenMotivering(data.tillstandLage?.anlaggning === "NY" ? "BIFALL_MED_VILLKOR" : "BIFALL", slag, ""));
  // Den senast föreslagna texten. Så länge handläggaren inte har ändrat motiveringen följer den utfallet.
  const [foreslagen, setForeslagen] = useState(foreslagenMotivering(data.tillstandLage?.anlaggning === "NY" ? "BIFALL_MED_VILLKOR" : "BIFALL", slag, ""));
  const [beslutsbilagor, setBeslutsbilagor] = useState<string[]>([]);
  const [provMotivering, setProvMotivering] = useState<Record<string, string>>({});
  const [avsynDatum, setAvsynDatum] = useState(new Date().toISOString().slice(0, 10));
  const [avsynText, setAvsynText] = useState("");
  const [avsynFiler, setAvsynFiler] = useState<File[]>([]);
  const [granskKommentar, setGranskKommentar] = useState("");
  const [remissFiler, setRemissFiler] = useState<File[]>([]);
  const [remissValda, setRemissValda] = useState<string[]>([]);
  const [svarFiler, setSvarFiler] = useState<Record<string, File[]>>({});

  // När ingen föreståndare är godkänd kan tillstånd inte beviljas: avslag med förbud föreslås, med en motivering
  // som utgår från prövningen. Ligger före den tidiga returen, eftersom hooks alltid ska anropas.
  const foreståndare = data.stakeholders.filter((p) => p.role === "RESPONSIBLE_PERSON");
  const ingenForestandareTidigt = foreståndare.length > 0 && foreståndare.every((p) => lage?.provningar?.[p.id ?? ""]) && !foreståndare.some((p) => lage?.provningar?.[p.id ?? ""]?.godkand);
  const hindrarTidigt = ingenForestandareTidigt ? foreståndare : [];
  useEffect(() => {
    const namn = hindrarTidigt.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ");
    const nyttUtfall = hindrarTidigt.length > 0 && (utfall === "BIFALL" || utfall === "BIFALL_MED_VILLKOR") ? "AVSLAG_MED_FORBUD" : utfall;
    const text = foreslagenMotivering(nyttUtfall, slag, namn);
    setUtfall(nyttUtfall);
    if (motivering === foreslagen) setMotivering(text);
    setForeslagen(text);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hindrarTidigt.length]);

  if (!lage) return null;

  async function gor(steg: string, body: Record<string, unknown> = {}, filer?: File[], efter?: () => void) {
    setArbetar(true);
    setFel(null);
    try {
      if (filer) {
        await tillstandStegMedFiler(id, steg, Object.fromEntries(Object.entries(body).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)])), filer);
      } else {
        await tillstandSteg(id, steg, body);
      }
      efter?.();
      onAndrad();
    } catch (e) {
      setFel(apiErrorMessage(e, "Steget kunde inte genomföras."));
    } finally {
      setArbetar(false);
    }
  }
  const lankar = (lista?: TillstandHandling[]) =>
    (lista ?? []).length > 0 && (
      <Typography variant="body2" component="div">
        {(lista ?? []).map((b, i) => (
          <span key={b.id}>{i > 0 && ", "}<Link href={adminAttachmentDownloadUrl(id, b.id)} target="_blank" rel="noopener">{b.namn}</Link></span>
        ))}
      </Typography>
    );
  // Handlingar som kan skickas med en remiss: ansökans bilagor och handläggarens egna, inte beslut.
  const valbara = data.attachments.filter((a) => a.id && a.category !== "DECISION");

  const tilldelad = data.errand.assignedUserId;
  const oppnaRemisser = lage.remisser.filter((r) => r.status !== "RESPONDED");
  const polisKlar = !explosiv || lage.remisser.some((r) => r.instans === "POLIS" && r.status === "RESPONDED");
  const forslag = lage.forslag;
  // Personer som lämplighetsprövas: föreståndare, deltagare och PBI (19 a § LBE). För brandfarlig vara bedöms föreståndaren.
  const personer = data.stakeholders.filter((s) => ["RESPONSIBLE_PERSON", "PARTICIPANT", "SIGNIFICANT_INFLUENCE"].includes(s.role ?? ""));
  const oprovade = personer.filter((p) => !lage.provningar[p.id ?? ""]);
  // Riktlinjen 3.9.3 och processkartan: den som inte godkänns får ett eget avslag. Handläggaren bedömer om det påverkar
  // tillståndet. Utan godkänd föreståndare kan tillstånd inte beviljas.
  const ejGodkanda = personer.filter((p) => lage.provningar[p.id ?? ""]?.godkand === false);
  const ejGodkandaNamn = ejGodkanda.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ");
  const hindrar = hindrarTidigt;
  const hindrarNamn = hindrar.map((p) => [p.firstName, p.lastName].filter(Boolean).join(" ")).join(", ");
  const nyAnlaggning = lage.anlaggning === "NY";
  const kt = lage.koppladTillsyn;
  // Befintlig anläggning: tillsyn med platsbesök inleds parallellt (riktlinjen 3.8.1), om inte ett undantag är motiverat.
  const tillsynKlar = nyAnlaggning || !!lage.tillsynUndantag || !!(kt && (kt.protokoll || kt.beslutad));
  const forstaKontroll = plusDagar(data.errand.created ?? new Date().toISOString(), 21);
  const kraverGranskning = lage.kraverGranskningVid.includes(utfall);
  const bifall = utfall === "BIFALL" || utfall === "BIFALL_MED_VILLKOR";
  const beslut = lage.beslut;
  const beviljat = data.errand.status === "DECIDED";
  const tillbaka = lage.senasteGranskning && lage.senasteGranskning.godkand === false && !forslag ? lage.senasteGranskning : null;

  // Föreslaget nästa steg: första som inte är gjort. Handläggaren kan ändå välja en annan ordning.
  const forslagNasta =
    lage.beslutad ? (beviljat && beslut?.avsynKravs && !lage.uppfoljning.avsyning ? "Genomför avsyningen" : beviljat && explosiv && !lage.uppfoljning.natev ? "Registrera tillståndet i NATEV" : null)
    : tilldelad !== jag && !tilldelad ? "Tilldela ärendet"
    : explosiv && !lage.remisser.some((r) => r.instans === "POLIS") ? "Underrätta Polismyndigheten och begär yttrande om lämplighet (14 § FBE)"
    : !explosiv && lage.remisser.length === 0 && !kandKommun ? "Kontrollera vilken kommun anläggningen ligger i, och skicka remiss till kommunens miljökontor"
    : !explosiv && lage.remisser.length === 0 && kommun !== "Sundsvall" ? `Skicka remiss till ${kommun === "Ånge" ? "bygg- och miljökontoret" : "miljökontoret"} (alla ärenden i ${kommun})`
    : lage.forelaggandeKomplettering?.passerat ? "Sista dag för kompletteringen har passerat: besluta på befintligt underlag"
    : !lage.fullstandigDatum ? "Bedöm om ansökan är fullständig"
    : !nyAnlaggning && !kt && !lage.tillsynUndantag ? "Inled tillsyn enligt 21 § LBE (befintlig anläggning)"
    : oppnaRemisser.length > 0 ? "Registrera remissvar"
    : !tillsynKlar ? "Gör tillsynsbesöket och spara protokollet i den kopplade tillsynen"
    : oprovade.length > 0 ? (explosiv ? "Lämplighetspröva personerna" : "Bedöm föreståndaren")
    : hindrar.length > 0 && !forslag ? "Föreslå avslag med förbud, som kvalitetsgranskas av en kollega"
    : !forslag ? "Fatta beslut"
    : forslag.av === jag ? "Vänta på kvalitetsgranskning av en kollega"
    : "Kvalitetsgranska beslutsförslaget";

  const avst = arbetar || !kanAndra;

  return (
    <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }} component="section" aria-labelledby="nasta-steg">
      <Stack direction="row" justifyContent="space-between" alignItems="center" spacing={2}>
        <Typography id="nasta-steg" variant="h6" component="h2">Nästa steg</Typography>
        <Chip size="small" label="Nytt i tjänsten" />
      </Stack>

      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1, mb: 2 }} flexWrap="wrap" useFlexGap>
        <Chip size="small" variant="outlined" label={tilldelad ? `Handläggare: ${tilldelad === jag ? "du" : tilldelad}` : "Ingen handläggare"} />
        <Chip
          size="small"
          color={lage.dagarKvar == null ? "default" : lage.dagarKvar < 14 ? "warning" : "success"}
          label={lage.fristDatum ? `Beslut senast ${sv(lage.fristDatum)} (${lage.dagarKvar} dagar kvar)${lage.forlangning ? ", förlängd" : ""}` : "Handläggningstiden (tre månader) startar när ansökan är fullständig"}
        />
        <Chip size="small" variant="outlined" label={nyAnlaggning ? "Ny anläggning" : "Befintlig anläggning"} />
        {!lage.fullstandigDatum && !lage.beslutad && <Chip size="small" variant="outlined" label={`Första kontroll senast ${sv(forstaKontroll)}`} />}
      </Stack>

      {forslagNasta && <Alert severity="info" sx={{ mb: 2 }}>Föreslaget nästa steg: <strong>{forslagNasta}</strong>. Du kan välja en annan ordning.</Alert>}
      {!kanAndra && <Alert severity="warning" sx={{ mb: 2 }}>Du har läsbehörighet och kan inte handlägga.</Alert>}
      {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}

      <Stack divider={<Divider flexItem />}>
        <Steg klar={!!tilldelad} rubrik="Handläggare">
          {tilldelad !== jag && !lage.beslutad && <Button size="small" variant="outlined" disabled={avst} onClick={() => gor("tilldela")}>Tilldela mig</Button>}
        </Steg>

        <Steg klar={lage.remisser.length > 0 && oppnaRemisser.length === 0 && polisKlar} rubrik={explosiv ? "Underrättelse och yttrande från Polismyndigheten (14 § FBE)" : "Samråd och remiss"}>
          <Stack spacing={1}>
            {!lage.beslutad && lage.remisser.length === 0 && (
              <Typography variant="body2" color="text.secondary">
                {explosiv
                  ? "Underrätta Polismyndigheten direkt när ansökan kommit in och begär yttrande om personernas lämplighet. Svarstid tre veckor."
                  : `${SAMRAD[kommun] ?? "Anläggningens kommun är okänd. Kontrollera var den ligger och ange kommunens miljökontor som mottagare."} Svarstid tre veckor.`}
              </Typography>
            )}
            {lage.remisser.map((r) => (
              <Box key={r.id} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="body2"><strong>{REMISSINSTANS[r.instans ?? ""] ?? r.instans}</strong> · {r.recipient} · skickad {sv(r.sentAt)}{r.dueAt ? ` · svar senast ${sv(r.dueAt)}` : ""}</Typography>
                {(r.bilagor ?? []).length > 0 && <Box sx={{ mt: 0.5 }}><Typography variant="caption" color="text.secondary">Skickade handlingar</Typography>{lankar(r.bilagor)}</Box>}
                {r.status === "RESPONDED" ? (
                  <Box sx={{ mt: 0.5 }}>
                    <Typography variant="body2">Svar: {r.responseText}</Typography>
                    {lankar(r.svarBilagor)}
                  </Box>
                ) : (
                  <Stack spacing={0.5} sx={{ mt: 1 }}>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                      <TextField required size="small" fullWidth label="Svar" value={svar[r.id!] ?? ""} onChange={(e) => setSvar({ ...svar, [r.id!]: e.target.value })} />
                      <Button size="small" variant="contained" disabled={avst || !(svar[r.id!] ?? "").trim()}
                        onClick={() => gor(`remisser/${r.id}/svar`, { responseText: svar[r.id!] }, svarFiler[r.id!] ?? [], () => setSvarFiler({ ...svarFiler, [r.id!]: [] }))}>Registrera svar</Button>
                    </Stack>
                    <FilVal filer={svarFiler[r.id!] ?? []} setFiler={(f) => setSvarFiler({ ...svarFiler, [r.id!]: f })} etikett="Bifoga svaret" disabled={avst} />
                  </Stack>
                )}
              </Box>
            ))}
            {!lage.beslutad && (
              <Stack direction={{ xs: "column", md: "row" }} spacing={1}>
                <TextField select size="small" label="Instans" value={remiss.instans} onChange={(e) => setRemiss({ ...remiss, instans: e.target.value })} sx={{ minWidth: 200 }}>
                  {Object.entries(REMISSINSTANS).map(([v, e]) => <MenuItem key={v} value={v}>{e}</MenuItem>)}
                </TextField>
                <TextField required size="small" fullWidth label="Mottagare" value={remiss.recipient} onChange={(e) => setRemiss({ ...remiss, recipient: e.target.value })} />
                <TextField required size="small" type="date" label="Svar senast" InputLabelProps={{ shrink: true }} value={remiss.dueAt} onChange={(e) => setRemiss({ ...remiss, dueAt: e.target.value })} />
              </Stack>
            )}
            {!lage.beslutad && (
              <Box>
                <Typography variant="caption" color="text.secondary">Handlingar att skicka med</Typography>
                <FormGroup>
                  {valbara.map((a) => (
                    <FormControlLabel key={a.id} control={<Checkbox size="small" checked={remissValda.includes(a.id!)}
                      onChange={(e) => setRemissValda(e.target.checked ? [...remissValda, a.id!] : remissValda.filter((x) => x !== a.id))} />}
                      label={<Typography variant="body2">{a.fileName}</Typography>} />
                  ))}
                </FormGroup>
                <FilVal filer={remissFiler} setFiler={setRemissFiler} etikett="Bifoga fler handlingar" disabled={avst} />
                <Button size="small" variant="outlined" sx={{ mt: 1 }} disabled={avst || !remiss.recipient.trim() || !remiss.dueAt}
                  onClick={() => gor("remisser", { ...remiss, valda: valbara.filter((a) => remissValda.includes(a.id!)).map((a) => ({ id: a.id, namn: a.fileName })) }, remissFiler, () => { setRemissFiler([]); setRemissValda([]); })}>
                  Skicka remiss
                </Button>
              </Box>
            )}
          </Stack>
        </Steg>

        <Steg klar={!!lage.fullstandigDatum} rubrik="Fullständig ansökan">
          {lage.fullstandigDatum ? (
            <Stack spacing={1}>
              <Typography variant="body2">Fullständig {sv(lage.fullstandigDatum)}. Beslut ska fattas inom tre månader (17 § FBE).</Typography>
              {lage.forlangning ? (
                <Typography variant="body2">Handläggningstiden förlängd med tre månader {sv(lage.forlangning.datum)}: {lage.forlangning.text}</Typography>
              ) : !lage.beslutad && (
                <>
                  <Box><Button size="small" variant="outlined" disabled={avst} onClick={() => setVisaForl((v) => !v)}>Förläng handläggningstiden</Button></Box>
                  {visaForl && (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                      <TextField required size="small" fullWidth label="Skäl (utredningen kräver mer tid). Sökanden underrättas." value={forlSkal} onChange={(e) => setForlSkal(e.target.value)} />
                      <Button size="small" variant="contained" disabled={avst || !forlSkal.trim()} onClick={() => gor("forlangning", { skal: forlSkal }, undefined, () => setVisaForl(false))}>Förläng tre månader</Button>
                    </Stack>
                  )}
                  <Typography variant="caption" color="text.secondary">Tiden får förlängas en gång, med högst tre månader.</Typography>
                </>
              )}
            </Stack>
          ) : !lage.beslutad && (
            <Stack spacing={1}>
              {lage.kompletteringBegard && <Typography variant="body2">Komplettering är begärd och väntar på sökanden.</Typography>}
              {lage.kompletteringInkom && <Alert severity="success">Sökanden kompletterade {sv(lage.kompletteringInkom)}. Handlingarna finns under Bilagor.</Alert>}
              <Typography variant="body2" color="text.secondary">Gör en första kontroll inom tre veckor. Begär komplettering per telefon och skriv en tjänsteanteckning. Kommer den inte in, förelägg om komplettering med ett sista datum.</Typography>
              {lage.forelaggandeKomplettering && (
                <Alert severity={lage.forelaggandeKomplettering.passerat ? "warning" : "info"}>
                  Föreläggande om komplettering, senast {sv(lage.forelaggandeKomplettering.sistaDatum)}: {lage.forelaggandeKomplettering.text}
                  {lage.forelaggandeKomplettering.passerat && " Sista dagen har passerat. Besluta på befintligt underlag, normalt avslag med förbud."}
                </Alert>
              )}
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} flexWrap="wrap" useFlexGap>
                <Button size="small" variant="contained" disabled={avst} onClick={() => gor("fullstandig")}>Ansökan är fullständig</Button>
                <Button size="small" variant="outlined" disabled={avst} onClick={() => setVisaKompl((v) => !v)}>Begär komplettering</Button>
                {(lage.kompletteringBegard || lage.forelaggandeKomplettering) && (
                  <Button size="small" variant="outlined" disabled={avst} onClick={() => setVisaForel((v) => !v)}>Förelägg om komplettering</Button>
                )}
              </Stack>
              {visaKompl && (
                <Stack spacing={1}>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextField select size="small" label="Kontakt" value={kanal} onChange={(e) => setKanal(e.target.value)} sx={{ minWidth: 140 }}>
                      <MenuItem value="TELEFON">Telefon</MenuItem>
                      <MenuItem value="EPOST">E-post</MenuItem>
                    </TextField>
                    <TextField required size="small" fullWidth label="Vad behöver kompletteras?" value={kompl} onChange={(e) => setKompl(e.target.value)} />
                  </Stack>
                  {kanal === "TELEFON" && <TextField required size="small" multiline minRows={2} label="Tjänsteanteckning över samtalet" value={anteckning} onChange={(e) => setAnteckning(e.target.value)} />}
                  <Box>
                    <Button size="small" variant="contained" disabled={avst || !kompl.trim() || (kanal === "TELEFON" && !anteckning.trim())}
                      onClick={() => gor("komplettering", { text: kompl, kanal, anteckning }, undefined, () => { setVisaKompl(false); setKompl(""); setAnteckning(""); })}>Begär komplettering</Button>
                  </Box>
                </Stack>
              )}
              {visaForel && (
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <TextField required size="small" fullWidth label="Handlingar som ska kompletteras" value={forelText} onChange={(e) => setForelText(e.target.value)} />
                  <TextField required size="small" type="date" label="Sista dag" InputLabelProps={{ shrink: true }} value={forelDatum} onChange={(e) => setForelDatum(e.target.value)} />
                  <Button size="small" variant="contained" disabled={avst || !forelText.trim() || !forelDatum}
                    onClick={() => gor("forelaggande-komplettering", { text: forelText, sistaDatum: forelDatum }, undefined, () => setVisaForel(false))}>Skicka föreläggande</Button>
                </Stack>
              )}
            </Stack>
          )}
        </Steg>

        {nyAnlaggning ? (
          <Steg klar rubrik="Ny anläggning: avsyning">
            <Typography variant="body2">Hanteringen har inte påbörjats. Tillståndet förses med villkor om avsyning innan hanteringen påbörjas (16 § FBE).</Typography>
          </Steg>
        ) : (
          <Steg klar={tillsynKlar} rubrik="Befintlig anläggning: tillsyn enligt 21 § LBE">
            {lage.tillsynUndantag ? (
              <Typography variant="body2">Ingen tillsyn: {lage.tillsynUndantag}</Typography>
            ) : kt ? (
              <Stack spacing={0.5}>
                <Typography variant="body2">
                  Kopplad tillsyn <Link href={`/admin/errands/${kt.id}`}>{kt.nummer ?? "öppna"}</Link>
                  {kt.beslutad ? `: avslutad${kt.utfall ? `, ${kt.utfall}` : ""}.` : kt.protokoll ? ": protokoll sparat." : ": pågår."}
                </Typography>
                {!kt.protokoll && !kt.beslutad && <Typography variant="caption" color="text.secondary">Gör platsbesöket i tillsynsärendet: tjänsteanteckning, protokoll och kommunicering. Tillståndet beviljas först när protokollet är sparat.</Typography>}
              </Stack>
            ) : !lage.beslutad && (
              <Stack spacing={1}>
                <Typography variant="body2" color="text.secondary">Anläggningen finns. Inled tillsyn med platsbesök parallellt med prövningen, med ansökans handlingar som underlag.</Typography>
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <TextField size="small" type="date" label="Planerat besök (valfritt)" InputLabelProps={{ shrink: true }} value={tillsynDatum} onChange={(e) => setTillsynDatum(e.target.value)} />
                  <Button size="small" variant="contained" disabled={avst} onClick={() => gor("tillsyn", tillsynDatum ? { planerat: tillsynDatum } : {})}>Inled tillsyn</Button>
                  <Button size="small" variant="outlined" disabled={avst} onClick={() => setVisaUndantag((v) => !v)}>Ingen tillsyn behövs</Button>
                </Stack>
                {visaUndantag && (
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextField required size="small" fullWidth multiline label="Motivering" value={undantag} onChange={(e) => setUndantag(e.target.value)} />
                    <Button size="small" variant="contained" disabled={avst || !undantag.trim()} onClick={() => gor("tillsyn-undantag", { motivering: undantag })}>Spara</Button>
                  </Stack>
                )}
              </Stack>
            )}
            {lage.platsbesok.genomfort && <Typography variant="body2" color="text.secondary">Platsbesök (äldre registrering): {lage.platsbesok.text}</Typography>}
          </Steg>
        )}

        <Steg klar={personer.length > 0 && oprovade.length === 0} rubrik={explosiv ? "Lämplighetsprövning (19 och 19 a §§ LBE)" : "Bedömning av föreståndare"}>
          <Stack spacing={1}>
            {personer.length === 0 && <Typography variant="body2">Inga personer i ansökan.</Typography>}
            {personer.map((p) => {
              const pr = lage.provningar[p.id ?? ""];
              const namn = [p.firstName, p.lastName].filter(Boolean).join(" ");
              return (
                <Box key={p.id} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                    <Typography variant="body2" sx={{ flex: 1 }}><strong>{namn}</strong> · {ROLL[p.role ?? ""] ?? p.role}</Typography>
                    {pr && <Chip size="small" color={pr.godkand ? "success" : "error"} label={pr.godkand ? (explosiv && p.role !== "SIGNIFICANT_INFLUENCE" ? "Godkänd" : "Lämplig") : (explosiv && p.role !== "SIGNIFICANT_INFLUENCE" ? "Inte godkänd" : "Inte lämplig")} />}
                  </Stack>
                  {pr?.text && <Typography variant="body2" color="text.secondary">{pr.text}</Typography>}
                  {!lage.beslutad && (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
                      <TextField size="small" fullWidth label="Motivering (krävs vid nej)" value={provMotivering[p.id ?? ""] ?? ""}
                        onChange={(e) => setProvMotivering({ ...provMotivering, [p.id ?? ""]: e.target.value })} />
                      <Button size="small" variant="outlined" color="success" disabled={avst} onClick={() => gor("provning", { personId: p.id, godkand: true, motivering: provMotivering[p.id ?? ""] ?? "" })}>{explosiv && p.role !== "SIGNIFICANT_INFLUENCE" ? "Godkänn" : "Lämplig"}</Button>
                      <Button size="small" variant="outlined" color="error" disabled={avst || !(provMotivering[p.id ?? ""] ?? "").trim()}
                        onClick={() => gor("provning", { personId: p.id, godkand: false, motivering: provMotivering[p.id ?? ""] })}>{explosiv && p.role !== "SIGNIFICANT_INFLUENCE" ? "Godkänn inte" : "Inte lämplig"}</Button>
                    </Stack>
                  )}
                </Box>
              );
            })}
            <Typography variant="caption" color="text.secondary">
              {explosiv
                ? "Polisens yttrande är underlag. Föreståndare och deltagare godkänns i ett eget beslut som bilaga till tillståndet; den som inte godkänns får ett eget avslag som kan överklagas. Personer med betydande inflytande prövas men godkänns inte."
                : "Föreståndaren bedöms men godkänns inte genom beslut. Utan lämplig föreståndare kan tillstånd inte beviljas."}
            </Typography>
          </Stack>
        </Steg>

        <Steg klar={lage.beslutad} rubrik="Beslut">
          {lage.beslutad ? (
            <Typography variant="body2">
              {UTFALL[beslut?.utfallKod ?? ""] ?? "Beslutat"}{beslut?.avNamn ? `, beslutat av ${beslut.avNamn}` : ""}{beslut?.granskare ? `, kvalitetsgranskat av ${beslut.granskare}` : ""}. Se beslut och tillstånd nedan.
            </Typography>
          ) : forslag ? (
            <Stack spacing={1}>
              <Box sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="body2"><strong>Förslag av {forslag.avNamn}: {UTFALL[forslag.utfallKod ?? forslag.utfall ?? ""] ?? forslag.utfall}</strong></Typography>
                {forslag.villkor && <Typography variant="body2">Villkor: {forslag.villkor}</Typography>}
                <Typography variant="body2">Motivering: {forslag.motivering}</Typography>
                {(forslag.bilagor ?? []).length > 0 && <Typography variant="body2">Bilagor till beslutet: {(forslag.bilagor ?? []).map((b) => b.namn).join(", ")}</Typography>}
              </Box>
              {forslag.av === jag ? (
                <Typography variant="body2">Förslaget väntar på kvalitetsgranskning av en kollega.</Typography>
              ) : (
                <Stack spacing={1}>
                  <Alert severity="info">Förslaget väntar på din kvalitetsgranskning. Godkänn för att fatta beslutet, eller skicka tillbaka med en kommentar.</Alert>
                  <TextField size="small" label="Kommentar (krävs för att skicka tillbaka)" value={granskKommentar} onChange={(e) => setGranskKommentar(e.target.value)} />
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="contained" color="success" disabled={avst} onClick={() => gor("kvalitetsgranskning", { godkann: true, kommentar: granskKommentar })}>Godkänn och fatta beslut</Button>
                    <Button size="small" variant="outlined" disabled={avst || !granskKommentar.trim()} onClick={() => gor("kvalitetsgranskning", { godkann: false, kommentar: granskKommentar })}>Skicka tillbaka</Button>
                  </Stack>
                </Stack>
              )}
            </Stack>
          ) : (
            <Stack spacing={1}>
              {tillbaka && <Alert severity="warning">Förslaget skickades tillbaka av {tillbaka.avNamn}{tillbaka.text ? `: ${tillbaka.text}` : "."}</Alert>}
              <TextField select size="small" label="Utfall" value={utfall} sx={{ maxWidth: 280 }}
                onChange={(e) => {
                  const nytt = e.target.value;
                  const text = foreslagenMotivering(nytt, slag, hindrarNamn);
                  // Motiveringen byts bara om handläggaren inte har skrivit om den.
                  if (motivering === foreslagen) setMotivering(text);
                  setForeslagen(text);
                  setUtfall(nytt);
                }}>
                {Object.entries(UTFALL).map(([v, e]) => (
                  <MenuItem key={v} value={v}>{e}</MenuItem>
                ))}
              </TextField>
              {hindrar.length > 0 && (
                <Alert severity="warning">
                  Ingen föreståndare är godkänd ({hindrarNamn}). Tillstånd kan därför inte beviljas. Föreslå avslag med förbud, som kvalitetsgranskas av en kollega innan beslutet fattas.
                </Alert>
              )}
              {bifall && hindrar.length === 0 && ejGodkanda.length > 0 && (
                <Box>
                  <Alert severity="warning">{ejGodkandaNamn} är inte godkänd och får ett eget avslag. Bedöm om det påverkar tillståndet. Gör det det, föreslå avslag med förbud.</Alert>
                  <FormControlLabel control={<Checkbox size="small" checked={paverkarInte} onChange={(e) => setPaverkarInte(e.target.checked)} />} label="Det påverkar inte tillståndet" />
                </Box>
              )}
              {bifall && !tillsynKlar && <Alert severity="info">Befintlig anläggning: inled tillsyn och spara protokollet, eller motivera varför tillsyn inte behövs.</Alert>}
              {nyAnlaggning && utfall === "BIFALL" && <Alert severity="info">Ny anläggning: välj bifall med villkor, så att avsyning görs innan hanteringen påbörjas.</Alert>}
              {utfall === "BIFALL_MED_VILLKOR" && (
                <>
                  <TextField required size="small" multiline minRows={2} label="Villkor" value={villkor} onChange={(e) => setVillkor(e.target.value)} />
                  <FormControlLabel control={<Checkbox size="small" checked={avsynKravs} onChange={(e) => setAvsynKravs(e.target.checked)} />} label="Avsyning ska göras innan hanteringen påbörjas" />
                </>
              )}
              <TextField required size="small" multiline minRows={3} label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)}
                helperText={motivering === foreslagen ? "Föreslagen text för utfallet. Justera efter ärendet." : "Motivering krävs i alla beslut."} />
              {motivering !== foreslagen && (
                <Box><Button size="small" onClick={() => setMotivering(foreslagen)}>Använd föreslagen text för {UTFALL[utfall]?.toLowerCase()}</Button></Box>
              )}
              {valbara.length > 0 && utfall !== "AVSKRIVS" && (
                <Box>
                  <Typography variant="caption" color="text.secondary">Bilagor som ingår i beslutet</Typography>
                  <FormGroup>
                    {valbara.map((a) => (
                      <FormControlLabel key={a.id} control={<Checkbox size="small" checked={beslutsbilagor.includes(a.id!)}
                        onChange={(e) => setBeslutsbilagor(e.target.checked ? [...beslutsbilagor, a.id!] : beslutsbilagor.filter((x) => x !== a.id))} />}
                        label={<Typography variant="body2">{a.fileName}</Typography>} />
                    ))}
                  </FormGroup>
                </Box>
              )}
              {bifall && oprovade.length > 0 && <Alert severity="info">Pröva alla personer innan bifall.</Alert>}
              <Box>
                <Button size="small" variant="contained" disabled={avst || !motivering.trim() || (utfall === "BIFALL_MED_VILLKOR" && !villkor.trim()) || (bifall && oprovade.length > 0) || (bifall && hindrar.length > 0) || (bifall && ejGodkanda.length > 0 && !paverkarInte) || (bifall && !tillsynKlar)}
                  onClick={() => gor("beslutsforslag", {
                    utfall, villkor, motivering, avsynKravs, paverkarInte,
                    bilagor: valbara.filter((a) => beslutsbilagor.includes(a.id!)).map((a) => ({ id: a.id, namn: a.fileName })),
                  })}>
                  {kraverGranskning ? "Skicka till kvalitetsgranskning" : "Fatta beslut"}
                </Button>
                <Saknas lista={[!motivering.trim() && "motivering", utfall === "BIFALL_MED_VILLKOR" && !villkor.trim() && "villkor", bifall && oprovade.length > 0 && "prövning av alla personer", bifall && hindrar.length > 0 && "godkänd föreståndare", bifall && ejGodkanda.length > 0 && !paverkarInte && "bedömning av om ej godkänd person påverkar", bifall && !tillsynKlar && "tillsyn eller motivering"]} />
                {kraverGranskning && <Typography variant="caption" sx={{ display: "block", mt: 0.5 }} color="text.secondary">Avslag kvalitetsgranskas av en annan handläggare innan beslutet fattas.</Typography>}
              </Box>
            </Stack>
          )}
        </Steg>

        {beviljat && (
          <Steg klar={(!beslut?.avsynKravs || !!lage.uppfoljning.avsyning) && (!explosiv || !!lage.uppfoljning.natev)} rubrik="Uppföljning">
            <Stack spacing={1}>
              {beslut?.avsynKravs && (
                lage.uppfoljning.avsyning ? (
                  <Box>
                    <Typography variant="body2">Avsyning {sv(lage.uppfoljning.avsyning.datum)}{lage.uppfoljning.avsyning.avsynUtfall ? ` (${AVSYN[lage.uppfoljning.avsyning.avsynUtfall] ?? lage.uppfoljning.avsyning.avsynUtfall})` : ""}: {lage.uppfoljning.avsyning.text}</Typography>
                    {kt && lage.uppfoljning.avsyning.avsynUtfall && lage.uppfoljning.avsyning.avsynUtfall !== "INGA_BRISTER" && (
                      <Typography variant="body2">Tillsyn inledd: <Link href={`/admin/errands/${kt.id}`}>{kt.nummer ?? "öppna"}</Link></Typography>
                    )}
                  </Box>
                ) : (
                  <Box>
                    <Typography variant="body2" sx={{ mb: 0.5 }}>Beslutet kräver avsyning innan hanteringen påbörjas (16 § FBE). Skriv en tjänsteanteckning och välj utfall.</Typography>
                    <TextField select size="small" fullWidth label="Utfall" value={avsynUtfall} onChange={(e) => setAvsynUtfall(e.target.value)} sx={{ mb: 1 }}>
                      {Object.entries(AVSYN).map(([v, e]) => <MenuItem key={v} value={v}>{e}</MenuItem>)}
                    </TextField>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                      <TextField size="small" type="date" label="Datum" InputLabelProps={{ shrink: true }} value={avsynDatum} onChange={(e) => setAvsynDatum(e.target.value)} />
                      <TextField required size="small" fullWidth label="Tjänsteanteckning" value={avsynText} onChange={(e) => setAvsynText(e.target.value)} />
                      <Button size="small" variant="contained" color={avsynUtfall === "ALLVARLIGA" ? "error" : "primary"} disabled={avst || !avsynText.trim()} onClick={() => gor("avsyning", { datum: avsynDatum, text: avsynText, utfall: avsynUtfall }, avsynFiler, () => setAvsynFiler([]))}>Avsyning genomförd</Button>
                    </Stack>
                    <FilVal filer={avsynFiler} setFiler={setAvsynFiler} etikett="Bifoga protokoll" disabled={avst} />
                  </Box>
                )
              )}
              {explosiv && (
                lage.uppfoljning.natev ? (
                  <Typography variant="body2">Registrerat i NATEV {sv(lage.uppfoljning.natev.datum)} ({lage.uppfoljning.natev.referens}).</Typography>
                ) : (
                  <Box>
                    <Button size="small" variant="outlined" disabled={avst} onClick={() => gor("natev")}>Registrera i NATEV</Button>
                    <Chip size="small" label="Simulerad i demon" sx={{ ml: 1 }} />
                  </Box>
                )
              )}
              {!beslut?.avsynKravs && !explosiv && <Typography variant="body2">Ingen avsyning krävs.</Typography>}
            </Stack>
          </Steg>
        )}
      </Stack>
    </Paper>
  );
}
