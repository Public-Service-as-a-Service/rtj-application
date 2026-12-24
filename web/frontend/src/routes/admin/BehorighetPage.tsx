import { useEffect, useState } from "react";
import { Alert, Box, Checkbox, Chip, FormControlLabel, FormGroup, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { hamtaBehorigheter, sattBehorighet, type Behorigheter } from "@/api/api-service";
import { AdminRam } from "./anlaggning/AdminRam";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Organisation och behörighet (Nytt i tjänsten): räddningstjänsten med sina kommuner, och vilka sakområden
 * varje handläggare har behörighet till (punkt 13). Bara chef.
 */
export function BehorighetPage() {
  const [d, setD] = useState<Behorigheter | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [sparat, setSparat] = useState<string | null>(null);
  const hamta = () => hamtaBehorigheter().then(setD).catch((e) => setFel(apiErrorMessage(e, "Behörigheterna kunde inte hämtas.")));
  useEffect(() => { hamta(); }, []);
  return (
    <AdminRam titel="Organisation och behörighet">
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction="row" justifyContent="space-between">
            <Typography variant="h4" component="h1" gutterBottom>Organisation och behörighet</Typography>
            <Box><Chip size="small" label="Nytt i tjänsten" /></Box>
          </Stack>
          {fel && <Alert severity="error">{fel}</Alert>}
          {d && (
            <>
              <Typography variant="h6" component="h2">{d.organisation.namn} ({d.organisation.kortnamn})</Typography>
              <Typography variant="body2">Kommuner: {d.organisation.kommuner.join(", ")}</Typography>
              <Typography variant="body2" color="text.secondary">Lösningen är byggd för flera räddningstjänster. Varje räddningstjänst är en egen organisation med sina kommuner och sin data, i ärendetjänsten skild genom namnrymd ({d.organisation.namnrymd}).</Typography>
            </>
          )}
        </Paper>
        {d && (
          <Paper sx={{ p: 3, overflowX: "auto" }}>
            <Typography variant="h6" component="h2" gutterBottom>Behörighet per sakområde</Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>Handläggare ser och handlägger bara ärenden inom sina sakområden. Chefen har alltid alla.</Typography>
            {sparat && <Alert severity="success" sx={{ mb: 2 }} role="status">{sparat}</Alert>}
            <Table size="small">
              <caption style={{ captionSide: "top", textAlign: "left", padding: "0 0 8px" }}>{d.handlaggare.length} handläggare</caption>
              <TableHead><TableRow><TableCell scope="col">Handläggare</TableCell><TableCell scope="col">Roll</TableCell><TableCell scope="col">Sakområden</TableCell></TableRow></TableHead>
              <TableBody>
                {d.handlaggare.map((h) => (
                  <TableRow key={h.username}>
                    <TableCell>{h.namn}</TableCell>
                    <TableCell>{h.chef ? "Chef" : h.las ? "Läsbehörighet" : "Handläggare"}</TableCell>
                    <TableCell>
                      <FormGroup row>
                        {Object.entries(d.sakomraden).map(([s, t]) => (
                          <FormControlLabel key={s} label={<Typography variant="body2">{t}</Typography>} disabled={h.chef}
                            control={<Checkbox size="small" checked={h.sakomraden.includes(s)} onChange={async (e) => {
                              const ny = e.target.checked ? [...h.sakomraden, s] : h.sakomraden.filter((x) => x !== s);
                              setFel(null); setSparat(null);
                              try { await sattBehorighet(h.username, ny); setSparat(`Behörigheten för ${h.namn} är sparad.`); hamta(); } catch (er) { setFel(apiErrorMessage(er, "Behörigheten kunde inte sparas.")); }
                            }} />} />
                        ))}
                      </FormGroup>
                      {h.andrad && <Typography variant="caption" color="text.secondary">Ändrad {new Date(h.andrad).toLocaleDateString("sv-SE")} av {h.av}</Typography>}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        )}
      </Stack>
    </AdminRam>
  );
}
