import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert, Box, Button, Checkbox, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, FormControlLabel, FormGroup, Link, MenuItem, Paper, Stack, Tab, Table, TableBody, TableCell,
  TableHead, TableRow, Tabs, TextField, Typography,
} from "@mui/material";
import {
  anmalAndring, andraAnlaggningsstatus, dokumenteraHandelse, hamtaAnlaggning, hamtaAotRemiss, jamforLagfarnaAgare, raderaAnlaggning, registreraRemiss, startaTillsyn,
  type AnlaggningDetalj, type AnlaggningPart,
} from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { apiErrorMessage } from "@/utils/apiError";
import { SLAG, slagForTyp } from "@/utils/tillstand";
import { AdminRam } from "./AdminRam";
import { HANDELSER, REMISSTYPER } from "@/components/arenden/OvrigaArenden";
import { FilVal } from "@/components/tillstand/FilVal";
import { PersonRader, personerKlara } from "@/components/PersonRader";
import { SekretessAnlaggning } from "@/components/Sekretess";

/**
 * Kundbilden: allt om en anläggning på ett ställe (punkt 1), som verksamhetskortet i Daedalos.
 * Tillsyn, dokumentation och ändringar startas härifrån.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const LAGE: Record<string, string> = { NUVARANDE: "Nuvarande", KOMMANDE: "Kommande", TIDIGARE: "Tidigare" };
const STATUS: Record<string, string> = { AKTIV: "Aktiv", UPPHORD: "Verksamheten har upphört", MAKULERAD: "Makulerad" };
const TYPNAMN: Record<string, string> = { EGENSOTNING: "Egen sotning", TILLSYN: "Tillsyn", REMISSYTTRANDE: "Remiss", TIPS: "Tips och bedömning", DOKUMENTATION: "Dokumentation", ...Object.fromEntries(Object.values(SLAG).map((s) => [s.typeSlug, s.kort])) };
const TILLSYNSTYPER: Record<string, string> = {
  REGELBUNDEN: "Regelbunden", HANDELSEBASERAD: "Händelsebaserad", TEMATILLSYN: "Tematillsyn", VID_ANMALAN_18A: "Vid anmälan enligt 18 a §", UTGANGET_TILLSTAND: "Utgånget eller återkallat tillstånd",
};

function Rad({ etikett, children }: { etikett: string; children: React.ReactNode }) {
  return (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={{ sm: 2 }} sx={{ py: 0.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 200 }}>{etikett}</Typography>
      <Typography variant="body2" component="div">{children}</Typography>
    </Stack>
  );
}

export function AnlaggningPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const [a, setA] = useState<AnlaggningDetalj | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [flik, setFlik] = useState(0);
  const [statusDialog, setStatusDialog] = useState<null | "MAKULERAD" | "UPPHORD" | "AKTIV">(null);
  const [motivering, setMotivering] = useState("");
  const [nyttNamn, setNyttNamn] = useState("");
  const [jamforelse, setJamforelse] = useState<Awaited<ReturnType<typeof jamforLagfarnaAgare>> | null>(null);
  const kanAndra = user?.role === "editor";
  const [tillsynDialog, setTillsynDialog] = useState(false);
  const [ny, setNy] = useState({ lagar: [] as string[], subtyp: "REGELBUNDEN", planerat: "", anledning: "" });
  const [startar, setStartar] = useState(false);
  const [remissDialog, setRemissDialog] = useState(false);
  const [remiss, setRemiss] = useState({ subtyp: "SERVERINGSTILLSTAND", remittent: "", remittentArende: "", svarSenast: "", beskrivning: "" });
  const [remissFiler, setRemissFiler] = useState<File[]>([]);
  const [handelseDialog, setHandelseDialog] = useState(false);
  const [handelse, setHandelse] = useState({ kategori: "TIPS", datum: new Date().toISOString().slice(0, 10), text: "", inkomVia: "Telefon", uppgiftslamnare: "", insatsrapport: "IR-2026-0412" });
  const [handelseFiler, setHandelseFiler] = useState<File[]>([]);
  const [andringDialog, setAndringDialog] = useState(false);
  const [andring, setAndring] = useState({ subtyp: "ANLAGGNING", anmalare: "", inkomVia: "Telefon", text: "" });
  const [anmPersoner, setAnmPersoner] = useState<{ roll: string; namn: string; pnr: string }[]>([{ roll: "RESPONSIBLE_PERSON", namn: "", pnr: "" }]);

  const hamta = () => hamtaAnlaggning(id!).then(setA).catch((e) => setFel(apiErrorMessage(e, "Anläggningen kunde inte hämtas.")));
  useEffect(() => { hamta(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [id]);

  if (fel) return <AdminRam titel="Anläggning"><Alert severity="error">{fel}</Alert></AdminRam>;
  if (!a) return <AdminRam titel="Anläggning"><Typography>Hämtar…</Typography></AdminRam>;

  const grupp = (lage: string) => a.parter.filter((p) => p.lage === lage);
  const part = (p: AnlaggningPart) => (
    <Stack key={p.id} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ py: 0.5 }}>
      <Chip size="small" label={p.rollText} sx={{ minWidth: 170 }} />
      {p.typ === "ORG"
        ? <Link component="button" onClick={() => navigate(`/admin/organisationer/${p.idnr.replace(/\D/g, "")}`)}>{p.namn}</Link>
        : <Typography variant="body2">{p.namn}</Typography>}
      <Typography variant="body2" color="text.secondary">{p.idnr} · från {sv(p.fran)}{p.till ? ` till ${sv(p.till)}` : ""}</Typography>
    </Stack>
  );

  async function sparaStatus() {
    try {
      await andraAnlaggningsstatus(a!.id, { status: statusDialog!, motivering, nyttNamn: statusDialog === "AKTIV" ? nyttNamn : undefined });
      setStatusDialog(null); setMotivering(""); setNyttNamn(""); hamta();
    } catch (e) { setFel(apiErrorMessage(e, "Statusen kunde inte ändras.")); }
  }


  return (
    <AdminRam titel="Anläggning">
      <>
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction={{ xs: "column", md: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Typography variant="overline" component="p">{a.id} · {a.typ}</Typography>
              <Typography variant="h4" component="h1">{a.namn}</Typography>
              <Typography variant="body2" color="text.secondary">{a.adress} · {a.kommun} · {a.lagar.join(" och ")}</Typography>
            </Box>
            <Stack direction="row" spacing={1} alignItems="flex-start" flexWrap="wrap" useFlexGap>
              <Chip label={STATUS[a.status] ?? a.status} color={a.status === "AKTIV" ? "success" : "default"} />
              <Chip label={`Tillsynsklass ${a.klass}`} color={a.klass === "A" ? "primary" : "default"} variant="outlined" />
              <Chip size="small" label="Nytt i tjänsten" />
            </Stack>
          </Stack>
          <SekretessAnlaggning anlId={a.id} sekretess={a.sekretess} onAndrad={() => hamta()} />
          {a.pagaendeAndringar.length > 0 && (
            <Alert severity="info" sx={{ mt: 2 }}>
              Pågående ändring: {a.pagaendeAndringar.map((p, i) => (
                <span key={p.id}>{i > 0 && ", "}<Link component="button" onClick={() => navigate(`/admin/errands/${p.id}`)}>{p.title} ({p.errandNumber})</Link></span>
              ))}. Uppgifterna nedan gäller tills ändringen är godkänd.
            </Alert>
          )}
          {a.frist.passerad && a.status === "AKTIV" && (
            <Alert severity="warning" sx={{ mt: 2 }}>
              {a.frist.nasta ? `Tillsynsfristen passerades ${sv(a.frist.nasta)}.` : "Anläggningen har ingen genomförd tillsyn."} Planera en tillsyn.
            </Alert>
          )}
          <Stack direction="row" spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
            <Button size="small" variant="contained" disabled={!kanAndra || a.status !== "AKTIV"}
              onClick={() => { setNy({ lagar: a.lagar, subtyp: a.frist.passerad ? "REGELBUNDEN" : "HANDELSEBASERAD", planerat: "", anledning: "" }); setTillsynDialog(true); }}>
              Ny tillsyn
            </Button>
            <Button size="small" variant="outlined" disabled={!kanAndra || a.status !== "AKTIV"} onClick={() => setHandelseDialog(true)}>Dokumentera händelse</Button>
            <Button size="small" variant="outlined" disabled={!kanAndra} onClick={() => { setRemiss({ subtyp: "SERVERINGSTILLSTAND", remittent: "", remittentArende: "", svarSenast: new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10), beskrivning: "" }); setRemissDialog(true); }}>Ny remiss</Button>
            {a.andraSystem.some((s) => /alkohol/i.test(s.system)) && (
              <Button size="small" variant="outlined" disabled={!kanAndra || startar} onClick={async () => {
                setStartar(true);
                try { navigate(`/admin/errands/${await hamtaAotRemiss(a.id)}`); } catch (e) { setFel(apiErrorMessage(e, "Remissen kunde inte hämtas.")); } finally { setStartar(false); }
              }}>Hämta remiss från Alkohol och tobak</Button>
            )}
            <Button size="small" variant="outlined" disabled={!kanAndra} onClick={() => setAndringDialog(true)}>Anmäl ändring</Button>
            <Box sx={{ flex: 1 }} />
            {kanAndra && a.status === "AKTIV" && <Button size="small" onClick={() => setStatusDialog("UPPHORD")}>Verksamheten har upphört</Button>}
            {kanAndra && a.status === "AKTIV" && <Button size="small" onClick={() => setStatusDialog("MAKULERAD")}>Makulera</Button>}
            {kanAndra && a.status !== "AKTIV" && <Button size="small" onClick={() => setStatusDialog("AKTIV")}>Återöppna</Button>}
            {kanAndra && a.chef && (
              <Button size="small" color="error" onClick={async () => {
                try { await raderaAnlaggning(a.id); navigate("/admin/anlaggningar"); } catch (e) { setFel(apiErrorMessage(e, "Anläggningen kunde inte raderas.")); }
              }}>Radera</Button>
            )}
          </Stack>
        </Paper>

        <Paper>
          <Tabs value={flik} onChange={(_, v) => setFlik(v)} aria-label="Anläggningens flikar" variant="scrollable">
            <Tab label="Översikt" id="flik-0" aria-controls="panel-0" />
            <Tab label={`Ärenden (${a.arenden.length + a.andraSystem.length})`} id="flik-1" aria-controls="panel-1" />
            <Tab label={`Tillstånd (${a.tillstand.length})`} id="flik-2" aria-controls="panel-2" />
            <Tab label="Ändringslogg" id="flik-3" aria-controls="panel-3" />
          </Tabs>
          <Divider />
          <Box sx={{ p: 3 }} role="tabpanel" id={`panel-${flik}`} aria-labelledby={`flik-${flik}`}>
            {flik === 0 && (
              <Stack spacing={3}>
                <Box>
                  <Typography variant="h6" component="h2" gutterBottom>Egenskaper</Typography>
                  <Rad etikett="Typ">{a.typ}</Rad>
                  <Rad etikett="Adress">{a.adress}</Rad>
                  <Rad etikett="Kommun">{a.kommun}</Rad>
                  {a.byggar && <Rad etikett="Byggår">{a.byggar}</Rad>}
                  {a.koordinater && <Rad etikett="Koordinater (SWEREF 99 TM)">N {a.koordinater.n}, E {a.koordinater.e}</Rad>}
                  {a.tidigareNamn.length > 0 && <Rad etikett="Tidigare namn">{a.tidigareNamn.map((t) => `${t.namn} (till ${sv(t.till)})`).join(", ")}</Rad>}
                </Box>
                <Box>
                  <Typography variant="h6" component="h2" gutterBottom>Grund för tillsyn och tillsynsfrist</Typography>
                  <Rad etikett="Grund för tillsyn">{a.grundText || "Ej angiven"}</Rad>
                  <Rad etikett="Tillsynsklass">{a.klass}</Rad>
                  <Rad etikett="Tillsynsfrist">{a.frist.text}{a.frist.avviker ? " (avviker från typens intervall)" : " (typens intervall)"}</Rad>
                  {a.frist.skal && <Rad etikett="Skäl för tillsynsfristen">{a.frist.skal}</Rad>}
                  <Rad etikett="Senaste tillsyn">{a.senasteTillsyn ? sv(a.senasteTillsyn) : "Ingen tillsyn gjord"}</Rad>
                  <Rad etikett="Nästa tillsyn">{a.frist.ar == null ? "Ingen tillsyn" : a.frist.nasta ? sv(a.frist.nasta) : "Så snart som möjligt"}</Rad>
                </Box>
                <Box>
                  <Typography variant="h6" component="h2" gutterBottom>Parter</Typography>
                  {(["NUVARANDE", "KOMMANDE", "TIDIGARE"] as const).map((l) => grupp(l).length > 0 && (
                    <Box key={l} sx={{ mb: 1 }}>
                      <Typography variant="subtitle2" component="h3">{LAGE[l]}</Typography>
                      {grupp(l).map(part)}
                    </Box>
                  ))}
                </Box>
                <Box>
                  <Stack direction="row" justifyContent="space-between" alignItems="center">
                    <Typography variant="h6" component="h2" gutterBottom>Fastigheter, byggnader och eldstäder</Typography>
                    <Button size="small" onClick={() => jamforLagfarnaAgare(a.id).then(setJamforelse)}>Jämför lagfarna ägare</Button>
                  </Stack>
                  {a.fastigheter.map((f) => (
                    <Rad key={f.beteckning} etikett={f.beteckning}>{f.byggnader.length ? f.byggnader.join(", ") : "Inga byggnader registrerade"}</Rad>
                  ))}
                  {a.sotningsobjekt.length > 0 && (
                    <Rad etikett="Eldstäder och sotningsobjekt">{a.sotningsobjekt.map((s) => `${s.beskrivning}${s.byggnad ? ` (${s.byggnad})` : ""}`).join(", ")}</Rad>
                  )}
                  {jamforelse && (
                    <Stack spacing={1} sx={{ mt: 1 }}>
                      {jamforelse.map((j) => (
                        <Alert key={j.beteckning} severity={j.stammer ? "success" : "warning"}>
                          <strong>{j.beteckning}:</strong>{" "}
                          {j.lagfarna.length === 0 ? "Lantmäteriet har inga lagfarna ägare för fastigheten." : j.stammer
                            ? `Lagfarna ägare stämmer med registret (${j.lagfarna.map((l) => l.namn).join(", ")}).`
                            : `Lagfarna ägare hos Lantmäteriet: ${j.lagfarna.map((l) => `${l.namn} (${l.idnr})`).join(", ")}. I registret: ${j.iRegistret.map((l) => l.namn).join(", ") || "ingen"}. Anmäl ändring för att uppdatera.`}
                        </Alert>
                      ))}
                      <Typography variant="caption" color="text.secondary">Uppgifterna från Lantmäteriet är simulerade i demon.</Typography>
                    </Stack>
                  )}
                </Box>
              </Stack>
            )}
            {flik === 1 && (
              <Stack spacing={2}>
                {a.arenden.length === 0 && <Typography variant="body2">Inga ärenden är kopplade till anläggningen.</Typography>}
                {a.arenden.length > 0 && (
                  <Table size="small">
                    <caption style={{ captionSide: "top", textAlign: "left", padding: 0 }}>Ärenden i räddningstjänsten</caption>
                    <TableHead><TableRow>{["Ärende", "Typ", "Inkom", "Status"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
                    <TableBody>
                      {a.arenden.map((e) => (
                        <TableRow key={e.id} hover sx={{ cursor: "pointer" }} onClick={() => navigate(`/admin/errands/${e.id}`)}>
                          <TableCell>{e.errandNumber}<Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{e.title}</Typography></TableCell>
                          <TableCell>{TYPNAMN[e.typeSlug ?? ""] ?? e.typeSlug}</TableCell>
                          <TableCell>{sv(e.created)}</TableCell>
                          <TableCell><ErrandStatusChip status={e.status} /></TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                )}
                {a.andraSystem.length > 0 && (
                  <Box>
                    <Stack direction="row" spacing={1} alignItems="center">
                      <Typography variant="subtitle2" component="h3">Ärenden i andra system</Typography>
                      <Chip size="small" label="Simulerad i demon" />
                    </Stack>
                    {a.andraSystem.map((s) => <Rad key={s.arende} etikett={`${s.system} ${s.arende}`}>{s.text}</Rad>)}
                  </Box>
                )}
              </Stack>
            )}
            {flik === 2 && (
              a.tillstand.length === 0 ? <Typography variant="body2">Inga tillstånd är utfärdade för anläggningen i den nya tjänsten.</Typography> : (
                <Table size="small">
                  <caption style={{ captionSide: "top", textAlign: "left", padding: 0 }}>Utfärdade tillstånd</caption>
                  <TableHead><TableRow>{["Tillstånd", "Gäller", "Status", "Villkor"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
                  <TableBody>
                    {a.tillstand.map((p) => (
                      <TableRow key={p.id} hover sx={{ cursor: "pointer" }} onClick={() => navigate(`/admin/errands/${p.errandId}`)}>
                        <TableCell>{(slagForTyp(p.typeSlug) ? SLAG[slagForTyp(p.typeSlug)!].kort : p.permitType)}<Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{p.errandNumber}</Typography></TableCell>
                        <TableCell>{p.validFrom} – {p.validUntil}</TableCell>
                        <TableCell>{p.status === "REVOKED" ? "Återkallat" : "Gäller"}</TableCell>
                        <TableCell sx={{ whiteSpace: "pre-line" }}>{p.conditions || "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )
            )}
            {flik === 3 && (
              <Table size="small">
                <caption style={{ captionSide: "top", textAlign: "left", padding: 0 }}>Ändringar av anläggningen, senaste först</caption>
                <TableHead><TableRow>{["Datum", "Händelse", "Fält", "Före", "Efter", "Av"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
                <TableBody>
                  {[...a.logg].reverse().map((l, i) => (
                    <TableRow key={i}>
                      <TableCell>{sv(l.tid)}</TableCell>
                      <TableCell>{l.handelse}</TableCell>
                      <TableCell>{l.falt ?? ""}</TableCell>
                      <TableCell>{l.fore ?? ""}</TableCell>
                      <TableCell>{l.efter ?? ""}</TableCell>
                      <TableCell>{l.av}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </Box>
        </Paper>
      </Stack>

      <Dialog open={andringDialog} onClose={() => setAndringDialog(false)} fullWidth maxWidth="sm">
        <DialogTitle>Anmäl ändring av {a.namn}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Vad gäller anmälan?" value={andring.subtyp} onChange={(e) => setAndring({ ...andring, subtyp: e.target.value })}>
              <MenuItem value="ANLAGGNING">Ändring av anläggningen (namn, parter, fastigheter, grund, frist)</MenuItem>
              <MenuItem value="FORESTANDARE">Ny föreståndare för brandfarlig vara</MenuItem>
              <MenuItem value="PERSONER">Ändrade personer för explosiv vara</MenuItem>
              <MenuItem value="ANMALAN_18A">Anmälan enligt 18 a § LBE</MenuItem>
            </TextField>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField required fullWidth label="Anmälare" value={andring.anmalare} onChange={(e) => setAndring({ ...andring, anmalare: e.target.value })} />
              <TextField select label="Inkom via" value={andring.inkomVia} onChange={(e) => setAndring({ ...andring, inkomVia: e.target.value })} sx={{ minWidth: 160 }}>
                {["Telefon", "E-post", "Brev", "Besök", "Mina sidor", "Egen iakttagelse"].map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
              </TextField>
            </Stack>
            <TextField required multiline minRows={2} label={andring.subtyp === "ANMALAN_18A" ? "Vad anmäls? (användning av explosiv vara eller flyttbart förråd)" : "Beskriv ändringen"} value={andring.text} onChange={(e) => setAndring({ ...andring, text: e.target.value })} />
            {(andring.subtyp === "FORESTANDARE" || andring.subtyp === "PERSONER") && (
              <PersonRader personer={anmPersoner} setPersoner={setAnmPersoner} flera={andring.subtyp === "PERSONER"} lasRoll={andring.subtyp === "FORESTANDARE"} />
            )}
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAndringDialog(false)}>Avbryt</Button>
          <Button variant="contained" disabled={startar || !andring.anmalare.trim() || !andring.text.trim() || ((andring.subtyp === "FORESTANDARE" || andring.subtyp === "PERSONER") && !personerKlara(anmPersoner))} onClick={async () => {
            setStartar(true);
            try {
              const nid = await anmalAndring(a.id, { ...andring, personer: andring.subtyp === "FORESTANDARE" || andring.subtyp === "PERSONER" ? anmPersoner : [] });
              navigate(`/admin/errands/${nid}`);
            } catch (e) { setFel(apiErrorMessage(e, "Ändringen kunde inte anmälas.")); setAndringDialog(false); } finally { setStartar(false); }
          }}>Anmäl ändring</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={remissDialog} onClose={() => setRemissDialog(false)} fullWidth maxWidth="sm">
        <DialogTitle>Ny remiss om {a.namn}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Remissen gäller" value={remiss.subtyp} onChange={(e) => setRemiss({ ...remiss, subtyp: e.target.value })}>
              {Object.entries(REMISSTYPER).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
            </TextField>
            <TextField required label="Remittent" placeholder="Till exempel Bygglovsavdelningen, Sundsvalls kommun" value={remiss.remittent} onChange={(e) => setRemiss({ ...remiss, remittent: e.target.value })} />
            <TextField label="Remittentens ärendenummer" value={remiss.remittentArende} onChange={(e) => setRemiss({ ...remiss, remittentArende: e.target.value })} />
            <TextField required type="date" label="Svar senast" InputLabelProps={{ shrink: true }} value={remiss.svarSenast} onChange={(e) => setRemiss({ ...remiss, svarSenast: e.target.value })} />
            <TextField label="Vad remissen gäller" multiline minRows={2} value={remiss.beskrivning} onChange={(e) => setRemiss({ ...remiss, beskrivning: e.target.value })} />
            <FilVal filer={remissFiler} setFiler={setRemissFiler} etikett="Bifoga remissens underlag" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setRemissDialog(false)}>Avbryt</Button>
          <Button variant="contained" disabled={startar || !remiss.remittent.trim() || !remiss.svarSenast} onClick={async () => {
            setStartar(true);
            try { const nid = await registreraRemiss(a.id, remiss, remissFiler); setRemissFiler([]); navigate(`/admin/errands/${nid}`); }
            catch (e) { setFel(apiErrorMessage(e, "Remissen kunde inte registreras.")); setRemissDialog(false); } finally { setStartar(false); }
          }}>Registrera remiss</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={handelseDialog} onClose={() => setHandelseDialog(false)} fullWidth maxWidth="sm">
        <DialogTitle>Dokumentera händelse på {a.namn}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <TextField select label="Vad har hänt?" value={handelse.kategori} onChange={(e) => setHandelse({ ...handelse, kategori: e.target.value })}>
              {Object.entries(HANDELSER).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
            </TextField>
            {(handelse.kategori === "TIPS" || handelse.kategori === "RADDNINGSINSATS") && (
              <Alert severity="info">Blir ett eget ärende som ska bedömas: tillsyn inleds eller avslutas med motivering.</Alert>
            )}
            <TextField type="date" label="Datum" InputLabelProps={{ shrink: true }} value={handelse.datum} onChange={(e) => setHandelse({ ...handelse, datum: e.target.value })} />
            {handelse.kategori === "TIPS" && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField select label="Inkom via" value={handelse.inkomVia} onChange={(e) => setHandelse({ ...handelse, inkomVia: e.target.value })} sx={{ minWidth: 160 }}>
                  {["Telefon", "E-post", "Besök", "Annan myndighet"].map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
                </TextField>
                <TextField fullWidth label="Uppgiftslämnare (tomt = anonym)" value={handelse.uppgiftslamnare} onChange={(e) => setHandelse({ ...handelse, uppgiftslamnare: e.target.value })} />
              </Stack>
            )}
            {handelse.kategori === "RADDNINGSINSATS" && (
              <TextField label="Insatsrapport i Daedalos" value={handelse.insatsrapport} onChange={(e) => setHandelse({ ...handelse, insatsrapport: e.target.value })} helperText="Rapporten visas i bedömningen (simulerad i demon)" />
            )}
            <TextField required label="Beskrivning" multiline minRows={3} value={handelse.text} onChange={(e) => setHandelse({ ...handelse, text: e.target.value })} />
            <FilVal filer={handelseFiler} setFiler={setHandelseFiler} etikett="Bifoga foto eller dokument" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setHandelseDialog(false)}>Avbryt</Button>
          <Button variant="contained" disabled={startar || !handelse.text.trim()} onClick={async () => {
            setStartar(true);
            try {
              const falt: Record<string, string> = { kategori: handelse.kategori, datum: handelse.datum, text: handelse.text };
              if (handelse.kategori === "TIPS") { falt.inkomVia = handelse.inkomVia; falt.uppgiftslamnare = handelse.uppgiftslamnare; }
              if (handelse.kategori === "RADDNINGSINSATS") falt.insatsrapport = handelse.insatsrapport;
              const nid = await dokumenteraHandelse(a.id, falt, handelseFiler);
              setHandelseFiler([]); setHandelseDialog(false);
              navigate(`/admin/errands/${nid}`);
            } catch (e) { setFel(apiErrorMessage(e, "Händelsen kunde inte sparas.")); setHandelseDialog(false); } finally { setStartar(false); }
          }}>Spara</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={tillsynDialog} onClose={() => setTillsynDialog(false)} fullWidth maxWidth="sm">
        <DialogTitle>Ny tillsyn av {a.namn}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <FormGroup row>
              {["LSO", "LBE"].map((l) => (
                <FormControlLabel key={l} label={l === "LSO" ? "LSO (skydd mot olyckor)" : "LBE (brandfarliga och explosiva varor)"}
                  control={<Checkbox checked={ny.lagar.includes(l)} onChange={(e) => setNy({ ...ny, lagar: e.target.checked ? [...ny.lagar, l] : ny.lagar.filter((x) => x !== l) })} />} />
              ))}
            </FormGroup>
            <TextField select label="Typ av tillsyn" value={ny.subtyp} onChange={(e) => setNy({ ...ny, subtyp: e.target.value })}>
              {Object.entries(TILLSYNSTYPER).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
            </TextField>
            <TextField type="date" label="Planerat platsbesök (valfritt)" InputLabelProps={{ shrink: true }} value={ny.planerat} onChange={(e) => setNy({ ...ny, planerat: e.target.value })} />
            <TextField label="Anledning (valfritt)" multiline minRows={2} value={ny.anledning} onChange={(e) => setNy({ ...ny, anledning: e.target.value })}
              helperText="Till exempel tips från allmänheten eller iakttagelse vid räddningsinsats" />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setTillsynDialog(false)}>Avbryt</Button>
          <Button variant="contained" disabled={startar || ny.lagar.length === 0} onClick={async () => {
            setStartar(true);
            try { const nyttId = await startaTillsyn(a.id, ny); navigate(`/admin/errands/${nyttId}`); }
            catch (e) { setFel(apiErrorMessage(e, "Tillsynen kunde inte startas.")); setTillsynDialog(false); }
            finally { setStartar(false); }
          }}>Starta tillsyn</Button>
        </DialogActions>
      </Dialog>

      <Dialog open={!!statusDialog} onClose={() => setStatusDialog(null)} fullWidth maxWidth="sm">
        <DialogTitle>{statusDialog === "AKTIV" ? "Återöppna anläggningen" : statusDialog === "MAKULERAD" ? "Makulera anläggningen" : "Verksamheten har upphört"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {statusDialog === "AKTIV" && (
              <TextField label="Nytt namn (valfritt)" value={nyttNamn} onChange={(e) => setNyttNamn(e.target.value)} helperText="Det nuvarande namnet sparas som tidigare namn" />
            )}
            <TextField label="Motivering" multiline minRows={2} required value={motivering} onChange={(e) => setMotivering(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setStatusDialog(null)}>Avbryt</Button>
          <Button variant="contained" disabled={!motivering.trim()} onClick={sparaStatus}>Spara</Button>
        </DialogActions>
      </Dialog>
      </>
    </AdminRam>
  );
}
