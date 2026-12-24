import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Link, Paper, Stack, TextField, Typography } from "@mui/material";
import type { ErrandDetail } from "@/api/api-service";
import { overklagaBeslut, registreraOverklagande } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { FilVal } from "@/components/tillstand/FilVal";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Överklaga ett beslut (Nytt i tjänsten). Den sökande överklagar på Mina sidor; handläggaren registrerar
 * ett överklagande som kommit in med post eller e-post. Visar också om beslutet redan är överklagat.
 */
export function Overklaga({ data, roll }: { data: ErrandDetail; roll: "admin" | "citizen" }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [oppen, setOppen] = useState(false);
  const [text, setText] = useState("");
  const [filer, setFiler] = useState<File[]>([]);
  const senasteBeslut = data.decisions.slice(-1)[0]?.created?.slice(0, 10) ?? new Date().toISOString().slice(0, 10);
  const sokande = data.stakeholders.find((s) => s.role === "APPLICANT");
  const [falt, setFalt] = useState({ klagande: sokande?.organizationName ?? [sokande?.firstName, sokande?.lastName].filter(Boolean).join(" "), inkom: new Date().toISOString().slice(0, 10), delgiven: senasteBeslut });
  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  if (data.decisions.length === 0) return null;
  const finns = data.overklaganden ?? [];
  const senasteBeslutet = data.decisions.filter((d) => !String(d.decisionType ?? "").startsWith("OVERKLAGAN")).slice(-1)[0];
  const GAR_EMOT = ["REJECTED", "AVSLAG", "AVSLAG_MED_FORBUD", "BIFALL_MED_VILLKOR", "FORELAGGANDE", "FORBUD", "ATERKALLELSE", "ANDRING_AVSLAGEN", "AVSLAG_PERSON"];
  const garEmot = !!senasteBeslutet && (GAR_EMOT.includes(senasteBeslutet.decisionType ?? "") || senasteBeslutet.value === "REJECTED");
  if (roll === "citizen" && !garEmot && finns.length === 0) return null;
  const kan = roll === "citizen" || user?.role === "editor";
  const sista = new Date(new Date(senasteBeslut).getTime() + 21 * 86400000).toLocaleDateString("sv-SE");
  const klar = text.trim() && (roll === "citizen" || (falt.klagande.trim() && falt.inkom && falt.delgiven));

  return (
    <Paper sx={{ p: 3 }} component="section" aria-labelledby="overklagan">
      <Typography id="overklagan" variant="h6" component="h2" gutterBottom>Överklagan</Typography>
      {finns.length > 0 ? (
        <Stack spacing={0.5} sx={{ mb: 1 }}>
          {finns.map((o) => (
            <Typography key={o.id} variant="body2">Beslutet är överklagat: <Link component="button" onClick={() => navigate(roll === "admin" ? `/admin/errands/${o.id}` : `/errands/${o.id}`)}>{o.errandNumber ?? "öppna överklagandet"}</Link></Typography>
          ))}
        </Stack>
      ) : (
        <Typography variant="body2" sx={{ mb: 1 }}>
          {roll === "citizen" ? `Är ni inte nöjda med beslutet kan ni överklaga det till Länsstyrelsen Västernorrland. Överklagandet ska ha kommit in till räddningstjänsten senast ${sista}.` : "Ett överklagande som kommit in med post eller e-post registreras här."}
        </Typography>
      )}
      {kan && <Button variant="outlined" size="small" onClick={() => setOppen(true)}>{roll === "citizen" ? "Överklaga beslutet" : "Registrera överklagande"}</Button>}
      <Dialog open={oppen} onClose={() => !skickar && setOppen(false)} fullWidth maxWidth="sm">
        <DialogTitle>{roll === "citizen" ? "Överklaga beslutet" : "Registrera överklagande"}</DialogTitle>
        <DialogContent>
          <Stack spacing={2} sx={{ mt: 1 }}>
            {fel && <Alert severity="error" role="status">{fel}</Alert>}
            {roll === "admin" && (
              <>
                <TextField required label="Vem överklagar?" value={falt.klagande} onChange={(e) => setFalt({ ...falt, klagande: e.target.value })} />
                <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                  <TextField required fullWidth type="date" label="Överklagandet kom in" InputLabelProps={{ shrink: true }} value={falt.inkom} onChange={(e) => setFalt({ ...falt, inkom: e.target.value })} />
                  <TextField required fullWidth type="date" label="Beslutet delgavs" InputLabelProps={{ shrink: true }} value={falt.delgiven} onChange={(e) => setFalt({ ...falt, delgiven: e.target.value })} />
                </Stack>
              </>
            )}
            <TextField required multiline minRows={4} label={roll === "citizen" ? "Vad vill ni ändra i beslutet, och varför?" : "Överklagandet"} value={text} onChange={(e) => setText(e.target.value)} />
            <FilVal filer={filer} setFiler={setFiler} etikett="Bifoga handlingar" disabled={skickar} />
          </Stack>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOppen(false)} disabled={skickar}>Avbryt</Button>
          <Button variant="contained" disabled={skickar || !klar} onClick={async () => {
            setSkickar(true); setFel(null);
            try {
              const id = roll === "citizen" ? await overklagaBeslut(data.errand.id!, text, filer) : await registreraOverklagande(data.errand.id!, { ...falt, text }, filer);
              navigate(roll === "admin" ? `/admin/errands/${id}` : `/errands/${id}`);
            } catch (e) { setFel(apiErrorMessage(e, "Överklagandet kunde inte skickas.")); } finally { setSkickar(false); }
          }}>{roll === "citizen" ? "Skicka överklagandet" : "Registrera"}</Button>
        </DialogActions>
      </Dialog>
      <Box />
    </Paper>
  );
}
