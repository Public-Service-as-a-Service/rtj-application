import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Chip, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, ToggleButton, ToggleButtonGroup, Typography } from "@mui/material";
import { LockOutlined, Search } from "@mui/icons-material";
import { hamtaArbetsko, type ArbetskoRad } from "@/api/api-service";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { AdminRam } from "./anlaggning/AdminRam";
import { apiErrorMessage } from "@/utils/apiError";
import { ERRAND_MODULES } from "@/utils/modules";

/**
 * Arbetskö (Nytt i tjänsten, sprinten I3 och Ö1): alla öppna ärenden oavsett typ, med närmaste frist först.
 * Ärenden som ingen har tagit har status Ny (I1).
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");

export function ArbetskoPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState({ typ: "", visa: "", q: "" });
  const [sok, setSok] = useState("");
  const [rader, setRader] = useState<ArbetskoRad[] | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  useEffect(() => { setRader(null); hamtaArbetsko(filter).then(setRader).catch((e) => setFel(apiErrorMessage(e, "Arbetskön kunde inte hämtas."))); }, [filter]);
  const idag = new Date().toISOString().slice(0, 10);
  const veckan = new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10);

  return (
    <AdminRam titel="Arbetskö">
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Typography variant="h4" component="h1" gutterBottom>Arbetskö</Typography>
              <Typography variant="body2">Alla öppna ärenden, oavsett typ. Närmaste frist först.</Typography>
            </Box>
            <Box><Chip size="small" label="Nytt i tjänsten" /></Box>
          </Stack>
          <Box component="fieldset" sx={{ border: 0, p: 0, m: 0, mt: 3 }}>
            <Typography component="legend" variant="subtitle2" sx={{ mb: 1 }}>Filtrera</Typography>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2} alignItems={{ md: "flex-end" }}>
              <Box>
                <Typography variant="caption" color="text.secondary" component="div" id="visa-etikett">Handläggare</Typography>
                <ToggleButtonGroup exclusive size="small" value={filter.visa} onChange={(_, v) => setFilter({ ...filter, visa: v ?? "" })} aria-labelledby="visa-etikett">
                  <ToggleButton value="mina">Mina ärenden</ToggleButton>
                  <ToggleButton value="ingen">Nya, utan handläggare</ToggleButton>
                </ToggleButtonGroup>
              </Box>
              <TextField select size="small" label="Ärendetyp" value={filter.typ} onChange={(e) => setFilter({ ...filter, typ: e.target.value })} sx={{ minWidth: 220 }}>
                <MenuItem value="">Alla ärendetyper</MenuItem>
                {ERRAND_MODULES.map((m) => <MenuItem key={m.typeSlug} value={m.typeSlug}>{m.label}</MenuItem>)}
              </TextField>
              <Stack direction="row" spacing={1} sx={{ flex: 1 }}>
                <TextField size="small" fullWidth label="Sök" placeholder="Ärendenummer, rubrik eller anläggning" value={sok} onChange={(e) => setSok(e.target.value)}
                  onKeyDown={(e) => { if (e.key === "Enter") setFilter({ ...filter, q: sok }); }} />
                <Button variant="contained" startIcon={<Search />} onClick={() => setFilter({ ...filter, q: sok })}>Sök</Button>
              </Stack>
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ mt: 2 }}>
              <Typography variant="body2" role="status" sx={{ flex: 1 }}>
                <strong>Visar:</strong> {[
                  filter.visa === "mina" ? "mina ärenden" : filter.visa === "ingen" ? "nya ärenden utan handläggare" : "alla öppna ärenden",
                  filter.typ ? ERRAND_MODULES.find((m) => m.typeSlug === filter.typ)?.label : "",
                  filter.q ? `sökning ”${filter.q}”` : "",
                ].filter(Boolean).join(" · ")}
              </Typography>
              <Button size="small" variant="outlined" disabled={!filter.visa && !filter.typ && !filter.q} onClick={() => { setFilter({ typ: "", visa: "", q: "" }); setSok(""); }}>Rensa filter</Button>
            </Stack>
          </Box>
        </Paper>
        {fel && <Alert severity="error">{fel}</Alert>}
        <Paper sx={{ overflowX: "auto" }}>
          <Table size="small">
            <caption style={{ captionSide: "top", textAlign: "left", padding: "12px 16px" }}>{rader ? `${rader.length} ärenden` : "Hämtar…"}</caption>
            <TableHead><TableRow>{["Frist", "Ärende", "Typ", "Anläggning", "Status", "Handläggare", "Inkom"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {(rader ?? []).map((r) => (
                <TableRow key={r.id} hover sx={{ cursor: "pointer" }} onClick={() => navigate(`/admin/errands/${r.id}`)}>
                  <TableCell>
                    {r.frist ? (
                      <Stack spacing={0.25}>
                        <Chip size="small" color={r.frist.datum < idag ? "error" : r.frist.datum <= veckan ? "warning" : "default"} label={sv(r.frist.datum)} />
                        <Typography variant="caption" color="text.secondary">{r.frist.text}</Typography>
                      </Stack>
                    ) : <Typography variant="body2" color="text.secondary">—</Typography>}
                  </TableCell>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{r.title}</Typography>
                    <Typography variant="caption" color="text.secondary">{r.errandNumber}</Typography>
                    {r.sekretess ? <Chip size="small" color="error" variant="outlined" icon={<LockOutlined />} label={`Sekretess nivå ${r.sekretess}`} sx={{ ml: 1 }} /> : null}
                  </TableCell>
                  <TableCell>{r.typ}</TableCell>
                  <TableCell>{r.anlaggning?.namn ?? "—"}</TableCell>
                  <TableCell>{r.ny ? <Chip size="small" color="info" label="Ny" /> : <ErrandStatusChip status={r.status} />}</TableCell>
                  <TableCell>{r.handlaggare ?? "—"}</TableCell>
                  <TableCell>{sv(r.created)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      </Stack>
    </AdminRam>
  );
}
