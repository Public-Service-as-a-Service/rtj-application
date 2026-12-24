import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, FormControlLabel, Link, Paper, Stack, Switch, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { anmalanFranMinaSidor, hamtaTillstand, type AnmaldPerson, type TillstandRad } from "@/api/api-service";
import { apiErrorMessage } from "@/utils/apiError";
import { PersonRader, personerKlara } from "@/components/PersonRader";
import { slagForTyp, SLAG } from "@/utils/tillstand";

/**
 * Tillstånd (Nytt i tjänsten). Handläggaren ser alla utfärdade tillstånd och kan visa dem som löper ut
 * inom sex månader (punkt 26). Den sökande ser sina egna tillstånd med giltighet och villkor (Mina tillstånd).
 */
export function TillstandLista({ roll }: { roll: "admin" | "citizen" }) {
  const navigate = useNavigate();
  const [rader, setRader] = useState<TillstandRad[] | null>(null);
  const [fel, setFel] = useState(false);
  const [baraUtgaende, setBaraUtgaende] = useState(false);
  const [anmalan, setAnmalan] = useState<TillstandRad | null>(null);
  const [personer, setPersoner] = useState<AnmaldPerson[]>([]);
  const [anmText, setAnmText] = useState("");
  const [skickar, setSkickar] = useState(false);
  const [anmFel, setAnmFel] = useState<string | null>(null);
  const oppnaAnmalan = (r: TillstandRad) => { setAnmalan(r); setPersoner([{ roll: "RESPONSIBLE_PERSON", namn: "", pnr: "" }]); setAnmText(""); setAnmFel(null); };

  useEffect(() => {
    hamtaTillstand(roll).then(setRader).catch(() => setFel(true));
  }, [roll]);

  const visade = useMemo(
    () => (rader ?? []).filter((r) => !baraUtgaende || (r.status !== "REVOKED" && r.dagarKvar != null && r.dagarKvar <= 183)),
    [rader, baraUtgaende],
  );
  const lage = (r: TillstandRad) =>
    r.status === "REVOKED" ? { text: "Återkallat", color: "default" as const }
    : r.dagarKvar != null && r.dagarKvar < 0 ? { text: "Har gått ut", color: "error" as const }
    : r.dagarKvar != null && r.dagarKvar <= 183 ? { text: `Går ut om ${r.dagarKvar} dagar`, color: "warning" as const }
    : { text: "Gäller", color: "success" as const };

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
          <Box>
            <Typography variant="h4" component="h1" gutterBottom>{roll === "admin" ? "Tillstånd" : "Mina tillstånd"}</Typography>
            <Typography variant="body2">
              {roll === "admin"
                ? "Alla utfärdade tillstånd för brandfarlig och explosiv vara, sorterade efter när de går ut."
                : "Tillstånd för ditt företag, med giltighetstid och villkor. Ansök om förnyat tillstånd i god tid innan det går ut."}
            </Typography>
          </Box>
          <Box><Chip size="small" label="Nytt i tjänsten" /></Box>
        </Stack>
        {roll === "admin" && (
          <FormControlLabel sx={{ mt: 1 }} control={<Switch checked={baraUtgaende} onChange={(e) => setBaraUtgaende(e.target.checked)} />} label="Visa bara tillstånd som går ut inom sex månader" />
        )}
      </Paper>
      {fel && <Alert severity="error">Tillstånden kunde inte hämtas.</Alert>}
      <Paper sx={{ p: 0, overflowX: "auto" }}>
        <Table>
          <caption style={{ captionSide: "top", textAlign: "left", padding: "12px 16px" }}>
            {rader == null ? "Hämtar tillstånd…" : `${visade.length} tillstånd`}
          </caption>
          <TableHead>
            <TableRow>
              <TableCell scope="col">Tillstånd</TableCell>
              <TableCell scope="col">Företag</TableCell>
              <TableCell scope="col">Gäller</TableCell>
              <TableCell scope="col">Läge</TableCell>
              <TableCell scope="col">Villkor</TableCell>
              {roll === "citizen" && <TableCell scope="col">Anmälan</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {visade.map((r) => {
              const l = lage(r);
              const slag = slagForTyp(r.typeSlug);
              return (
                <TableRow key={r.id}>
                  <TableCell>
                    <Link component="button" onClick={() => navigate(roll === "admin" ? `/admin/errands/${r.errandId}` : `/errands/${r.errandId}`)}>
                      {slag ? SLAG[slag].kort : "Tillstånd"}
                    </Link>
                    <Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{r.errandNumber}</Typography>
                  </TableCell>
                  <TableCell>{r.foretag}{roll === "admin" && r.organisationsnummer ? ` (${r.organisationsnummer})` : ""}</TableCell>
                  <TableCell>{r.validFrom} – {r.validUntil}</TableCell>
                  <TableCell><Chip size="small" color={l.color} label={l.text} /></TableCell>
                  <TableCell sx={{ whiteSpace: "pre-line", maxWidth: 420 }}>{r.conditions || "—"}</TableCell>
                  {roll === "citizen" && (
                    <TableCell>
                      {r.status !== "REVOKED" && (
                        <Button size="small" variant="outlined" onClick={() => oppnaAnmalan(r)}>
                          {r.typeSlug === "EXPLOSIV_VARA" ? "Anmäl ändrade personer" : "Anmäl ny föreståndare"}
                        </Button>
                      )}
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Paper>
      <Dialog open={!!anmalan} onClose={() => setAnmalan(null)} fullWidth maxWidth="sm">
        <DialogTitle>{anmalan?.typeSlug === "EXPLOSIV_VARA" ? "Anmäl ändrade personer" : "Anmäl ny föreståndare"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            <Typography variant="body2">
              {anmalan?.typeSlug === "EXPLOSIV_VARA"
                ? "Nya föreståndare, deltagare och personer med betydande inflytande lämplighetsprövas innan de får delta i hanteringen."
                : "Räddningstjänsten bedömer den nya föreståndarens kompetens och befogenheter."}
            </Typography>
            {anmFel && <Alert severity="error" role="status">{anmFel}</Alert>}
            <PersonRader personer={personer} setPersoner={setPersoner} flera={anmalan?.typeSlug === "EXPLOSIV_VARA"} lasRoll={anmalan?.typeSlug !== "EXPLOSIV_VARA"} />
            <TextField size="small" multiline minRows={2} label="Meddelande (valfritt)" value={anmText} onChange={(e) => setAnmText(e.target.value)} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setAnmalan(null)}>Avbryt</Button>
          <Button variant="contained" disabled={skickar || !personerKlara(personer)} onClick={async () => {
            setSkickar(true); setAnmFel(null);
            try { const id = await anmalanFranMinaSidor({ tillstandErrandId: anmalan!.errandId!, personer, text: anmText }); navigate(`/errands/${id}`); }
            catch (e) { setAnmFel(apiErrorMessage(e, "Anmälan kunde inte skickas.")); } finally { setSkickar(false); }
          }}>Skicka anmälan</Button>
        </DialogActions>
      </Dialog>
    </Stack>
  );
}
