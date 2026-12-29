import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Chip, Link, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { BarChart } from "@mui/x-charts/BarChart";
import { hamtaStatistik, statistikCsvUrl, type Statistik } from "@/api/api-service";
import { kr } from "@/components/fakturering/Fakturering";
import { AdminRam } from "./anlaggning/AdminRam";
import { apiErrorMessage } from "@/utils/apiError";
import { useForbund } from "@/forbund/ForbundContext";

/**
 * Statistik och uppföljning (Nytt i tjänsten): tillsyner per månad och kommun, beslutstyper, tillstånd,
 * Handläggningstiden (tre månader), chefsvy per handläggare och fakturerat per kommun och bolag (punkt 29, 31, 32, 33).
 * Måtten är ett antagande och ska stämmas av mot dagens Power BI-rapport.
 */
const idag = () => new Date().toISOString().slice(0, 10);

function Nyckeltal({ etikett, varde, under }: { etikett: string; varde: string; under?: string }) {
  return (
    <Paper sx={{ p: 2, flex: 1, minWidth: 160 }}>
      <Typography variant="caption" color="text.secondary">{etikett}</Typography>
      <Typography variant="h4" component="p">{varde}</Typography>
      {under && <Typography variant="caption" color="text.secondary">{under}</Typography>}
    </Paper>
  );
}

function Tabell({ rubrik, kolumner, rader }: { rubrik: string; kolumner: string[]; rader: (string | number)[][] }) {
  return (
    <Box sx={{ overflowX: "auto" }}>
      <Table size="small">
        <caption style={{ captionSide: "top", textAlign: "left", padding: "0 0 4px" }}>{rubrik}</caption>
        <TableHead><TableRow>{kolumner.map((k) => <TableCell key={k} scope="col">{k}</TableCell>)}</TableRow></TableHead>
        <TableBody>
          {rader.length === 0 && <TableRow><TableCell colSpan={kolumner.length}>Inget under perioden.</TableCell></TableRow>}
          {rader.map((r, i) => <TableRow key={i}>{r.map((c, j) => <TableCell key={j}>{c}</TableCell>)}</TableRow>)}
        </TableBody>
      </Table>
    </Box>
  );
}

export function StatistikPage() {
  const { kommuner } = useForbund();
  const navigate = useNavigate();
  const [filter, setFilter] = useState({ fran: `${idag().slice(0, 4)}-01-01`, till: idag(), kommun: "" });
  const [s, setS] = useState<Statistik | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  useEffect(() => { setS(null); hamtaStatistik(filter).then(setS).catch((e) => setFel(apiErrorMessage(e, "Statistiken kunde inte hämtas."))); }, [filter]);
  const manader = s?.tillsyner.perManad ?? [];
  return (
    <AdminRam titel="Statistik och uppföljning">
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction="row" justifyContent="space-between">
            <Typography variant="h4" component="h1" gutterBottom>Statistik och uppföljning</Typography>
            <Box><Chip size="small" label="Nytt i tjänsten" /></Box>
          </Stack>
          <Typography variant="body2">Måtten är vårt förslag och ska stämmas av mot dagens Power BI-rapport. Underlaget per ärende kan laddas ner till kommunens statistikverktyg.</Typography>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2 }} alignItems={{ sm: "center" }}>
            <TextField size="small" type="date" label="Från" InputLabelProps={{ shrink: true }} value={filter.fran} onChange={(e) => setFilter({ ...filter, fran: e.target.value })} />
            <TextField size="small" type="date" label="Till" InputLabelProps={{ shrink: true }} value={filter.till} onChange={(e) => setFilter({ ...filter, till: e.target.value })} />
            <TextField select size="small" label="Kommun" value={filter.kommun} onChange={(e) => setFilter({ ...filter, kommun: e.target.value })} sx={{ minWidth: 160 }}>
              <MenuItem value="">Alla</MenuItem>
              {kommuner.map((k) => <MenuItem key={k} value={k}>{k}</MenuItem>)}
            </TextField>
            <Box sx={{ flex: 1 }} />
            <Button variant="outlined" component="a" href={statistikCsvUrl(filter.kommun)}>Ladda ner underlaget (CSV)</Button>
          </Stack>
        </Paper>
        {fel && <Alert severity="error">{fel}</Alert>}
        {!s ? <Typography variant="body2">Räknar…</Typography> : (
          <>
            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
              <Nyckeltal etikett="Öppna ärenden" varde={String(s.nyckeltal.oppna)} />
              <Nyckeltal etikett="Inkomna under perioden" varde={String(s.nyckeltal.inkomna)} />
              <Nyckeltal etikett="Beslut under perioden" varde={String(s.nyckeltal.beslut)} />
              <Nyckeltal etikett="Beslut inom tre månader" varde={s.nyckeltal.andelInom90 == null ? "–" : `${s.nyckeltal.andelInom90} %`} under="Tillstånd, från fullständig ansökan" />
              <Nyckeltal etikett="Fakturerat" varde={kr(s.nyckeltal.fakturerat)} />
            </Stack>

            <Paper sx={{ p: 3 }} component="section" aria-labelledby="st-tillsyn">
              <Typography id="st-tillsyn" variant="h6" component="h2">Tillsyner</Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>{s.tillsyner.totalt} tillsyner under perioden, varav {s.tillsyner.medForelaggande} med föreläggande eller förbud.</Typography>
              {manader.length > 0 && (
                <Box sx={{ height: 280 }} aria-hidden="true">
                  <BarChart
                    xAxis={[{ scaleType: "band", data: manader.map((m) => m.manad) }]}
                    series={s.tillsyner.kommuner.map((k) => ({ label: k, stack: "kommun", data: manader.map((m) => Number(m[k] ?? 0)) }))}
                    height={260}
                  />
                </Box>
              )}
              <Tabell rubrik="Tillsyner per månad och kommun" kolumner={["Månad", ...s.tillsyner.kommuner]} rader={manader.map((m) => [m.manad, ...s.tillsyner.kommuner.map((k) => Number(m[k] ?? 0))])} />
            </Paper>

            <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
              <Paper sx={{ p: 3, flex: 1 }} component="section" aria-labelledby="st-tillstand">
                <Typography id="st-tillstand" variant="h6" component="h2" gutterBottom>Tillstånd</Typography>
                <Tabell rubrik="Brandfarlig och explosiv vara under perioden" kolumner={["Typ", "Inkomna", "Beviljade", "Avslag", "Pågående nu"]} rader={s.tillstand.map((t) => [t.namn, t.inkomna, t.beviljade, t.avslag, t.pagaende])} />
              </Paper>
              <Paper sx={{ p: 3, flex: 1 }} component="section" aria-labelledby="st-beslut">
                <Typography id="st-beslut" variant="h6" component="h2" gutterBottom>Beslutstyper</Typography>
                <Tabell rubrik="Beslut under perioden" kolumner={["Beslut", "Antal"]} rader={s.beslutstyper.map((b) => [b.namn, b.antal])} />
              </Paper>
            </Stack>

            <Paper sx={{ p: 3 }} component="section" aria-labelledby="st-90">
              <Typography id="st-90" variant="h6" component="h2">Handläggningstid (tre månader)</Typography>
              <Typography variant="body2" sx={{ mb: 1 }}>Beslut under perioden: {s.frist90.inom} inom fristen och {s.frist90.utanfor} efter. Öppna ärenden med frist inom tre veckor eller passerad:</Typography>
              <Box sx={{ overflowX: "auto" }}>
                <Table size="small">
                  <caption style={{ captionSide: "top", textAlign: "left", padding: "0 0 4px" }}>{s.frist90.riskerar.length} ärenden riskerar att passera fristen</caption>
                  <TableHead><TableRow>{["Ärende", "Frist", "Dagar kvar", "Handläggare"].map((k) => <TableCell key={k} scope="col">{k}</TableCell>)}</TableRow></TableHead>
                  <TableBody>
                    {s.frist90.riskerar.map((r) => (
                      <TableRow key={r.id}>
                        <TableCell><Link component="button" onClick={() => navigate(`/admin/errands/${r.id}`)}>{r.errandNumber}</Link> {r.title}</TableCell>
                        <TableCell>{r.frist}</TableCell>
                        <TableCell><Chip size="small" color={r.dagarKvar < 0 ? "error" : r.dagarKvar <= 7 ? "warning" : "default"} label={r.dagarKvar < 0 ? `${-r.dagarKvar} dagar sen` : r.dagarKvar} /></TableCell>
                        <TableCell>{r.handlaggare ?? "Ingen"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Box>
            </Paper>

            {s.perHandlaggare && (
              <Paper sx={{ p: 3 }} component="section" aria-labelledby="st-chef">
                <Typography id="st-chef" variant="h6" component="h2">Per handläggare</Typography>
                <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Syns bara för chef.</Typography>
                <Tabell rubrik="Ärenden och beslut per handläggare under perioden" kolumner={["Handläggare", "Öppna ärenden", "Beslut", "Snitt dagar till beslut", "Registrerad tid (timmar)"]}
                  rader={s.perHandlaggare.map((h) => [h.handlaggare, h.oppna, h.beslut, h.snittDagar ?? "–", h.timmar])} />
              </Paper>
            )}

            <Paper sx={{ p: 3 }} component="section" aria-labelledby="st-fakt">
              <Typography id="st-fakt" variant="h6" component="h2" gutterBottom>Fakturerat</Typography>
              <Stack direction={{ xs: "column", md: "row" }} spacing={2}>
                <Box sx={{ flex: 1 }}><Tabell rubrik="Per kommun" kolumner={["Kommun", "Fakturerat", "Godkänt, ej fakturerat"]} rader={s.fakturerat.perKommun.map((k) => [k.namn, kr(k.fakturerat), kr(k.godkant)])} /></Box>
                <Box sx={{ flex: 1 }}><Tabell rubrik="Per bolag" kolumner={["Bolag", "Fakturerat", "Godkänt, ej fakturerat"]} rader={s.fakturerat.perBolag.map((k) => [k.namn, kr(k.fakturerat), kr(k.godkant)])} /></Box>
              </Stack>
            </Paper>
          </>
        )}
      </Stack>
    </AdminRam>
  );
}
