import { useEffect, useState } from "react";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, MenuItem, Paper, Stack, TextField, Typography } from "@mui/material";
import { LockOutlined } from "@mui/icons-material";
import { hamtaMinBehorighet, sekretessmarkera, type MinBehorighet, type Sekretess } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Sekretessmarkering (Nytt i tjänsten, punkt 12). Ett markerat ärende visas med en banner och är dolt för
 * andra än den som markerade, den som handlägger och chefen. En anläggning kan markeras av chefen, och
 * dess ärenden ärver markeringen.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");

export function useMinBehorighet() {
  const [b, setB] = useState<MinBehorighet | null>(null);
  useEffect(() => { hamtaMinBehorighet().then(setB).catch(() => setB(null)); }, []);
  return b;
}

/** Spärrsida när handläggaren saknar behörighet eller ärendet är sekretessmarkerat. */
export function Sparr({ meddelande }: { meddelande: string }) {
  return (
    <Paper sx={{ p: 4 }}>
      <Stack direction="row" spacing={2} alignItems="flex-start">
        <LockOutlined color="error" fontSize="large" />
        <Box>
          <Typography variant="h5" component="h1" gutterBottom>Du kan inte öppna ärendet</Typography>
          <Typography variant="body1">{meddelande}</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>Försöket har loggats. Behöver du ärendet, kontakta din chef.</Typography>
        </Box>
      </Stack>
    </Paper>
  );
}

function MarkeraDialog({ oppen, onStang, nivaer, onSpara }: { oppen: boolean; onStang: () => void; nivaer: Record<string, string>; onSpara: (niva: number, skal: string) => Promise<void> }) {
  const [niva, setNiva] = useState("2");
  const [skal, setSkal] = useState("");
  const [fel, setFel] = useState<string | null>(null);
  const [arbetar, setArbetar] = useState(false);
  return (
    <Dialog open={oppen} onClose={() => !arbetar && onStang()} fullWidth maxWidth="sm">
      <DialogTitle>Sekretessmarkera</DialogTitle>
      <DialogContent>
        <Stack spacing={2} sx={{ mt: 1 }}>
          <Typography variant="body2">Ett markerat ärende syns bara för den som markerade det, den som handlägger det och chefen. Tilldelningen spärras, och varje läsning loggas.</Typography>
          {fel && <Alert severity="error" role="status">{fel}</Alert>}
          <TextField select required label="Nivå" value={niva} onChange={(e) => setNiva(e.target.value)}>
            {Object.entries(nivaer).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
          </TextField>
          <TextField required multiline minRows={2} label="Skäl" placeholder="Till exempel uppgifter om larm och bevakning" value={skal} onChange={(e) => setSkal(e.target.value)} />
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onStang} disabled={arbetar}>Avbryt</Button>
        <Button variant="contained" color="error" disabled={arbetar || !skal.trim()} onClick={async () => {
          setArbetar(true); setFel(null);
          try { await onSpara(Number(niva), skal); setSkal(""); onStang(); } catch (e) { setFel(apiErrorMessage(e, "Markeringen kunde inte sparas.")); } finally { setArbetar(false); }
        }}>Sekretessmarkera</Button>
      </DialogActions>
    </Dialog>
  );
}

/** Banner och knapp för ett ärendes sekretess. */
export function SekretessArende({ errandId, sekretess, onAndrad }: { errandId: string; sekretess?: Sekretess | null; onAndrad: () => void }) {
  const { user } = useAuth();
  const b = useMinBehorighet();
  const [oppen, setOppen] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const kan = user?.role === "editor";
  const kanHava = sekretess && sekretess.kalla === "ARENDE" && (b?.chef || sekretess.av === user?.username);
  return (
    <>
      {sekretess ? (
        <Alert severity="error" icon={<LockOutlined />} sx={{ mb: 2 }}
          action={kanHava ? <Button color="inherit" size="small" onClick={async () => { try { await sekretessmarkera("errands", errandId, null, ""); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Markeringen kunde inte hävas.")); } }}>Häv</Button> : undefined}>
          <strong>Sekretessmarkerat ärende, nivå {sekretess.niva}.</strong> {sekretess.skal}
          {sekretess.kalla === "ANLAGGNING" ? " Markeringen kommer från anläggningen." : ` Markerat av ${sekretess.avNamn ?? sekretess.av} ${sv(sekretess.tid)}.`}
          {" "}Varje läsning loggas.
        </Alert>
      ) : kan && b && (
        <Box sx={{ mb: 1, textAlign: "right" }}>
          <Button size="small" startIcon={<LockOutlined />} onClick={() => setOppen(true)}>Sekretessmarkera ärendet</Button>
        </Box>
      )}
      {fel && <Alert severity="error" sx={{ mb: 2 }}>{fel}</Alert>}
      {b && <MarkeraDialog oppen={oppen} onStang={() => setOppen(false)} nivaer={b.nivaer} onSpara={async (n, s) => { await sekretessmarkera("errands", errandId, n, s); onAndrad(); }} />}
    </>
  );
}

/** Banner och knapp för en anläggnings sekretess (chef). */
export function SekretessAnlaggning({ anlId, sekretess, onAndrad }: { anlId: string; sekretess?: { niva: number; skal: string; avNamn?: string; tid: string } | null; onAndrad: () => void }) {
  const b = useMinBehorighet();
  const [oppen, setOppen] = useState(false);
  return (
    <>
      {sekretess && (
        <Alert severity="error" icon={<LockOutlined />} sx={{ mt: 2 }}
          action={b?.chef ? <Button color="inherit" size="small" onClick={async () => { await sekretessmarkera("anlaggningar", anlId, null, ""); onAndrad(); }}>Häv</Button> : undefined}>
          <strong>Sekretessmarkerad anläggning, nivå {sekretess.niva}.</strong> {sekretess.skal} Alla ärenden på anläggningen är sekretessmarkerade.
        </Alert>
      )}
      {!sekretess && b?.chef && <Button size="small" startIcon={<LockOutlined />} sx={{ mt: 1 }} onClick={() => setOppen(true)}>Sekretessmarkera anläggningen</Button>}
      {b && <MarkeraDialog oppen={oppen} onStang={() => setOppen(false)} nivaer={b.nivaer} onSpara={async (n, s) => { await sekretessmarkera("anlaggningar", anlId, n, s); onAndrad(); }} />}
    </>
  );
}
