import { useState } from "react";
import { Alert, Box, Button, Chip, Collapse, Divider, Link, Paper, Stack, Tab, Tabs, TextField, Typography } from "@mui/material";
import { ExpandLess, ExpandMore, MailOutline } from "@mui/icons-material";
import type { ErrandDetail } from "@/api/api-service";
import { adminAttachmentDownloadUrl, citizenAttachmentDownloadUrl, registreraTid, sattSvarSenast, skickaMeddelande, sparaMeddelandeBilaga } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { FilVal } from "@/components/tillstand/FilVal";
import { Saknas } from "@/components/Saknas";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Funktioner i alla ärenden (Nytt i tjänsten), högst upp i ärendet. Handläggaren: meddelanden, svar senast
 * och tid. Den sökande: meddelanden. En kompakt rad sammanfattar och fälls ut med ett klick, och automatiskt
 * när det finns nya meddelanden. Vem som gjort vad visas i tidslinjen.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const svTid = (d?: string) => (d ? new Date(d).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "");
const tim = (m: number) => `${Math.floor(m / 60)} h ${m % 60} min`;

export function ArendePanel({ data, roll, onAndrad }: { data: ErrandDetail; roll: "admin" | "citizen"; onAndrad: () => void }) {
  const { user } = useAuth();
  const f = data.arendefunktioner;
  const id = data.errand.id!;
  const kan = roll === "citizen" || user?.role === "editor";
  const [flik, setFlik] = useState(0);
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const [text, setText] = useState("");
  const [filer, setFiler] = useState<File[]>([]);
  const [svar, setSvar] = useState(f?.svarSenast ?? "");
  const [tid, setTid] = useState({ datum: new Date().toISOString().slice(0, 10), minuter: "", aktivitet: "" });
  const minRiktning = roll === "admin" ? "UT" : "IN";
  const senastMitt = [...(f?.meddelanden ?? [])].reverse().find((m) => m.riktning === minRiktning)?.tid ?? "";
  const nya = (f?.meddelanden ?? []).filter((m) => m.riktning !== minRiktning && m.tid > senastMitt).length;
  const [oppen, setOppen] = useState(nya > 0);
  if (!f) return null;
  const url = (aid: string) => (roll === "admin" ? adminAttachmentDownloadUrl(id, aid) : citizenAttachmentDownloadUrl(id, aid));
  const gor = async (fn: () => Promise<void>, efter?: () => void) => {
    setArbetar(true); setFel(null);
    try { await fn(); efter?.(); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Det gick inte att spara.")); } finally { setArbetar(false); }
  };
  const harSokande = !!data.errand.reporterUserId || !!data.errand.applicantEmail;
  const flikar = roll === "admin" ? ["Meddelanden", "Svar senast", "Tid"] : ["Meddelanden"];
  const idag = new Date().toISOString().slice(0, 10);
  const veckan = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  return (
    <Paper sx={{ mb: 2, borderLeft: 4, borderColor: nya > 0 ? "warning.main" : "divider" }} component="section" aria-label={roll === "admin" ? "Meddelanden, svar senast och tid" : "Meddelanden"}>
      <Stack direction={{ xs: "column", sm: "row" }} alignItems={{ sm: "center" }} spacing={1} sx={{ px: 2, py: 1 }}>
        <MailOutline color="action" />
        <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>{roll === "admin" ? "Meddelanden, svar senast och tid" : "Meddelanden"}</Typography>
        <Stack direction="row" spacing={1} sx={{ flex: 1, flexWrap: "wrap" }} useFlexGap>
          <Chip size="small" label={`${f.meddelanden.length} meddelanden`} />
          {nya > 0 && <Chip size="small" color="warning" label={`${nya} ${nya === 1 ? "nytt" : "nya"}`} />}
          {roll === "admin" && f.ny && <Chip size="small" color="info" label="Ny – ingen handläggare" />}
          {roll === "admin" && f.svarSenast && (
            <Chip size="small" color={f.svarSenast < idag ? "error" : f.svarSenast <= veckan ? "warning" : "default"} label={`Svar senast ${sv(f.svarSenast)}`} />
          )}
          {roll === "admin" && f.tid && f.tid.totaltMinuter > 0 && <Chip size="small" label={`Tid ${tim(f.tid.totaltMinuter)}`} />}
        </Stack>
        <Button size="small" onClick={() => setOppen(!oppen)} endIcon={oppen ? <ExpandLess /> : <ExpandMore />} aria-expanded={oppen}>
          {oppen ? "Dölj" : roll === "admin" ? "Visa" : "Visa och skriv"}
        </Button>
      </Stack>
      <Collapse in={oppen}>
      {roll === "admin" && (
        <Tabs value={flik} onChange={(_, v) => setFlik(v)} aria-label="Meddelanden, svar senast och tid" variant="scrollable">
          {flikar.map((t, i) => <Tab key={t} label={t} id={`af-${i}`} aria-controls={`afp-${i}`} />)}
        </Tabs>
      )}
      <Divider />
      <Box sx={{ p: 2 }} role="tabpanel" id={`afp-${flik}`} aria-labelledby={`af-${flik}`}>
        {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}

        {flik === 0 && (
          <Stack spacing={1.5}>
            {f.meddelanden.length === 0 && <Typography variant="body2" color="text.secondary">Inga meddelanden ännu.</Typography>}
            {f.meddelanden.map((m) => {
              const fran = (m.riktning === "UT") === (roll === "admin");
              return (
                <Box key={m.tid} sx={{ p: 1.5, borderRadius: 1, bgcolor: fran ? "action.selected" : "action.hover", ml: fran ? 4 : 0, mr: fran ? 0 : 4 }}>
                  <Typography variant="caption" color="text.secondary">
                    {m.riktning === "UT" ? (roll === "admin" ? `Till sökanden · ${m.avNamn ?? ""}` : "Från räddningstjänsten") : roll === "admin" ? "Från sökanden" : "Ditt meddelande"} · {svTid(m.tid)}
                  </Typography>
                  <Typography variant="body2" sx={{ whiteSpace: "pre-line" }}>{m.text}</Typography>
                  {m.bilagor.map((b) => (
                    <Stack key={b.id} direction="row" spacing={1} alignItems="center">
                      <Link href={url(b.id)} target="_blank" rel="noopener" variant="body2">{b.namn}</Link>
                      {roll === "admin" && m.riktning === "IN" && (m.sparade.includes(b.id)
                        ? <Chip size="small" color="success" variant="outlined" label="Sparad i ärendet" />
                        : <Button size="small" disabled={arbetar || !kan} onClick={() => gor(() => sparaMeddelandeBilaga(id, b))}>Spara i ärendet</Button>)}
                    </Stack>
                  ))}
                </Box>
              );
            })}
            {kan && (roll === "citizen" || harSokande) ? (
              <Stack spacing={1}>
                <TextField required multiline minRows={2} label={roll === "admin" ? "Meddelande till sökanden" : "Meddelande till räddningstjänsten"} value={text} onChange={(e) => setText(e.target.value)} />
                <FilVal filer={filer} setFiler={setFiler} etikett="Bifoga filer" disabled={arbetar} />
                <Box>
                  <Button size="small" variant="contained" disabled={arbetar || !text.trim()} onClick={() => gor(() => skickaMeddelande(roll, id, text, filer), () => { setText(""); setFiler([]); })}>Skicka</Button>
                  {roll === "admin" && <Typography variant="caption" sx={{ ml: 1 }} color="text.secondary">Den sökande får en notis och e-post (skickas inte i demon).</Typography>}
                </Box>
              </Stack>
            ) : roll === "admin" && <Typography variant="body2" color="text.secondary">Ärendet har ingen sökande att skicka meddelanden till.</Typography>}
          </Stack>
        )}

        {roll === "admin" && flik === 1 && (
          <Stack spacing={1}>
            <Typography variant="body2">Datumet syns i arbetskön och markeras en vecka innan.</Typography>
            <Stack direction="row" spacing={1}>
              <TextField size="small" type="date" label="Svar senast" InputLabelProps={{ shrink: true }} value={svar} onChange={(e) => setSvar(e.target.value)} />
              <Button size="small" variant="outlined" disabled={arbetar || !kan || !svar} onClick={() => gor(() => sattSvarSenast(id, svar))}>Spara</Button>
              {f.svarSenast && <Button size="small" disabled={arbetar || !kan} onClick={() => gor(() => sattSvarSenast(id, ""), () => setSvar(""))}>Ta bort</Button>}
            </Stack>
          </Stack>
        )}

        {roll === "admin" && flik === 2 && f.tid && (
          <Stack spacing={1.5}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={3}>
              <Box><Typography variant="caption" color="text.secondary">Nedlagd tid</Typography><Typography variant="h6">{tim(f.tid.totaltMinuter)}</Typography></Box>
              <Box><Typography variant="caption" color="text.secondary">Handläggningstid</Typography><Typography variant="h6">{f.tid.handlaggningsdagar} dagar</Typography></Box>
              <Box><Typography variant="caption" color="text.secondary">Väntan på sökanden (räknas inte)</Typography><Typography variant="h6">{f.tid.vantedagar} dagar</Typography></Box>
            </Stack>
            {f.tid.poster.map((p) => (
              <Typography key={p.tid} variant="body2">{sv(p.datum)} · {p.minuter} min · {p.aktivitet} · {p.avNamn}</Typography>
            ))}
            {kan && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField required size="small" type="date" label="Datum" InputLabelProps={{ shrink: true }} value={tid.datum} onChange={(e) => setTid({ ...tid, datum: e.target.value })} />
                <TextField required size="small" type="number" label="Minuter" value={tid.minuter} onChange={(e) => setTid({ ...tid, minuter: e.target.value })} sx={{ width: 120 }} inputProps={{ min: 1, max: 1440 }} />
                <TextField required size="small" fullWidth label="Vad avser tiden?" placeholder="Till exempel platsbesök, granskning, beslut" value={tid.aktivitet} onChange={(e) => setTid({ ...tid, aktivitet: e.target.value })} />
                <Button size="small" variant="outlined" disabled={arbetar || !tid.datum || !(Number(tid.minuter) > 0) || !tid.aktivitet.trim()}
                  onClick={() => gor(() => registreraTid(id, { datum: tid.datum, minuter: Number(tid.minuter), aktivitet: tid.aktivitet }), () => setTid({ ...tid, minuter: "", aktivitet: "" }))}>Registrera</Button>
              </Stack>
            )}
            <Saknas lista={[kan && tid.minuter !== "" && !(Number(tid.minuter) > 0) && "tid i minuter"]} />
          </Stack>
        )}

      </Box>
      </Collapse>
    </Paper>
  );
}
