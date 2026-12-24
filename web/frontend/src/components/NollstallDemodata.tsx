import { useEffect, useState } from "react";
import { Alert, Button, Dialog, DialogActions, DialogContent, DialogContentText, DialogTitle, Paper, Stack, Typography } from "@mui/material";
import { RestartAlt } from "@mui/icons-material";
import { useQueryClient } from "@tanstack/react-query";
import { apiService } from "@/api/api-service";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Nollställ demodata (bara i prototypen), på startsidan där man väljer roll. Tar bort alla ärenden och
 * återställer anläggningsregistret, behörigheterna och faktureringen inför ett nytt test. Ärendena ligger
 * annars kvar tills någon nollställer här; den nattliga rensningen är avstängd.
 */
export function NollstallDemodata() {
  const queryClient = useQueryClient();
  const [kan, setKan] = useState(false);
  const [oppen, setOppen] = useState(false);
  const [arbetar, setArbetar] = useState(false);
  const [besked, setBesked] = useState<{ fel: boolean; text: string } | null>(null);

  useEffect(() => { apiService.get<{ kanNollstalla: boolean }>("/demo/info").then((r) => setKan(r.data.kanNollstalla)).catch(() => setKan(false)); }, []);
  if (!kan) return null;

  async function nollstall() {
    setArbetar(true);
    try {
      const r = (await apiService.post<{ borttagna: number; misslyckade: number }>("/demo/nollstall", {})).data;
      await queryClient.invalidateQueries().catch(() => undefined);
      setBesked({ fel: r.misslyckade > 0, text: `${r.borttagna} ärenden togs bort och anläggningsregistret är återställt.${r.misslyckade ? ` ${r.misslyckade} ärenden kunde inte tas bort.` : ""}` });
    } catch (e) {
      setBesked({ fel: true, text: apiErrorMessage(e, "Demodatan kunde inte nollställas.") });
    } finally {
      setArbetar(false);
      setOppen(false);
    }
  }

  return (
    <Paper sx={{ p: 3 }} component="section" aria-labelledby="demodata">
      <Typography id="demodata" variant="h6" component="h2" gutterBottom>Testdata</Typography>
      <Typography variant="body2" sx={{ mb: 2 }}>
        Ärenden som skapas i testet ligger kvar, så att testguidens block kan bygga på varandra. Inför ett nytt test tar du bort alla ärenden och återställer anläggningsregistret, behörigheterna och faktureringen här.
      </Typography>
      {besked && <Alert severity={besked.fel ? "warning" : "success"} role="status" sx={{ mb: 2 }}>{besked.text}</Alert>}
      <Stack direction="row">
        <Button variant="outlined" color="error" startIcon={<RestartAlt />} onClick={() => setOppen(true)}>Nollställ demodata</Button>
      </Stack>
      <Dialog open={oppen} onClose={() => !arbetar && setOppen(false)}>
        <DialogTitle>Nollställ demodata?</DialogTitle>
        <DialogContent>
          <DialogContentText>
            Alla ärenden tas bort för alla testare: ansökningar, tillstånd, tillsyner, remisser, ändringar, överklaganden och dokumentation, med beslut och bilagor.
            Anläggningsregistret, behörigheterna och faktureringen återställs till startdatan. Det går inte att ångra.
          </DialogContentText>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOppen(false)} disabled={arbetar}>Avbryt</Button>
          <Button color="error" variant="contained" onClick={nollstall} disabled={arbetar}>{arbetar ? "Nollställer…" : "Nollställ"}</Button>
        </DialogActions>
      </Dialog>
    </Paper>
  );
}
