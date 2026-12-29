import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Link, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { fakturaAtgard, hamtaFaktureringOversikt, raindanceFilUrl, skapaRaindance, type FaktureringOversikt, type Fakturapost } from "@/api/api-service";
import { FSTATUS, kr } from "@/components/fakturering/Fakturering";
import { useMinBehorighet } from "@/components/Sekretess";
import { AdminRam } from "./anlaggning/AdminRam";
import { apiErrorMessage } from "@/utils/apiError";
import { useForbund } from "@/forbund/ForbundContext";

/**
 * Fakturering (Nytt i tjänsten): alla fakturaunderlag med status och summor, avslag (chef) och underlag
 * till Raindance (punkt 25, simulerat). Motsvarar attesteringen och fakturaöversikten i MEX-draken.
 */
export function FaktureringPage() {
  const { kommuner } = useForbund();
  const navigate = useNavigate();
  const b = useMinBehorighet();
  const [filter, setFilter] = useState({ status: "", kommun: "", manad: "" });
  const [d, setD] = useState<FaktureringOversikt | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [besked, setBesked] = useState<string | null>(null);
  const [avsla, setAvsla] = useState<Fakturapost | null>(null);
  const [motivering, setMotivering] = useState("");
  const hamta = useCallback(() => hamtaFaktureringOversikt(filter).then(setD).catch((e) => setFel(apiErrorMessage(e, "Faktureringen kunde inte hämtas."))), [filter]);
  useEffect(() => { hamta(); }, [hamta]);
  const chef = !!b?.chef;
  return (
    <AdminRam titel="Fakturering">
      <>
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction="row" justifyContent="space-between">
            <Typography variant="h4" component="h1" gutterBottom>Fakturering</Typography>
            <Box><Chip size="small" label="Nytt i tjänsten" /></Box>
          </Stack>
          <Typography variant="body2">Fakturaunderlag från tillstånd och tillsyn. Godkända underlag skickas till Raindance, som skapar fakturorna.</Typography>
          {d && (
            <Stack direction="row" spacing={3} sx={{ mt: 2 }} useFlexGap flexWrap="wrap">
              {(["NEW", "APPROVED", "INVOICED", "REJECTED"] as const).map((s) => (
                <Box key={s}><Typography variant="caption" color="text.secondary">{FSTATUS[s].text}</Typography><Typography variant="h6">{kr(d.summor[s] ?? 0)}</Typography></Box>
              ))}
            </Stack>
          )}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2 }}>
            <TextField select size="small" label="Status" value={filter.status} onChange={(e) => setFilter({ ...filter, status: e.target.value })} sx={{ minWidth: 160 }}>
              <MenuItem value="">Alla</MenuItem>
              {Object.entries(FSTATUS).map(([v, s]) => <MenuItem key={v} value={v}>{s.text}</MenuItem>)}
            </TextField>
            <TextField select size="small" label="Kommun" value={filter.kommun} onChange={(e) => setFilter({ ...filter, kommun: e.target.value })} sx={{ minWidth: 160 }}>
              <MenuItem value="">Alla</MenuItem>
              {kommuner.map((k) => <MenuItem key={k} value={k}>{k}</MenuItem>)}
            </TextField>
            <TextField size="small" type="month" label="Aviseringsmånad" InputLabelProps={{ shrink: true }} value={filter.manad} onChange={(e) => setFilter({ ...filter, manad: e.target.value })} />
            <Button disabled={!filter.status && !filter.kommun && !filter.manad} onClick={() => setFilter({ status: "", kommun: "", manad: "" })}>Rensa filter</Button>
          </Stack>
        </Paper>
        {fel && <Alert severity="error">{fel}</Alert>}
        {besked && <Alert severity="success" role="status">{besked}</Alert>}
        <Paper sx={{ overflowX: "auto" }}>
          <Table size="small">
            <caption style={{ captionSide: "top", textAlign: "left", padding: "12px 16px" }}>{d ? `${d.poster.length} fakturaunderlag` : "Hämtar…"}</caption>
            <TableHead><TableRow>{["Status", "Ärende", "Mottagare", "Kommun", "Summa", "Avisering", ""].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {(d?.poster ?? []).map((p) => (
                <TableRow key={p.id} hover>
                  <TableCell><Chip size="small" color={FSTATUS[p.status].farg} label={FSTATUS[p.status].text} />{p.raindance && <Typography variant="caption" sx={{ display: "block" }}>{p.raindance.batch}</Typography>}</TableCell>
                  <TableCell><Link component="button" onClick={() => navigate(`/admin/errands/${p.extraParameters.errandId}`)}>{p.extraParameters.errandNumber}</Link></TableCell>
                  <TableCell>{p.recipient.namn}</TableCell>
                  <TableCell>{p.extraParameters.kommun ?? "—"}</TableCell>
                  <TableCell>{kr(p.invoice.totalAmount)}</TableCell>
                  <TableCell>{new Date(p.transferDate).toLocaleDateString("sv-SE")}</TableCell>
                  <TableCell>{chef && p.status !== "INVOICED" && p.status !== "REJECTED" && <Button size="small" color="error" onClick={() => { setAvsla(p); setMotivering(""); }}>Avslå</Button>}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" component="h2" gutterBottom>Underlag till Raindance</Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>Godkända underlag samlas i en fil med kund, referenskod (ärendenummer), motpart, belopp och kontering, och markeras som fakturerade. Simulerat i demon; i den riktiga lösningen gör Billing Preprocessor detta.</Typography>
          {chef ? (
            <Button variant="contained" size="small" onClick={async () => {
              setFel(null); setBesked(null);
              try { const r = await skapaRaindance(); setBesked(`${r.id}: ${r.antal} underlag på ${kr(r.summa)} skickade till Raindance.`); hamta(); }
              catch (e) { setFel(apiErrorMessage(e, "Underlaget kunde inte skapas.")); }
            }}>Skicka godkända underlag till Raindance</Button>
          ) : <Typography variant="body2" color="text.secondary">Görs av chef.</Typography>}
          {(d?.batcher ?? []).length > 0 && (
            <Stack spacing={0.5} sx={{ mt: 2 }}>
              {d!.batcher.map((x) => (
                <Typography key={x.id} variant="body2">{x.id} · {new Date(x.datum).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" })} · {x.antal} underlag · {kr(x.summa)} · <Link href={raindanceFilUrl(x.id)}>Ladda ner filen</Link></Typography>
              ))}
            </Stack>
          )}
        </Paper>
      </Stack>
      <Dialog open={!!avsla} onClose={() => setAvsla(null)} fullWidth maxWidth="sm">
        <DialogTitle>Avslå fakturaunderlag</DialogTitle>
        <DialogContent>
          <Typography variant="body2" sx={{ mb: 2 }}>{avsla?.extraParameters.errandNumber}: {avsla?.recipient.namn}, {avsla && kr(avsla.invoice.totalAmount)}.</Typography>
          <TextField required fullWidth multiline minRows={2} label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)} />
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAvsla(null)}>Avbryt</Button>
          <Button color="error" variant="contained" disabled={!motivering.trim()} onClick={async () => {
            try { await fakturaAtgard(avsla!.id, "avsla", motivering); setAvsla(null); hamta(); } catch (e) { setFel(apiErrorMessage(e, "Underlaget kunde inte avslås.")); setAvsla(null); }
          }}>Avslå</Button>
        </DialogActions>
      </Dialog>
      </>
    </AdminRam>
  );
}
