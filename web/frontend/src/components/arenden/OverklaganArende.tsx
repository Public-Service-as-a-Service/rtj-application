import { Tidslinje } from "@/components/Tidslinje";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, FormGroup, Link, MenuItem, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import { CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import type { ErrandDetail, TillstandHandling } from "@/api/api-service";
import { adminAttachmentDownloadUrl, citizenAttachmentDownloadUrl, hamtaGranskare, overklaganSteg, registreraDom } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { Saknas } from "@/components/Saknas";
import { FilVal } from "@/components/tillstand/FilVal";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Överklagande (Nytt i tjänsten): rättidsprövning, omprövning, överlämnande till Länsstyrelsen Västernorrland och dess beslut
 * (förvaltningslagen 38, 45 och 46 §§).
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const DOMAR: Record<string, string> = {
  AVSLAS: "Överklagandet avslås", BIFALLS: "Överklagandet bifalls", BIFALLS_DELVIS: "Överklagandet bifalls delvis", ATERFORVISAS: "Ärendet återförvisas till räddningstjänsten", AVSKRIVS: "Målet avskrivs",
};
const OMPROVNING: Record<string, string> = { NEJ: "Beslutet ändras inte", DELVIS: "Beslutet ändras delvis", HELT: "Beslutet ändras helt enligt överklagandet" };
type H = Record<string, unknown> & { typ: string; tid: string; text?: string; avNamn?: string; godkand?: boolean; utfall?: string; datum?: string; referens?: string; domstol?: string; bilagor?: TillstandHandling[] };

function Steg({ klar, rubrik, children }: { klar: boolean; rubrik: string; children?: React.ReactNode }) {
  return (
    <Stack direction="row" spacing={1.5} alignItems="flex-start" sx={{ py: 1 }}>
      {klar ? <CheckCircle color="success" aria-label="Klart" /> : <RadioButtonUnchecked color="disabled" aria-label="Inte klart" />}
      <Box sx={{ flex: 1 }}>
        <Typography variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>{rubrik}</Typography>
        {children}
      </Box>
    </Stack>
  );
}

export function OverklaganArende({ data, roll, onAndrad }: { data: ErrandDetail; roll: "admin" | "citizen"; onAndrad: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const id = data.errand.id!;
  const h = (data.handelser ?? []) as H[];
  const senaste = (t: string) => [...h].reverse().find((x) => x.typ === t) ?? null;
  const start = senaste("OVERKLAGAN_START") as (H & { beslutErrandId?: string; beslutNummer?: string; beslutTitel?: string; klagande?: string; inkom?: string; delgiven?: string }) | null;
  const ratt = senaste("RATTIDSPROVNING");
  const omp = senaste("OMPROVNING");
  const over = senaste("OVERLAMNAT");
  const dom = senaste("DOM");
  const avslutat = data.errand.status === "CLOSED";
  const sista = start?.delgiven ? new Date(new Date(start.delgiven).getTime() + 21 * 86400000).toISOString().slice(0, 10) : "";
  const iTid = !!start?.inkom && !!sista && start.inkom <= sista;
  const url = (aid: string) => (roll === "admin" ? adminAttachmentDownloadUrl(id, aid) : citizenAttachmentDownloadUrl(id, aid));
  const lankar = (lista?: TillstandHandling[]) => (lista ?? []).map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link href={url(b.id)} target="_blank" rel="noopener">{b.namn}</Link></span>);
  const kan = user?.role === "editor";
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const [rattMotiv, setRattMotiv] = useState("");
  const [andras, setAndras] = useState("NEJ");
  const [ompMotiv, setOmpMotiv] = useState("");
  const [yttrande, setYttrande] = useState("");
  const [granskadAv, setGranskadAv] = useState("");
  const [granskare, setGranskare] = useState<{ username: string; namn: string }[]>([]);
  useEffect(() => {
    if (kan) hamtaGranskare().then(setGranskare).catch(() => setGranskare([]));
  }, [kan]);
  const [valda, setValda] = useState<string[]>(data.attachments.map((a) => a.id!).filter(Boolean));
  const [domUtfall, setDomUtfall] = useState("AVSLAS");
  const [domDatum, setDomDatum] = useState(new Date().toISOString().slice(0, 10));
  const [domText, setDomText] = useState("");
  const [domFiler, setDomFiler] = useState<File[]>([]);
  const gor = async (fn: () => Promise<unknown>) => {
    setArbetar(true); setFel(null);
    try { await fn(); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Steget kunde inte genomföras.")); } finally { setArbetar(false); }
  };
  const avst = arbetar || !kan;

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="flex-start">
          <Box>
            <Typography variant="overline" component="p">Överklagande</Typography>
            <Typography variant="h5" component="h1">{data.errand.title}</Typography>
            <Typography variant="body2" color="text.secondary">{data.errand.errandNumber} · från {start?.klagande} · inkom {sv(start?.inkom)}</Typography>
            {start?.beslutErrandId && (
              <Link component="button" variant="body2" onClick={() => navigate(roll === "admin" ? `/admin/errands/${start.beslutErrandId}` : `/errands/${start.beslutErrandId}`)}>
                Det överklagade beslutet: {start.beslutNummer}
              </Link>
            )}
          </Box>
          <Stack direction="row" spacing={1}><Chip size="small" label="Nytt i tjänsten" /><ErrandStatusChip status={data.errand.status} /></Stack>
        </Stack>
        <Typography variant="body2" sx={{ mt: 1, whiteSpace: "pre-line" }}>{start?.text}</Typography>
        {(start?.bilagor ?? []).length > 0 && <Typography variant="body2" component="div" sx={{ mt: 0.5 }}>{lankar(start?.bilagor)}</Typography>}
      </Paper>

      {roll === "citizen" ? (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" component="h2" gutterBottom>Så går det till</Typography>
          <Typography variant="body2">
            {dom ? `Länsstyrelsen har meddelat beslut ${sv(dom.datum)}: ${DOMAR[dom.utfall ?? ""]?.toLowerCase()}.`
              : avslutat ? (data.decisions.slice(-1)[0]?.description ?? "Överklagandet är avslutat.")
              : over ? `Överklagandet är överlämnat till ${over.domstol ?? "Länsstyrelsen Västernorrland"}${over.referens ? `, dnr ${over.referens}` : ""}. Domstolen kontaktar er.`
              : "Räddningstjänsten kontrollerar att överklagandet kom in i tid och prövar om beslutet ska ändras. Ändras det inte skickas överklagandet till Länsstyrelsen Västernorrland."}
          </Typography>
        </Paper>
      ) : (
        <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }}>
          <Typography variant="h6" component="h2">Handläggning</Typography>
          {fel && <Alert severity="error" role="status" sx={{ my: 1 }}>{fel}</Alert>}
          <Stack divider={<Divider flexItem />}>
            <Steg klar={!!ratt} rubrik="Rättidsprövning (45 § FL)">
              <Typography variant="body2">Beslutet delgavs {sv(start?.delgiven)}. Sista dag att överklaga var {sv(sista)}. Överklagandet kom in {sv(start?.inkom)}{iTid ? ", i rätt tid." : ", efter sista dagen."}</Typography>
              {ratt ? <Typography variant="body2" sx={{ mt: 0.5 }}><strong>{ratt.godkand ? "I rätt tid" : "Avvisat, för sent"}</strong>{ratt.text ? `: ${ratt.text}` : ""} ({ratt.avNamn})</Typography> : (
                <Stack spacing={1} sx={{ mt: 1 }}>
                  <TextField size="small" label="Motivering (krävs vid avvisning)" value={rattMotiv} onChange={(e) => setRattMotiv(e.target.value)} />
                  <Stack direction="row" spacing={1}>
                    <Button size="small" variant="contained" disabled={avst} onClick={() => gor(() => overklaganSteg(id, "rattidsprovning", { iRattTid: true, motivering: rattMotiv }))}>Kom in i rätt tid</Button>
                    <Button size="small" variant="outlined" color="error" disabled={avst || !rattMotiv.trim()} onClick={() => gor(() => overklaganSteg(id, "rattidsprovning", { iRattTid: false, motivering: rattMotiv }))}>Avvisa, för sent</Button>
                  </Stack>
                </Stack>
              )}
            </Steg>
            <Steg klar={!!omp} rubrik="Omprövning (38–39 §§ FL)">
              {omp ? <Typography variant="body2"><strong>{OMPROVNING[omp.utfall ?? ""]}</strong>: {omp.text}</Typography>
                : !ratt?.godkand ? <Typography variant="body2" color="text.secondary">Görs när överklagandet är rättidsprövat.</Typography> : (
                <Stack spacing={1}>
                  <RadioGroup value={andras} onChange={(e) => setAndras(e.target.value)} aria-label="Omprövning">
                    {Object.entries(OMPROVNING).map(([v, t]) => <FormControlLabel key={v} value={v} control={<Radio size="small" />} label={t} />)}
                  </RadioGroup>
                  {andras === "HELT" && <Alert severity="info">Överklagandet förfaller när beslutet ändras helt enligt överklagandet.</Alert>}
                  <TextField size="small" required multiline minRows={2} label="Motivering" value={ompMotiv} onChange={(e) => setOmpMotiv(e.target.value)} />
                  <Box><Button size="small" variant="contained" disabled={avst || !ompMotiv.trim()} onClick={() => gor(() => overklaganSteg(id, "omprovning", { andras, motivering: ompMotiv }))}>Spara omprövningen</Button></Box>
                </Stack>
              )}
            </Steg>
            <Steg klar={!!over} rubrik="Överlämnande till länsstyrelsen (46 § FL, 34 § LBE)">
              {over ? (
                <Box>
                  <Typography variant="body2">Överlämnat {sv(over.tid)} till {over.domstol}{over.referens ? `, dnr ${over.referens}` : ""}. <Chip size="small" label="Simulerat i demon" /></Typography>
                  <Typography variant="body2" component="div">{lankar(over.bilagor)}</Typography>
                </Box>
              ) : !omp || avslutat ? <Typography variant="body2" color="text.secondary">{avslutat ? "Behövs inte." : "Görs när beslutet är omprövat."}</Typography> : (
                <Stack spacing={1}>
                  <Typography variant="body2">Överklagandet ska överlämnas utan dröjsmål, med handlingarna i ärendet.</Typography>
                  <FormGroup>
                    {data.attachments.map((a) => (
                      <FormControlLabel key={a.id} label={<Typography variant="body2">{a.fileName}</Typography>}
                        control={<Checkbox size="small" checked={valda.includes(a.id!)} onChange={(e) => setValda(e.target.checked ? [...valda, a.id!] : valda.filter((x) => x !== a.id))} />} />
                    ))}
                  </FormGroup>
                  <TextField size="small" multiline minRows={2} required label="Skrivelse till länsstyrelsen: kom in i rätt tid, och räddningstjänstens ställningstagande" value={yttrande} onChange={(e) => setYttrande(e.target.value)} />
                  <TextField select size="small" required label="Skrivelsen kvalitetsgranskad av" helperText="En annan handläggare granskar skrivelsen, som själva beslutet." value={granskadAv} onChange={(e) => setGranskadAv(e.target.value)} sx={{ maxWidth: 360 }}>
                    {granskare.map((g) => <MenuItem key={g.username} value={g.username}>{g.namn}</MenuItem>)}
                  </TextField>
                  <Box><Button size="small" variant="contained" disabled={avst || !yttrande.trim() || !granskadAv.trim()}
                    onClick={() => gor(() => overklaganSteg(id, "overlamna", { yttrande, granskadAv, handlingar: data.attachments.filter((a) => valda.includes(a.id!)).map((a) => ({ id: a.id, namn: a.fileName })) }))}>Överlämna till länsstyrelsen</Button></Box>
                </Stack>
              )}
            </Steg>
            <Steg klar={!!dom || (avslutat && !over)} rubrik="Länsstyrelsens beslut">
              {dom ? (
                <Box>
                  <Typography variant="body2"><strong>{DOMAR[dom.utfall ?? ""]}</strong>, beslut {sv(dom.datum)}.{dom.text ? ` ${dom.text}` : ""}</Typography>
                  <Typography variant="body2" component="div">{lankar(dom.bilagor)}</Typography>
                </Box>
              ) : !over ? <Typography variant="body2" color="text.secondary">{avslutat ? "Behövs inte." : "Registreras när länsstyrelsens beslut har kommit."}</Typography> : (
                <Stack spacing={1}>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                    <TextField select required size="small" label="Utfall" value={domUtfall} onChange={(e) => setDomUtfall(e.target.value)} sx={{ minWidth: 300 }}>
                      {Object.entries(DOMAR).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                    </TextField>
                    <TextField required size="small" type="date" label="Datum för beslutet" InputLabelProps={{ shrink: true }} value={domDatum} onChange={(e) => setDomDatum(e.target.value)} />
                  </Stack>
                  <TextField size="small" multiline label="Kommentar (valfri)" value={domText} onChange={(e) => setDomText(e.target.value)} />
                  <FilVal filer={domFiler} setFiler={setDomFiler} etikett="Bifoga beslutet" disabled={avst} />
                  <Box>
                    <Button size="small" variant="contained" disabled={avst || !domDatum} onClick={() => gor(() => registreraDom(id, { utfall: domUtfall, datum: domDatum, text: domText }, domFiler))}>Registrera beslutet</Button>
                    <Saknas lista={[!domDatum && "datum för beslutet"]} />
                  </Box>
                </Stack>
              )}
            </Steg>
          </Stack>
        </Paper>
      )}

      {roll === "admin" && (
        <Tidslinje data={data} roll={roll} start="Överklagandet registrerades" />
      )}
    </Stack>
  );
}
