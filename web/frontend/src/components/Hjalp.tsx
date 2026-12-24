import { useEffect, useState } from "react";
import { Alert, Box, Button, Chip, Divider, Drawer, IconButton, MenuItem, Stack, TextField, Tooltip, Typography } from "@mui/material";
import { Close, HelpOutline } from "@mui/icons-material";
import { fragaAssistenten, hamtaProcesser, type Processbeskrivning } from "@/api/api-service";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Hjälp i arbetet (Nytt i tjänsten, punkt 34): processbeskrivning per ärendetyp och en assistent som svarar
 * utifrån riktlinjerna. Assistenten är simulerad i demon och visar alltid sina källor.
 */
export function Hjalp() {
  const [oppen, setOppen] = useState(false);
  const [processer, setProcesser] = useState<Record<string, Processbeskrivning>>({});
  const [typ, setTyp] = useState("TILLSYN");
  const [fraga, setFraga] = useState("");
  const [svar, setSvar] = useState<{ svar: string; kallor: string[] } | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  const [arbetar, setArbetar] = useState(false);
  useEffect(() => { if (oppen && Object.keys(processer).length === 0) hamtaProcesser().then(setProcesser).catch(() => undefined); }, [oppen, processer]);
  const p = processer[typ];
  return (
    <>
      <Tooltip title="Hjälp"><IconButton color="inherit" aria-label="Hjälp" onClick={() => setOppen(true)}><HelpOutline /></IconButton></Tooltip>
      <Drawer anchor="right" open={oppen} onClose={() => setOppen(false)} PaperProps={{ sx: { width: { xs: "100%", sm: 440 } } }}>
        <Box sx={{ p: 3 }} role="dialog" aria-labelledby="hjalp-rubrik">
          <Stack direction="row" alignItems="center" spacing={1}>
            <Typography id="hjalp-rubrik" variant="h5" component="h2" sx={{ flex: 1 }}>Hjälp</Typography>
            <Chip size="small" label="Nytt i tjänsten" />
            <IconButton aria-label="Stäng hjälpen" onClick={() => setOppen(false)}><Close /></IconButton>
          </Stack>
          <TextField select fullWidth size="small" label="Ärendetyp" value={typ} onChange={(e) => setTyp(e.target.value)} sx={{ mt: 2 }}>
            {Object.entries(processer).map(([v, x]) => <MenuItem key={v} value={v}>{x.rubrik}</MenuItem>)}
          </TextField>
          {p && (
            <Box sx={{ mt: 2 }}>
              <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>Så går det till</Typography>
              <Box component="ol" sx={{ pl: 2.5, my: 1 }}>{p.steg.map((s) => <li key={s}><Typography variant="body2">{s}</Typography></li>)}</Box>
              <Typography variant="caption" color="text.secondary">Riktlinjer: {p.riktlinjer.join(", ")}</Typography>
            </Box>
          )}
          <Divider sx={{ my: 3 }} />
          <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>Fråga assistenten</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Svarar utifrån riktlinjerna och visar källan. Simulerad i demon.</Typography>
          <TextField fullWidth multiline minRows={2} label="Din fråga" placeholder="Till exempel: hur lång kommuniceringsfrist gäller vid LBE?" value={fraga} onChange={(e) => setFraga(e.target.value)} />
          <Button variant="contained" sx={{ mt: 1 }} disabled={arbetar || !fraga.trim()} onClick={async () => {
            setArbetar(true); setFel(null); setSvar(null);
            try { setSvar(await fragaAssistenten(fraga, typ)); } catch (e) { setFel(apiErrorMessage(e, "Assistenten svarar inte just nu.")); } finally { setArbetar(false); }
          }}>{arbetar ? "Tänker…" : "Fråga"}</Button>
          {fel && <Alert severity="error" sx={{ mt: 2 }}>{fel}</Alert>}
          {svar && (
            <Alert severity="info" sx={{ mt: 2 }} role="status">
              <Typography variant="body2">{svar.svar}</Typography>
              {svar.kallor.length > 0 && <Typography variant="caption" sx={{ display: "block", mt: 1 }}>Källa: {svar.kallor.join("; ")}</Typography>}
            </Alert>
          )}
        </Box>
      </Drawer>
    </>
  );
}
