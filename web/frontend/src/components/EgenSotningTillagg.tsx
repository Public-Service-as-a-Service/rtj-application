import { useState } from "react";
import { Alert, Box, Button, Chip, Paper, Stack, TextField, Typography } from "@mui/material";
import type { ErrandDetail } from "@/api/api-service";
import { beslutaAterkallelse, laggTillBilagor, simuleraBevakning } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { FilVal } from "@/components/tillstand/FilVal";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Sprintens restlista (Nytt i tjänsten). Den sökande: lägga till bilagor tills en handläggare har tagit
 * ärendet (I7). Handläggaren: bevakning med förslag om återkallelse av egen sotning (R6).
 */
export function BilagorEfterInskick({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const [filer, setFiler] = useState<File[]>([]);
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const [klart, setKlart] = useState(false);
  if (!data.arendefunktioner?.kanLaggaTillBilagor) return null;
  return (
    <Paper sx={{ p: 2, mb: 2 }} component="section" aria-labelledby="fler-bilagor">
      <Typography id="fler-bilagor" variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>Lägg till bilagor</Typography>
      <Typography variant="body2" sx={{ mb: 1 }}>
        Du kan lägga till bilagor tills en handläggare har tagit ärendet. Uppgifterna i ansökan kan inte ändras. Är något fel, skriv till räddningstjänsten under Meddelanden.
      </Typography>
      {fel && <Alert severity="error" sx={{ mb: 1 }}>{fel}</Alert>}
      {klart && <Alert severity="success" sx={{ mb: 1 }} role="status">Bilagorna är tillagda.</Alert>}
      <FilVal filer={filer} setFiler={setFiler} etikett="Välj filer" disabled={arbetar} />
      <Box sx={{ mt: 1 }}>
        <Button size="small" variant="contained" disabled={arbetar || filer.length === 0} onClick={async () => {
          setArbetar(true); setFel(null); setKlart(false);
          try { await laggTillBilagor(data.errand.id!, filer); setFiler([]); setKlart(true); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Bilagorna kunde inte läggas till.")); } finally { setArbetar(false); }
        }}>Lägg till</Button>
      </Box>
    </Paper>
  );
}

export function BevakningEgenSotning({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const { user } = useAuth();
  const [motivering, setMotivering] = useState("");
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const d = (data as unknown as { details?: { validUntil?: string; revokedAt?: string } }).details;
  const forslag = data.arendefunktioner?.aterkallelseForslag;
  if (data.errand.typeSlug !== "EGENSOTNING" || !d?.validUntil || d.revokedAt) return null;
  const kan = user?.role === "editor";
  const gor = async (fn: () => Promise<void>) => {
    setArbetar(true); setFel(null);
    try { await fn(); setMotivering(""); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Det gick inte att genomföra.")); } finally { setArbetar(false); }
  };
  return (
    <Paper sx={{ p: 2, mb: 2, borderLeft: 4, borderColor: forslag ? "warning.main" : "divider" }} component="section" aria-labelledby="bevakning">
      <Stack direction="row" spacing={1} alignItems="center">
        <Typography id="bevakning" variant="subtitle1" component="h2" sx={{ fontWeight: 600, flex: 1 }}>Bevakning av medgivandet</Typography>
        <Chip size="small" label="Nytt i tjänsten" />
      </Stack>
      {fel && <Alert severity="error" sx={{ my: 1 }}>{fel}</Alert>}
      {forslag ? (
        <Stack spacing={1} sx={{ mt: 1 }}>
          <Alert severity="warning">Förslag om återkallelse: {forslag.orsak}.</Alert>
          <TextField size="small" required multiline label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)} />
          <Stack direction="row" spacing={1}>
            <Button size="small" variant="contained" color="error" disabled={arbetar || !kan || !motivering.trim()} onClick={() => gor(() => beslutaAterkallelse(data.errand.id!, true, motivering))}>Bekräfta återkallelse</Button>
            <Button size="small" variant="outlined" disabled={arbetar || !kan || !motivering.trim()} onClick={() => gor(() => beslutaAterkallelse(data.errand.id!, false, motivering))}>Avfärda förslaget</Button>
          </Stack>
        </Stack>
      ) : (
        <Box sx={{ mt: 1 }}>
          <Typography variant="body2">Medgivandet bevakas. Flyttar den sökande eller underkänns brandskyddskontrollen kommer ett förslag om återkallelse hit.</Typography>
          <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 1 }}>Simulera i demon:</Typography>
          <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
            <Button size="small" variant="outlined" disabled={arbetar || !kan} onClick={() => gor(() => simuleraBevakning(data.errand.id!, "FLYTT"))}>Den sökande har flyttat</Button>
            <Button size="small" variant="outlined" disabled={arbetar || !kan} onClick={() => gor(() => simuleraBevakning(data.errand.id!, "BSK_UNDERKAND"))}>Brandskyddskontrollen underkändes</Button>
          </Stack>
        </Box>
      )}
    </Paper>
  );
}
