import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead,
  TableRow, TextField, Typography,
} from "@mui/material";
import { FileDownload, Search, Settings } from "@mui/icons-material";
import { andraIntervall, anlaggningExportUrl, hamtaAnlaggningar, hamtaVerksamhetstyper, type AnlaggningLista, type Verksamhetstyp } from "@/api/api-service";
import { apiErrorMessage } from "@/utils/apiError";
import { AdminRam } from "./AdminRam";

/** Anläggningsregistret: sök, filter, antal per tillsynsklass och export (punkt 3, 27, 28). */
export function AnlaggningarPage() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState({ q: "", kommun: "", lag: "", klass: "", typ: "" });
  const [sok, setSok] = useState("");
  const [data, setData] = useState<AnlaggningLista | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [visaTyper, setVisaTyper] = useState(false);

  useEffect(() => {
    hamtaAnlaggningar(filter).then(setData).catch((e) => setFel(apiErrorMessage(e, "Registret kunde inte hämtas.")));
  }, [filter]);

  const f = (k: keyof typeof filter, etikett: string, val: string[]) => (
    <TextField select size="small" label={etikett} value={filter[k]} onChange={(e) => setFilter({ ...filter, [k]: e.target.value })} sx={{ minWidth: 160 }}>
      <MenuItem value="">Alla</MenuItem>
      {val.map((v) => <MenuItem key={v} value={v}>{v}</MenuItem>)}
    </TextField>
  );

  return (
    <AdminRam titel="Anläggningar">
      <>
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Typography variant="h4" component="h1" gutterBottom>Anläggningar</Typography>
              <Typography variant="body2">Förteckningen över anläggningar enligt MSBFS 2021:8 och det samlade tillståndsregistret.</Typography>
            </Box>
            <Stack direction="row" spacing={1} alignItems="flex-start">
              <Chip size="small" label="Nytt i tjänsten" />
            </Stack>
          </Stack>
          <Stack direction={{ xs: "column", md: "row" }} spacing={1} sx={{ mt: 2 }} flexWrap="wrap" useFlexGap>
            <Stack direction="row" spacing={1} sx={{ flex: 1, minWidth: 280 }}>
              <TextField size="small" fullWidth label="Sök" placeholder="Namn, tidigare namn, adress, fastighet, part eller person- och organisationsnummer"
                value={sok} onChange={(e) => setSok(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") setFilter({ ...filter, q: sok }); }} />
              <Button variant="contained" startIcon={<Search />} onClick={() => setFilter({ ...filter, q: sok })}>Sök</Button>
            </Stack>
            {f("kommun", "Kommun", data?.kommuner ?? [])}
            {f("lag", "Lag", ["LSO", "LBE"])}
            {f("klass", "Tillsynsklass", ["A", "B", "Ej angiven"])}
            {f("typ", "Typ", (data?.typer ?? []).map((t) => t.namn))}
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2 }} alignItems={{ sm: "center" }}>
            {(data?.antalPerKlass ?? []).map((k) => (
              <Chip key={k.klass} label={`${k.klass === "Ej angiven" ? "Ej angiven" : `Klass ${k.klass}`}: ${k.antal}`} onClick={() => setFilter({ ...filter, klass: filter.klass === k.klass ? "" : k.klass })}
                color={filter.klass === k.klass ? "primary" : "default"} variant={filter.klass === k.klass ? "filled" : "outlined"} />
            ))}
            <Box sx={{ flex: 1 }} />
            <Button startIcon={<Settings />} onClick={() => setVisaTyper(true)}>Tillsynsintervall per typ</Button>
            <Button variant="outlined" startIcon={<FileDownload />} href={anlaggningExportUrl(filter)}>Exportera till Excel</Button>
          </Stack>
        </Paper>
        {fel && <Alert severity="error">{fel}</Alert>}
        <Paper sx={{ overflowX: "auto" }}>
          <Table size="small">
            <caption style={{ captionSide: "top", textAlign: "left", padding: "12px 16px" }}>{data ? `${data.anlaggningar.length} anläggningar` : "Hämtar…"}</caption>
            <TableHead>
              <TableRow>
                {["Anläggning", "Typ", "Adress", "Kommun", "Lag", "Klass", "Nyttjanderättshavare", "Senaste tillsyn", "Frist", "Nästa tillsyn"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}
              </TableRow>
            </TableHead>
            <TableBody>
              {(data?.anlaggningar ?? []).map((a) => (
                <TableRow key={a.id} hover sx={{ cursor: "pointer" }} onClick={() => navigate(`/admin/anlaggningar/${a.id}`)}>
                  <TableCell>
                    <Typography variant="body2" sx={{ fontWeight: 600 }}>{a.namn}</Typography>
                    <Typography variant="caption" color="text.secondary">{a.id}{a.tidigareNamn.length ? ` · tidigare ${a.tidigareNamn.join(", ")}` : ""}</Typography>
                  </TableCell>
                  <TableCell>{a.typ}</TableCell>
                  <TableCell>{a.adress}<Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{a.fastighet}</Typography></TableCell>
                  <TableCell>{a.kommun}</TableCell>
                  <TableCell>{a.lagar.join(", ")}</TableCell>
                  <TableCell><Chip size="small" label={a.klass} color={a.klass === "A" ? "primary" : "default"} variant="outlined" /></TableCell>
                  <TableCell>{a.nyttjanderattshavare}<Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{a.orgnr}</Typography></TableCell>
                  <TableCell>{a.senasteTillsyn ?? "Ingen tillsyn gjord"}</TableCell>
                  <TableCell>{a.frist}</TableCell>
                  <TableCell>
                    {a.passerad ? <Chip size="small" color="warning" label={a.nastaTillsyn ? `Passerad ${a.nastaTillsyn}` : "Ej tillsynad"} /> : a.nastaTillsyn ?? "—"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Paper>
      </Stack>
      <IntervallDialog oppen={visaTyper} stang={() => setVisaTyper(false)} efter={() => hamtaAnlaggningar(filter).then(setData)} />
      </>
    </AdminRam>
  );
}

/** Tillsynsintervall per verksamhetstyp. Chefen ändrar intervallet för alla anläggningar av typen på en gång (punkt 6). */
function IntervallDialog({ oppen, stang, efter }: { oppen: boolean; stang: () => void; efter: () => void }) {
  const [typer, setTyper] = useState<Verksamhetstyp[]>([]);
  const [chef, setChef] = useState(false);
  const [besked, setBesked] = useState<string | null>(null);
  useEffect(() => {
    if (oppen) hamtaVerksamhetstyper().then((d) => { setTyper(d.typer); setChef(d.chef); });
  }, [oppen]);
  async function andra(t: Verksamhetstyp, v: string) {
    const intervall = v === "INGEN" ? null : Number(v);
    try {
      const r = await andraIntervall(t.namn, intervall);
      setTyper(typer.map((x) => (x.namn === t.namn ? { ...x, intervall } : x)));
      setBesked(`${t.namn}: ${intervall == null ? "Ingen tillsyn" : `${intervall} år`}. Ändrat för ${r.antal} anläggningar som följer typens intervall.`);
      efter();
    } catch (e) {
      setBesked(apiErrorMessage(e, "Intervallet kunde inte ändras."));
    }
  }
  return (
    <Dialog open={oppen} onClose={stang} fullWidth maxWidth="sm">
      <DialogTitle>Tillsynsintervall per verksamhetstyp</DialogTitle>
      <DialogContent>
        <Typography variant="body2" sx={{ mb: 2 }}>
          Intervallet gäller alla anläggningar av typen som inte har en egen avvikande frist. {chef ? "Ändringen loggas på varje anläggning." : "Bara chef kan ändra intervallen."}
        </Typography>
        {besked && <Alert severity="info" role="status" sx={{ mb: 2 }}>{besked}</Alert>}
        <Stack spacing={1}>
          {typer.map((t) => (
            <Stack key={t.namn} direction="row" spacing={2} alignItems="center">
              <Typography variant="body2" sx={{ flex: 1 }}>{t.namn}</Typography>
              <TextField select size="small" value={t.intervall == null ? "INGEN" : String(t.intervall)} disabled={!chef} onChange={(e) => andra(t, e.target.value)} sx={{ width: 160 }}
                inputProps={{ "aria-label": `Tillsynsintervall för ${t.namn}` }}>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <MenuItem key={n} value={String(n)}>{n} år</MenuItem>)}
                <MenuItem value="INGEN">Ingen tillsyn</MenuItem>
              </TextField>
            </Stack>
          ))}
        </Stack>
      </DialogContent>
      <DialogActions><Button onClick={stang}>Stäng</Button></DialogActions>
    </Dialog>
  );
}
