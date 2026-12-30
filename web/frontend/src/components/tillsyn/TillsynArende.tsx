import { Fakturering } from "@/components/fakturering/Fakturering";
import { Utskick } from "@/components/tillstand/Utskick";
import { Tidslinje } from "@/components/Tidslinje";
import { useState } from "react";
import {
  Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, Link, MenuItem, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import { CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import type { ErrandDetail, TillsynLage, TillstandHandling } from "@/api/api-service";
import { adminAttachmentDownloadUrl, adminDecisionPdfUrl, citizenAttachmentDownloadUrl, citizenDecisionPdfUrl, tillsynAtgard, tillsynBrist, tillsynBristFoto, tillsynSteg, tillsynYttrande } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { FilVal } from "@/components/tillstand/FilVal";
import { apiErrorMessage } from "@/utils/apiError";
import { Saknas } from "@/components/Saknas";
import { Overklaga } from "@/components/arenden/Overklaga";

/**
 * Tillsyn enligt LSO och LBE (Nytt i tjänsten). Handläggaren planerar, för protokoll med checklista,
 * dokumenterar brister, kommunicerar och beslutar. Verksamheten ser bristerna och yttrar sig på Mina sidor.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const svTid = (d?: string) => (d ? new Date(d).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "");
const omDagar = (n: number) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10);
const SUBTYP: Record<string, string> = {
  REGELBUNDEN: "Regelbunden", HANDELSEBASERAD: "Händelsebaserad", TEMATILLSYN: "Tematillsyn", VID_ANMALAN_18A: "Vid anmälan enligt 18 a §", UTGANGET_TILLSTAND: "Utgånget eller återkallat tillstånd",
};
const RESULTAT: Record<string, string> = { OK: "Utan anmärkning", BRIST: "Brist", EJ_AKTUELLT: "Ej aktuellt" };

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

function Lankar({ lista, url }: { lista?: TillstandHandling[]; url: (id: string) => string }) {
  if (!lista?.length) return null;
  return (
    <Typography variant="body2" component="div">
      {lista.map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link href={url(b.id)} target="_blank" rel="noopener">{b.namn}</Link></span>)}
    </Typography>
  );
}

/** Förslag på motivering per utfall, som handläggaren justerar. */
function motiveringFor(utfall: string, antalBrister: number, kommunicerat = true): string {
  switch (utfall) {
    case "AVSKRIVNING_INGA_BRISTER": return "Vid tillsynen framkom inga brister i brandskyddet. Ärendet avskrivs.";
    case "AVSKRIVNING_ATGARDADE": return "De brister som framkom vid tillsynen har åtgärdats inom kommuniceringsfristen. Ärendet avskrivs.";
    case "AVSKRIVNING_NASTA_TILLSYN": return "Bristerna är av mindre omfattning och följs upp vid nästa tillsyn. Ärendet avskrivs.";
    case "FORELAGGANDE": return `Vid tillsynen framkom ${antalBrister === 1 ? "en brist" : `${antalBrister} brister`} som innebär att brandskyddet inte är skäligt.${kommunicerat ? " Verksamheten har inte åtgärdat bristerna inom kommuniceringsfristen." : ""} Räddningstjänsten förelägger därför verksamheten att åtgärda bristerna.`;
    case "FORBUD": return "Vid tillsynen framkom brister som innebär en omedelbar risk för liv och hälsa. Verksamheten förbjuds att bedriva verksamheten tills bristerna är åtgärdade.";
    case "ATERKALLELSE": return "Verksamheten har inte följt villkoren i tillståndet och har inte åtgärdat bristerna. Tillståndet återkallas.";
    default: return "";
  }
}

function Panel({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const lage = data.tillsynLage as TillsynLage;
  const id = data.errand.id!;
  const { user } = useAuth();
  const jag = user?.username ?? "";
  const kanAndra = user?.role === "editor";
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const [besok, setBesok] = useState(lage.platsbesok.bokat ?? omDagar(7));
  const [utanText, setUtanText] = useState("");
  const [visaUtan, setVisaUtan] = useState(false);
  const [protDatum, setProtDatum] = useState(lage.protokoll?.datum ?? lage.platsbesok.bokat ?? new Date().toISOString().slice(0, 10));
  const [narvarande, setNarvarande] = useState(lage.protokoll?.narvarande ?? "");
  const [sammanfattning, setSammanfattning] = useState(lage.protokoll?.text ?? "");
  const [punkter, setPunkter] = useState<Record<string, { resultat: "OK" | "BRIST" | "EJ_AKTUELLT"; anteckning?: string }>>(
    Object.fromEntries((lage.protokoll?.punkter ?? []).map((p) => [p.id, { resultat: p.resultat, anteckning: p.anteckning }])),
  );
  const [brist, setBrist] = useState({ beskrivning: "", omrade: "", lagrum: "" });
  const [bristFiler, setBristFiler] = useState<File[]>([]);
  const [fotoFiler, setFotoFiler] = useState<Record<string, File[]>>({});
  const [kommText, setKommText] = useState("");
  const [utfall, setUtfall] = useState(lage.brister.length ? "AVSKRIVNING_ATGARDADE" : "AVSKRIVNING_INGA_BRISTER");
  const [motivering, setMotivering] = useState(motiveringFor(lage.brister.length ? "AVSKRIVNING_ATGARDADE" : "AVSKRIVNING_INGA_BRISTER", lage.brister.length));
  const [krav, setKrav] = useState<Record<string, { krav: string; atgardstid: string }>>({});
  const [epost, setEpost] = useState(data.errand.applicantEmail ?? "");
  const [annatSatt, setAnnatSatt] = useState("");
  const [igen, setIgen] = useState(false);
  const [utanKomm, setUtanKomm] = useState(false);
  const [utanKommSkal, setUtanKommSkal] = useState("");
  const [stod, setStod] = useState("");
  const [kommentar, setKommentar] = useState("");
  const [bedKommentar, setBedKommentar] = useState<Record<string, string>>({});
  const [vite, setVite] = useState({ belopp: "10 000 kronor", text: "" });
  const [avslutText, setAvslutText] = useState("Samtliga brister som omfattades av föreläggandet är åtgärdade. Ärendet avskrivs.");
  const [samrad, setSamrad] = useState({ recipient: `${data.lansstyrelse}, kulturmiljö`, dueAt: omDagar(21) });
  const [samradSvar, setSamradSvar] = useState<Record<string, string>>({});
  const avst = arbetar || !kanAndra;
  const samr = data.tillsynSamrad;
  const iUppfoljning = data.errand.status === "FOLLOW_UP";
  const beslutad = !!lage.beslut;
  const forslag = lage.forslag;
  const harProtokoll = !!lage.protokoll || !!lage.platsbesok.utanBesok;
  const kraverKrav = !!lage.utfall[utfall]?.uppfoljning;
  // Föreläggande, förbud och återkallelse kräver brister som är kommunicerade, eller ett skäl till undantag.
  const hinder = lage.utfall[utfall]?.granskas ? lage.beslutshinder : null;
  const undantag = !!hinder && lage.brister.length > 0 && utanKomm;
  const stoppad = !!hinder && !(undantag && utanKommSkal.trim());
  const visaKommunicering = !beslutad && !forslag && lage.brister.length > 0 && (!lage.kommunicering || lage.okommunicerade.length > 0 || igen);
  const allaPunkter = lage.checklista.flatMap((o) => o.punkter.map((p) => p.id));
  const obedomdaNu = allaPunkter.filter((p) => !punkter[p]?.resultat).length;
  const sparadeBedomda = new Set((lage.protokoll?.punkter ?? []).map((p) => p.id));
  const obedomdaSparat = lage.protokoll ? allaPunkter.filter((p) => !sparadeBedomda.has(p)).length : 0;

  async function gor(fn: () => Promise<void>, efter?: () => void) {
    setArbetar(true); setFel(null);
    try { await fn(); efter?.(); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Steget kunde inte genomföras.")); } finally { setArbetar(false); }
  }
  const nasta = beslutad
    ? (iUppfoljning
      ? lage.uppfoljning.some((u) => u.lage === "INSKICKAD") ? "Bedöm verksamhetens åtgärder"
        : lage.uppfoljning.every((u) => u.lage === "GODKAND") ? "Avsluta tillsynen"
        : lage.uppfoljning.some((u) => u.passerad) && !lage.vitesforslag ? "Överväg förslag om vite"
        : "Vänta på verksamhetens åtgärder"
      : null)
    : !lage.platsbesok.bokat && !lage.platsbesok.utanBesok ? "Boka platsbesök"
    : !harProtokoll ? "Fyll i protokollet"
    : lage.brister.length > 0 && !lage.kommunicering ? "Kommunicera bristerna med verksamheten"
    : !forslag && lage.okommunicerade.length > 0 ? "Kommunicera de nya bristerna med verksamheten"
    : !forslag && lage.kommunicering && !lage.kommuniceringPasserad ? `Vänta på verksamhetens yttrande till och med ${sv(lage.kommunicering.frist)}`
    : !forslag ? "Fatta beslut"
    : forslag.av === jag ? "Vänta på kvalitetsgranskning av en kollega" : "Kvalitetsgranska beslutsförslaget";

  return (
    <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }} component="section" aria-labelledby="tillsyn-steg">
      <Stack direction="row" justifyContent="space-between" alignItems="center">
        <Typography id="tillsyn-steg" variant="h6" component="h2">Nästa steg</Typography>
        <Chip size="small" label="Nytt i tjänsten" />
      </Stack>
      {nasta && <Alert severity="info" sx={{ my: 2 }}>Föreslaget nästa steg: <strong>{nasta}</strong>. Du kan välja en annan ordning.</Alert>}
      {!kanAndra && <Alert severity="warning" sx={{ mb: 2 }}>Du har läsbehörighet och kan inte handlägga.</Alert>}
      {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}
      <Stack divider={<Divider flexItem />}>
        <Steg klar={!!data.errand.applicantEmail} rubrik="Verksamhetens e-postadress">
          <Stack spacing={1}>
            <Typography variant="body2">Kommuniceringen och besluten skickas hit.</Typography>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField size="small" type="email" label="E-postadress" value={epost} onChange={(e) => setEpost(e.target.value)} sx={{ minWidth: 300 }} />
              <Button size="small" variant="outlined" disabled={avst || !epost.trim() || epost.trim() === data.errand.applicantEmail} onClick={() => gor(() => tillsynSteg(id, "epost", { epost: epost.trim() }))}>Spara adressen</Button>
            </Stack>
          </Stack>
        </Steg>

        <Steg klar={!!lage.platsbesok.bokat || !!lage.platsbesok.utanBesok} rubrik="Platsbesök">
          {lage.platsbesok.utanBesok ? <Typography variant="body2">Tillsyn utan platsbesök: {lage.platsbesok.utanBesok}</Typography> : (
            <Stack spacing={1}>
              {lage.platsbesok.bokat && <Typography variant="body2">Bokat {sv(lage.platsbesok.bokat)}.</Typography>}
              {!beslutad && (
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <TextField size="small" type="date" label="Datum" InputLabelProps={{ shrink: true }} value={besok} onChange={(e) => setBesok(e.target.value)} />
                  <Button size="small" variant="outlined" disabled={avst} onClick={() => gor(() => tillsynSteg(id, "platsbesok", { datum: besok }))}>{lage.platsbesok.bokat ? "Boka om" : "Boka platsbesök"}</Button>
                  <Button size="small" disabled={avst} onClick={() => setVisaUtan((v) => !v)}>Tillsyn utan platsbesök</Button>
                </Stack>
              )}
              {visaUtan && (
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <TextField required size="small" fullWidth label="Motivering till att platsbesök inte behövs" value={utanText} onChange={(e) => setUtanText(e.target.value)} />
                  <Button size="small" variant="contained" disabled={avst || !utanText.trim()} onClick={() => gor(() => tillsynSteg(id, "utan-platsbesok", { motivering: utanText }))}>Spara</Button>
                </Stack>
              )}
            </Stack>
          )}
        </Steg>

        <Steg klar={!!lage.protokoll} rubrik={`Protokoll (${lage.lagar.join(" och ")})`}>
          <Stack spacing={1.5}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField required size="small" type="date" label="Datum för tillsynen" InputLabelProps={{ shrink: true }} value={protDatum} onChange={(e) => setProtDatum(e.target.value)} disabled={beslutad} />
              <TextField size="small" fullWidth label="Närvarande från verksamheten" value={narvarande} onChange={(e) => setNarvarande(e.target.value)} disabled={beslutad} />
            </Stack>
            {lage.checklista.map((o) => (
              <Box key={o.omrade}>
                <Typography variant="subtitle2" component="h4">{o.omrade}</Typography>
                {o.punkter.map((p) => (
                  <Box key={p.id} sx={{ pl: 1, py: 0.5 }}>
                    <Stack direction={{ xs: "column", md: "row" }} alignItems={{ md: "center" }} spacing={1}>
                      <Typography variant="body2" sx={{ flex: 1 }}>{p.text} <Typography component="span" variant="caption" color="text.secondary">({p.slag.toLowerCase()})</Typography></Typography>
                      <RadioGroup row value={punkter[p.id]?.resultat ?? ""} aria-label={p.text}
                        onChange={(e) => setPunkter({ ...punkter, [p.id]: { ...punkter[p.id], resultat: e.target.value as "OK" | "BRIST" | "EJ_AKTUELLT" } })}>
                        {Object.entries(RESULTAT).map(([v, t]) => <FormControlLabel key={v} value={v} disabled={beslutad} control={<Radio size="small" />} label={<Typography variant="body2">{t}</Typography>} />)}
                      </RadioGroup>
                    </Stack>
                    {punkter[p.id]?.resultat === "BRIST" && (
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 0.5 }}>
                        <TextField size="small" fullWidth label="Anteckning" value={punkter[p.id]?.anteckning ?? ""} disabled={beslutad}
                          onChange={(e) => setPunkter({ ...punkter, [p.id]: { ...punkter[p.id], anteckning: e.target.value } })} />
                      </Stack>
                    )}
                  </Box>
                ))}
              </Box>
            ))}
            <Typography variant="caption" color="text.secondary">Punkter som markeras som brist blir brister när protokollet sparas. Foto lägger du till under Brister.</Typography>
            <TextField size="small" multiline minRows={2} label="Sammanfattning" value={sammanfattning} onChange={(e) => setSammanfattning(e.target.value)} disabled={beslutad} />
            {!beslutad && (
              <Box>
                <Button size="small" variant="contained" disabled={avst}
                  onClick={() => gor(() => tillsynSteg(id, "protokoll", { datum: protDatum, narvarande, sammanfattning, punkter: Object.entries(punkter).map(([pid, v]) => ({ id: pid, ...v })) }))}>
                  Spara protokoll
                </Button>
                {lage.protokoll && <Typography variant="caption" sx={{ ml: 1 }} color="text.secondary">Senast sparat {svTid(lage.protokoll.tid)}</Typography>}
                <Typography variant="caption" sx={{ display: "block", mt: 0.5 }} color={obedomdaNu ? "warning.main" : "text.secondary"}>
                  {allaPunkter.length - obedomdaNu} av {allaPunkter.length} kontrollpunkter bedömda.{obedomdaNu ? " Alla ska vara bedömda innan kommunicering och beslut." : ""}
                </Typography>
              </Box>
            )}
          </Stack>
        </Steg>

        <Steg klar={lage.brister.length > 0 || (!!lage.protokoll && !Object.values(punkter).some((p) => p.resultat === "BRIST"))} rubrik={`Brister (${lage.brister.length})`}>
          <Stack spacing={1}>
            {lage.brister.map((b, i) => (
              <Box key={b.id} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                <Stack direction="row" spacing={1} alignItems="flex-start">
                  <Typography variant="body2" sx={{ flex: 1 }}><strong>{i + 1}.</strong> {b.beskrivning}{b.lagrum ? ` (${b.lagrum})` : ""}</Typography>
                  {!beslutad && !lage.kommunicering && <Button size="small" color="error" disabled={avst} onClick={() => gor(() => tillsynSteg(id, `brister/${b.id}/ta-bort`))}>Ta bort</Button>}
                </Stack>
                {b.omrade && <Typography variant="caption" color="text.secondary">{b.omrade}{b.punktId ? " · från protokollet" : ""}</Typography>}
                <Lankar lista={b.bilagor} url={(aid) => adminAttachmentDownloadUrl(id, aid)} />
                {!beslutad && (
                  <Stack direction="row" spacing={1} alignItems="center">
                    <FilVal filer={fotoFiler[b.id] ?? []} setFiler={(f) => setFotoFiler({ ...fotoFiler, [b.id]: f })} etikett="Välj foto" disabled={avst} />
                    {(fotoFiler[b.id] ?? []).length > 0 && (
                      <Button size="small" variant="outlined" disabled={avst}
                        onClick={() => gor(() => tillsynBristFoto(id, b.id, fotoFiler[b.id] ?? []), () => setFotoFiler({ ...fotoFiler, [b.id]: [] }))}>Spara foto</Button>
                    )}
                  </Stack>
                )}
              </Box>
            ))}
            {!beslutad && (
              <Stack spacing={1}>
                <Typography variant="caption" color="text.secondary">Brist som inte hör till någon kontrollpunkt</Typography>
                <TextField required size="small" multiline label="Beskriv bristen" value={brist.beskrivning} onChange={(e) => setBrist({ ...brist, beskrivning: e.target.value })} />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                  <TextField select size="small" label="Område" value={brist.omrade} onChange={(e) => setBrist({ ...brist, omrade: e.target.value })} sx={{ minWidth: 260 }}>
                    {lage.checklista.map((o) => <MenuItem key={o.omrade} value={o.omrade}>{o.omrade}</MenuItem>)}
                  </TextField>
                  <TextField size="small" label="Lagrum" value={brist.lagrum} onChange={(e) => setBrist({ ...brist, lagrum: e.target.value })} />
                </Stack>
                <FilVal filer={bristFiler} setFiler={setBristFiler} etikett="Bifoga foto" disabled={avst} />
                <Box>
                  <Button size="small" variant="outlined" disabled={avst || !brist.beskrivning.trim()}
                    onClick={() => gor(() => tillsynBrist(id, brist, bristFiler), () => { setBrist({ beskrivning: "", omrade: "", lagrum: "" }); setBristFiler([]); })}>
                    Lägg till brist
                  </Button>
                </Box>
              </Stack>
            )}
          </Stack>
        </Steg>

        <Steg klar={!!lage.kommunicering && lage.okommunicerade.length === 0} rubrik="Kommunicering med verksamheten">
          {lage.kommunicering && (
            <Stack spacing={1} sx={{ mb: visaKommunicering ? 2 : 0 }}>
              <Typography variant="body2">Skickad {sv(lage.kommunicering.tid)}{lage.kommunicering.sammanhang ? ` (${lage.kommunicering.sammanhang})` : ""}. Yttrande senast {sv(lage.kommunicering.frist)}.</Typography>
              <Lankar lista={lage.kommunicering.bilagor} url={(aid) => adminAttachmentDownloadUrl(id, aid)} />
              {lage.yttranden.length === 0 && <Typography variant="body2" color="text.secondary">Verksamheten har inte yttrat sig ännu.</Typography>}
              {lage.yttranden.map((y) => (
                <Box key={y.tid} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                  <Typography variant="body2"><strong>Yttrande {sv(y.tid)}:</strong> {y.text}</Typography>
                  <Lankar lista={y.bilagor} url={(aid) => adminAttachmentDownloadUrl(id, aid)} />
                </Box>
              ))}
              {lage.okommunicerade.length > 0 && !beslutad && <Alert severity="warning">Brister har lagts till eller ändrats sedan kommuniceringen skickades. Kommunicera igen.</Alert>}
              {!visaKommunicering && !beslutad && !forslag && lage.brister.length > 0 && <Box><Button size="small" disabled={avst} onClick={() => setIgen(true)}>Kommunicera igen</Button></Box>}
            </Stack>
          )}
          {!lage.kommunicering && lage.brister.length === 0 && (
            <Typography variant="body2" color="text.secondary">Behövs bara när tillsynen har brister.</Typography>
          )}
          {visaKommunicering && (
            <Stack spacing={1}>
              <Typography variant="body2">Verksamheten får bristerna och kan yttra sig {lage.lagar.includes("LBE") ? "inom tio arbetsdagar" : "inom två veckor"}.</Typography>
              <TextField size="small" multiline minRows={2} label="Meddelande till verksamheten (valfritt)" value={kommText} onChange={(e) => setKommText(e.target.value)} />
              {!data.errand.applicantEmail && <TextField size="small" label="Skickas på annat sätt, till exempel brev" helperText="Fyll i bara om verksamheten saknar e-post. Du skickar då dokumentet själv." value={annatSatt} onChange={(e) => setAnnatSatt(e.target.value)} />}
              <Box><Button size="small" variant="contained" disabled={avst || !harProtokoll || obedomdaSparat > 0 || (!data.errand.applicantEmail && !annatSatt.trim())} onClick={() => gor(() => tillsynSteg(id, "kommunicering", { text: kommText, annatSatt }), () => setIgen(false))}>{data.errand.applicantEmail ? "Skicka kommunicering" : "Registrera kommunicering"}</Button>
                <Saknas lista={[!data.errand.applicantEmail && !annatSatt.trim() && "e-postadress, eller hur den skickas", !harProtokoll && "sparat protokoll", obedomdaSparat > 0 && `bedömning av ${obedomdaSparat} kontrollpunkter i det sparade protokollet`]} /></Box>
            </Stack>
          )}
        </Steg>

        <Steg klar={beslutad} rubrik="Beslut">
          {beslutad ? (
            <Stack spacing={0.5}>
              <Typography variant="body2">
                {lage.utfall[lage.beslut!.utfallKod ?? ""]?.text}{lage.beslut!.avNamn ? `, beslutat av ${lage.beslut!.avNamn}` : ""}{lage.beslut!.granskare ? `, kvalitetsgranskat av ${lage.beslut!.granskare}` : ""}.
              </Typography>
              {(lage.beslut!.krav ?? []).map((k, i) => (
                <Typography key={k.bristId} variant="body2">{i + 1}. {lage.brister.find((b) => b.id === k.bristId)?.beskrivning}. Krav: {k.krav}. Senast {sv(k.atgardstid)}.</Typography>
              ))}
              <Link href={adminDecisionPdfUrl(id)} target="_blank" rel="noopener" variant="body2">Öppna beslutet (PDF)</Link>
              {lage.utskick && (lage.utskick.godkand
                ? <Typography variant="body2">Beslutet skickades med e-post {sv(lage.utskick.tid)}.</Typography>
                : <Alert severity="warning">Beslutet är inte skickat till verksamheten: {lage.utskick.text}. Skicka det på ett annat sätt.</Alert>)}
            </Stack>
          ) : forslag ? (
            <Stack spacing={1}>
              <Box sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                <Typography variant="body2"><strong>Förslag av {forslag.avNamn}: {lage.utfall[forslag.utfallKod ?? ""]?.text}</strong></Typography>
                <Typography variant="body2">Motivering: {forslag.motivering}</Typography>
                {forslag.utanKommunicering && <Typography variant="body2">Utan kommunicering under hela svarstiden: {forslag.utanKommunicering}</Typography>}
                {forslag.stod && <Typography variant="body2">Föreskrifter och allmänna råd: {forslag.stod}</Typography>}
                {(forslag.krav ?? []).map((k, i) => <Typography key={k.bristId} variant="body2">{i + 1}. {k.krav}, senast {sv(k.atgardstid)}</Typography>)}
              </Box>
              {forslag.av === jag ? <Typography variant="body2">Förslaget väntar på kvalitetsgranskning av en kollega.</Typography> : (
                <Stack spacing={1}>
                  <Alert severity="info">Förslaget väntar på din kvalitetsgranskning.</Alert>
                  <TextField size="small" label="Kommentar (krävs för att skicka tillbaka)" value={kommentar} onChange={(e) => setKommentar(e.target.value)} />
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="contained" color="success" disabled={avst} onClick={() => gor(() => tillsynSteg(id, "kvalitetsgranskning", { godkann: true, kommentar }))}>Godkänn och fatta beslut</Button>
                    <Button size="small" variant="outlined" disabled={avst || !kommentar.trim()} onClick={() => gor(() => tillsynSteg(id, "kvalitetsgranskning", { godkann: false, kommentar }))}>Skicka tillbaka</Button>
                  </Stack>
                </Stack>
              )}
            </Stack>
          ) : (
            <Stack spacing={1}>
              {samr?.foreslas && (
                <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
                  <Typography variant="subtitle2" component="h4">Samråd före föreläggande</Typography>
                  <Typography variant="body2" sx={{ mb: 1 }}>Anläggningen är ett byggnadsminne enligt bilagans punkt 10–11. Samråd föreslås innan föreläggande eller förbud (MSBFS 12 §).</Typography>
                  {samr.remisser.map((r) => (
                    <Box key={r.id} sx={{ mb: 1 }}>
                      <Typography variant="body2">{r.recipient} · {r.dueAt ? `svar senast ${sv(r.dueAt)} · ` : ""}<Utskick remiss={r} /></Typography>
                      {r.status === "RESPONDED" ? <Typography variant="body2">Svar: {r.responseText}</Typography> : (
                        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 0.5 }}>
                          <TextField size="small" fullWidth label="Svar" value={samradSvar[r.id!] ?? ""} onChange={(e) => setSamradSvar({ ...samradSvar, [r.id!]: e.target.value })} />
                          <Button size="small" variant="contained" disabled={avst || !(samradSvar[r.id!] ?? "").trim()} onClick={() => gor(() => tillsynSteg(id, `samrad/${r.id}/svar`, { responseText: samradSvar[r.id!] }))}>Registrera svar</Button>
                        </Stack>
                      )}
                    </Box>
                  ))}
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextField required size="small" fullWidth label="Mottagare" value={samrad.recipient} onChange={(e) => setSamrad({ ...samrad, recipient: e.target.value })} />
                    <TextField size="small" type="date" label="Svar senast" InputLabelProps={{ shrink: true }} value={samrad.dueAt} onChange={(e) => setSamrad({ ...samrad, dueAt: e.target.value })} />
                    <Button size="small" variant="outlined" disabled={avst || !samrad.recipient.trim()} onClick={() => gor(() => tillsynSteg(id, "samrad", samrad))}>Skicka samråd</Button>
                  </Stack>
                </Box>
              )}
              {lage.senasteGranskning?.godkand === false && <Alert severity="warning">Förslaget skickades tillbaka av {lage.senasteGranskning.avNamn}{lage.senasteGranskning.text ? `: ${lage.senasteGranskning.text}` : "."}</Alert>}
              <TextField select size="small" label="Utfall" value={utfall} sx={{ maxWidth: 460 }}
                onChange={(e) => { setUtfall(e.target.value); setMotivering(motiveringFor(e.target.value, lage.brister.length, !utanKomm)); }}>
                {Object.entries(lage.utfall).map(([v, u]) => (
                  <MenuItem key={v} value={v} disabled={(u.baraLbe && !lage.lagar.includes("LBE")) || (v === "AVSKRIVNING_INGA_BRISTER" && lage.brister.length > 0)}>{u.text}</MenuItem>
                ))}
              </TextField>
              {hinder && <Alert severity="warning">{hinder}.</Alert>}
              {hinder && lage.brister.length > 0 && (
                <FormControlLabel control={<Checkbox size="small" checked={utanKomm} onChange={(e) => { setUtanKomm(e.target.checked); setMotivering(motiveringFor(utfall, lage.brister.length, !e.target.checked)); }} />}
                  label={<Typography variant="body2">Beslutet måste fattas omedelbart, innan verksamheten har fått yttra sig (25 § förvaltningslagen)</Typography>} />
              )}
              {undantag && <TextField required size="small" multiline label="Skäl till att beslutet inte kan vänta" helperText="Skälet granskas av din kollega och står i beslutet." value={utanKommSkal} onChange={(e) => setUtanKommSkal(e.target.value)} />}
              {kraverKrav && lage.brister.map((b, i) => (
                <Stack key={b.id} direction={{ xs: "column", md: "row" }} spacing={1}>
                  <Typography variant="body2" sx={{ minWidth: 240 }}>{i + 1}. {b.beskrivning}</Typography>
                  <TextField required size="small" fullWidth label="Krav" value={krav[b.id]?.krav ?? ""} onChange={(e) => setKrav({ ...krav, [b.id]: { atgardstid: krav[b.id]?.atgardstid ?? omDagar(60), krav: e.target.value } })} />
                  <TextField required size="small" type="date" label="Åtgärdat senast" InputLabelProps={{ shrink: true }} value={krav[b.id]?.atgardstid ?? omDagar(60)}
                    onChange={(e) => setKrav({ ...krav, [b.id]: { krav: krav[b.id]?.krav ?? "", atgardstid: e.target.value } })} />
                </Stack>
              ))}
              {lage.utfall[utfall]?.granskas && <TextField size="small" multiline label="Föreskrifter och allmänna råd som beslutet bygger på" helperText="Lagen läggs till automatiskt." value={stod} onChange={(e) => setStod(e.target.value)} />}
              <TextField required size="small" multiline minRows={3} label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)} />
              <Box>
                <Button size="small" variant="contained"
                  disabled={avst || !harProtokoll || stoppad || obedomdaSparat > 0 || !motivering.trim() || (kraverKrav && lage.brister.some((b) => !krav[b.id]?.krav?.trim()))}
                  onClick={() => gor(() => tillsynSteg(id, "beslutsforslag", {
                    utfall, motivering, stod, utanKommunicering: undantag ? utanKommSkal : undefined, krav: kraverKrav ? lage.brister.map((b) => ({ bristId: b.id, krav: krav[b.id].krav, atgardstid: krav[b.id]?.atgardstid ?? omDagar(60) })) : [],
                  }))}>
                  {lage.utfall[utfall]?.granskas ? "Skicka till kvalitetsgranskning" : "Fatta beslut"}
                </Button>
                <Saknas lista={[!harProtokoll && "sparat protokoll", obedomdaSparat > 0 && `bedömning av ${obedomdaSparat} kontrollpunkter`, undantag && !utanKommSkal.trim() && "skäl till att beslutet inte kan vänta", !motivering.trim() && "motivering", kraverKrav && lage.brister.some((b) => !krav[b.id]?.krav?.trim()) && "krav för varje brist"]} />
                {lage.utfall[utfall]?.granskas && <Typography variant="caption" sx={{ display: "block", mt: 0.5 }} color="text.secondary">Föreläggande, förbud och återkallelse kvalitetsgranskas av en annan handläggare.</Typography>}
              </Box>
            </Stack>
          )}
        </Steg>

        {(iUppfoljning || lage.avslut) && (
          <Steg klar={!!lage.avslut} rubrik="Uppföljning av bristerna">
            <Stack spacing={1}>
              {lage.uppfoljning.map((u, i) => {
                const b = lage.brister.find((x) => x.id === u.bristId);
                return (
                  <Box key={u.bristId} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                      <Typography variant="body2" sx={{ flex: 1 }}><strong>{i + 1}.</strong> {b?.beskrivning}<br />Krav: {u.krav}. Senast {sv(u.atgardstid)}.</Typography>
                      <Chip size="small" color={u.lage === "GODKAND" ? "success" : u.passerad ? "error" : u.lage === "INSKICKAD" ? "info" : "default"}
                        label={u.lage === "GODKAND" ? "Godkänd" : u.lage === "INSKICKAD" ? "Åtgärd inskickad" : u.lage === "EJ_GODTAGEN" ? "Ej godtagen" : u.passerad ? "Åtgärdstiden har passerat" : "Väntar på åtgärd"} />
                    </Stack>
                    {u.atgard && (
                      <Box sx={{ mt: 0.5 }}>
                        <Typography variant="body2">Verksamheten {sv(u.atgard.tid)}: {u.atgard.text}</Typography>
                        <Lankar lista={u.atgard.bilagor} url={(aid) => adminAttachmentDownloadUrl(id, aid)} />
                      </Box>
                    )}
                    {u.bedomning?.text && <Typography variant="body2" color="text.secondary">Bedömning: {u.bedomning.text}</Typography>}
                    {iUppfoljning && u.lage === "INSKICKAD" && (
                      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
                        <TextField size="small" fullWidth label="Kommentar (krävs om åtgärden inte godtas)" value={bedKommentar[u.bristId] ?? ""} onChange={(e) => setBedKommentar({ ...bedKommentar, [u.bristId]: e.target.value })} />
                        <Button size="small" variant="outlined" color="success" disabled={avst} onClick={() => gor(() => tillsynSteg(id, `brister/${u.bristId}/bedomning`, { godkand: true, kommentar: bedKommentar[u.bristId] ?? "" }))}>Godkänn</Button>
                        <Button size="small" variant="outlined" color="error" disabled={avst || !(bedKommentar[u.bristId] ?? "").trim()} onClick={() => gor(() => tillsynSteg(id, `brister/${u.bristId}/bedomning`, { godkand: false, kommentar: bedKommentar[u.bristId] }))}>Godtas inte</Button>
                      </Stack>
                    )}
                  </Box>
                );
              })}
              {lage.vitesforslag && (
                <Alert severity="info">
                  Förslag om vite ({lage.vitesforslag.belopp}) skickat till direktionen {sv(lage.vitesforslag.tid)}. Lägg tjänsteskrivelsen i Public 360.{" "}
                  <Lankar lista={lage.vitesforslag.bilagor} url={(aid) => adminAttachmentDownloadUrl(id, aid)} />
                </Alert>
              )}
              {iUppfoljning && lage.uppfoljning.some((u) => u.passerad) && !lage.vitesforslag && (
                <Box sx={{ p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
                  <Typography variant="subtitle2" component="h4">Förslag om vite</Typography>
                  <Typography variant="body2" sx={{ mb: 1 }}>Åtgärdstiden har passerat. Ett förslag om föreläggande med vite går som tjänsteskrivelse till direktionen.</Typography>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextField required size="small" label="Vitesbelopp" value={vite.belopp} onChange={(e) => setVite({ ...vite, belopp: e.target.value })} />
                    <TextField required size="small" fullWidth label="Motivering" value={vite.text} onChange={(e) => setVite({ ...vite, text: e.target.value })} />
                    <Button size="small" variant="outlined" disabled={avst || !vite.belopp.trim() || !vite.text.trim()} onClick={() => gor(() => tillsynSteg(id, "vite", vite))}>Skapa tjänsteskrivelse</Button>
                  </Stack>
                </Box>
              )}
              {lage.avslut ? (
                <Typography variant="body2">Tillsynen avslutades {sv(lage.avslut.tid)} av {lage.avslut.avNamn}.</Typography>
              ) : iUppfoljning && lage.uppfoljning.every((u) => u.lage === "GODKAND") && (
                <Stack spacing={1}>
                  <Alert severity="success">Alla brister är åtgärdade och godkända.</Alert>
                  <TextField required size="small" multiline minRows={2} label="Motivering" value={avslutText} onChange={(e) => setAvslutText(e.target.value)} />
                  <Box><Button size="small" variant="contained" disabled={avst || !avslutText.trim()} onClick={() => gor(() => tillsynSteg(id, "avsluta", { motivering: avslutText }))}>Avsluta tillsynen med avskrivning</Button></Box>
                </Stack>
              )}
            </Stack>
          </Steg>
        )}
      </Stack>
    </Paper>
  );
}

/** Verksamheten rapporterar att en brist är åtgärdad, med text och foto. */
function AtgardForm({ id, bristId, onAndrad }: { id: string; bristId: string; onAndrad: () => void }) {
  const [text, setText] = useState("");
  const [filer, setFiler] = useState<File[]>([]);
  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  return (
    <Stack spacing={1} sx={{ mt: 1 }}>
      {fel && <Alert severity="error" role="status">{fel}</Alert>}
      <TextField required size="small" multiline label="Vad har ni gjort?" value={text} onChange={(e) => setText(e.target.value)} />
      <FilVal filer={filer} setFiler={setFiler} etikett="Bifoga foto" disabled={skickar} />
      <Box>
        <Button size="small" variant="contained" disabled={skickar || !text.trim()} onClick={async () => {
          setSkickar(true); setFel(null);
          try { await tillsynAtgard(id, bristId, text, filer); setText(""); setFiler([]); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Åtgärden kunde inte skickas.")); } finally { setSkickar(false); }
        }}>Skicka åtgärd</Button>
      </Box>
    </Stack>
  );
}

/** Verksamheten ser bristerna och yttrar sig på Mina sidor. */
function Verksamheten({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const lage = data.tillsynLage;
  const id = data.errand.id!;
  const [text, setText] = useState("");
  const [filer, setFiler] = useState<File[]>([]);
  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  if (!lage) return <Paper sx={{ p: 3 }}><Typography variant="body2">Räddningstjänsten genomför tillsyn. Ni får besked här när protokollet är klart.</Typography></Paper>;
  const kanYttra = !lage.beslut && data.errand.status === "AWAITING_STATEMENT";
  const iUppfoljning = data.errand.status === "FOLLOW_UP";
  return (
    <Paper sx={{ p: 3, borderLeft: 4, borderColor: lage.beslut ? "primary.main" : "warning.main" }} component="section" aria-labelledby="till-verksamheten">
      <Typography id="till-verksamheten" variant="h6" component="h2" gutterBottom>
        {lage.beslut ? `Beslut: ${lage.utfall[lage.beslut.utfallKod ?? ""]?.text}` : "Räddningstjänsten har noterat brister"}
      </Typography>
      {lage.kommunicering && !lage.beslut && <Typography variant="body1" sx={{ mb: 1 }}>Ni kan yttra er senast {sv(lage.kommunicering.frist)}.</Typography>}
      <Stack spacing={1} sx={{ mb: 2 }}>
        {lage.brister.map((b, i) => {
          const k = lage.beslut?.krav?.find((x) => x.bristId === b.id);
          const u = lage.uppfoljning?.find((x) => x.bristId === b.id);
          return (
            <Box key={b.id} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                <Typography variant="body2" sx={{ flex: 1 }}><strong>{i + 1}.</strong> {b.beskrivning}</Typography>
                {u && <Chip size="small" color={u.lage === "GODKAND" ? "success" : u.lage === "EJ_GODTAGEN" || u.passerad ? "error" : u.lage === "INSKICKAD" ? "info" : "default"}
                  label={u.lage === "GODKAND" ? "Godkänd" : u.lage === "INSKICKAD" ? "Skickad, granskas" : u.lage === "EJ_GODTAGEN" ? "Godtas inte" : u.passerad ? "Åtgärdstiden har gått ut" : "Att åtgärda"} />}
              </Stack>
              {k && <Typography variant="body2">Krav: {k.krav}. Åtgärdat senast {sv(k.atgardstid)}.</Typography>}
              <Lankar lista={b.bilagor} url={(aid) => citizenAttachmentDownloadUrl(id, aid)} />
              {u?.atgard && <Typography variant="body2">Er åtgärd: {u.atgard.text}</Typography>}
              {u?.lage === "EJ_GODTAGEN" && u.bedomning?.text && <Alert severity="warning" sx={{ mt: 0.5 }}>{u.bedomning.text}</Alert>}
              {iUppfoljning && u && (u.lage === "OPPEN" || u.lage === "EJ_GODTAGEN") && <AtgardForm id={id} bristId={b.id} onAndrad={onAndrad} />}
            </Box>
          );
        })}
      </Stack>
      {lage.kommunicering && <Lankar lista={lage.kommunicering.bilagor} url={(aid) => citizenAttachmentDownloadUrl(id, aid)} />}
      {lage.beslut && <Link href={citizenDecisionPdfUrl(id)} target="_blank" rel="noopener">Öppna beslutet (PDF)</Link>}
      {lage.yttranden.map((y) => <Typography key={y.tid} variant="body2" sx={{ mt: 1 }}>Ert yttrande {sv(y.tid)}: {y.text}</Typography>)}
      {kanYttra && (
        <Stack spacing={1} sx={{ mt: 2 }}>
          {fel && <Alert severity="error" role="status">{fel}</Alert>}
          <TextField required multiline minRows={3} label="Ert yttrande" helperText="Beskriv vad ni har åtgärdat eller vad ni anser om bristerna." value={text} onChange={(e) => setText(e.target.value)} />
          <FilVal filer={filer} setFiler={setFiler} etikett="Bifoga foto eller dokument" disabled={skickar} />
          <Box>
            <Button variant="contained" disabled={skickar || !text.trim()} onClick={async () => {
              setSkickar(true); setFel(null);
              try { await tillsynYttrande(id, text, filer); setText(""); setFiler([]); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Yttrandet kunde inte skickas.")); } finally { setSkickar(false); }
            }}>{skickar ? "Skickar…" : "Skicka yttrande"}</Button>
          </Box>
        </Stack>
      )}
    </Paper>
  );
}

export function TillsynArende({ data, roll, onAndrad }: { data: ErrandDetail; roll: "admin" | "citizen"; onAndrad: () => void }) {
  const { errand, attachments } = data;
  const lage = data.tillsynLage;
  const url = (aid?: string) => (aid ? (roll === "admin" ? adminAttachmentDownloadUrl(errand.id!, aid) : citizenAttachmentDownloadUrl(errand.id!, aid)) : undefined);
  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="flex-start">
          <Box>
            <Typography variant="overline" component="p">Tillsyn {lage?.lagar.join(" och ")}{lage?.start?.subtyp ? ` · ${SUBTYP[lage.start.subtyp] ?? ""}` : ""}</Typography>
            <Typography variant="h5" component="h1">{errand.title}</Typography>
            <Typography variant="body2" color="text.secondary">{errand.errandNumber} · startad {sv(errand.created)}</Typography>
            {roll === "admin" && data.anlaggning && <Link href={`/admin/anlaggningar/${data.anlaggning.id}`} variant="body2">Anläggning: {data.anlaggning.namn} ({data.anlaggning.id})</Link>}
          </Box>
          <ErrandStatusChip status={errand.status} />
        </Stack>
        {errand.description && <Typography variant="body2" sx={{ mt: 1 }}>{errand.description}</Typography>}
      </Paper>
      {roll === "admin" && lage ? <Panel data={data} onAndrad={onAndrad} /> : <Verksamheten data={data} onAndrad={onAndrad} />}
      {roll === "admin" && lage && <Fakturering data={data} onAndrad={onAndrad} />}
      {lage?.beslut && <Overklaga data={data} roll={roll} />}
      {roll === "admin" && (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" component="h2" gutterBottom>Bilagor</Typography>
          {attachments.length === 0 && <Typography variant="body2">Inga bilagor.</Typography>}
          <Stack spacing={0.5}>{attachments.map((a) => <Link key={a.id} href={url(a.id)} target="_blank" rel="noopener">{a.fileName}</Link>)}</Stack>
        </Paper>
      )}
      <Tidslinje data={data} roll={roll} start="Tillsynen startades" />
    </Stack>
  );
}
