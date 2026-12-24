import { Tidslinje } from "@/components/Tidslinje";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Checkbox, Chip, Divider, FormControlLabel, FormGroup, Link, Paper, Radio, RadioGroup, Stack, TextField, Typography,
} from "@mui/material";
import type { ErrandDetail, Insatsrapport, TillstandHandling } from "@/api/api-service";
import {
  adminAttachmentDownloadUrl, avslutaDokumentation, hamtaInsatsrapport, remissPlatsbesok, remissYttrande, tipsBedomning,
} from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { FilVal } from "@/components/tillstand/FilVal";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Remissyttrande, tips och bedömning, och dokumentation (Nytt i tjänsten). Ärendena kopplas till
 * anläggningen och syns bara för handläggare.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
type H = Record<string, unknown> & { typ: string; tid: string; text?: string; bilagor?: TillstandHandling[]; avNamn?: string; datum?: string; subtyp?: string };
const senaste = (h: H[], typ: string) => [...h].reverse().find((x) => x.typ === typ) ?? null;

export const REMISSTYPER: Record<string, string> = {
  SERVERINGSTILLSTAND: "Serveringstillstånd", BYGGLOV: "Bygglov", OFFENTLIG_TILLSTALLNING: "Offentlig tillställning", LANSSTYRELSEN: "Remiss från Länsstyrelsen", OVRIGT: "Övrig remiss",
};
const YTTRANDEN: Record<string, string> = { INGEN_ERINRAN: "Ingen erinran", TILLSTYRKER: "Tillstyrker", TILLSTYRKER_MED_VILLKOR: "Tillstyrker med villkor", AVSTYRKER: "Avstyrker" };
export const HANDELSER: Record<string, string> = {
  TIPS: "Tips om brister i brandskyddet", RADDNINGSINSATS: "Bedömning efter räddningsinsats", SAMTAL: "Samtal", IAKTTAGELSE: "Iakttagelse", SAMRAD: "Samråd", OVRIGT: "Övrigt",
};
const MOTIVERING: Record<string, string> = {
  INGEN_ERINRAN: "Räddningstjänsten har inget att erinra ur brandskyddssynpunkt.",
  TILLSTYRKER: "Räddningstjänsten tillstyrker ansökan. Brandskyddet är skäligt för den verksamhet som ansökan avser.",
  TILLSTYRKER_MED_VILLKOR: "Räddningstjänsten tillstyrker ansökan under förutsättning att villkoren nedan uppfylls.",
  AVSTYRKER: "Räddningstjänsten avstyrker ansökan. Brandskyddet är inte skäligt för den verksamhet som ansökan avser. [Ange vilka brister som finns.]",
};

function Lankar({ id, lista }: { id: string; lista?: TillstandHandling[] }) {
  if (!lista?.length) return null;
  return <Typography variant="body2" component="div">{lista.map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link href={adminAttachmentDownloadUrl(id, b.id)} target="_blank" rel="noopener">{b.namn}</Link></span>)}</Typography>;
}

function Huvud({ data, overline }: { data: ErrandDetail; overline: string }) {
  const { errand } = data;
  return (
    <Paper sx={{ p: 3 }}>
      <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="flex-start">
        <Box>
          <Typography variant="overline" component="p">{overline}</Typography>
          <Typography variant="h5" component="h1">{errand.title}</Typography>
          <Typography variant="body2" color="text.secondary">{errand.errandNumber} · registrerat {sv(errand.created)}</Typography>
          {data.anlaggning && <Link href={`/admin/anlaggningar/${data.anlaggning.id}`} variant="body2">Anläggning: {data.anlaggning.namn} ({data.anlaggning.id})</Link>}
        </Box>
        <Stack direction="row" spacing={1}><Chip size="small" label="Nytt i tjänsten" /><ErrandStatusChip status={errand.status} /></Stack>
      </Stack>
    </Paper>
  );
}


function useSteg(onAndrad: () => void) {
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const gor = async (fn: () => Promise<unknown>, efter?: () => void) => {
    setArbetar(true); setFel(null);
    try { await fn(); efter?.(); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Steget kunde inte genomföras.")); } finally { setArbetar(false); }
  };
  return { arbetar, fel, gor };
}

/** Remissyttrande (punkt 14, 44): underlag, eventuellt platsbesök och yttrande med fyra utfall. */
export function RemissArende({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const id = data.errand.id!;
  const h = (data.handelser ?? []) as H[];
  const start = senaste(h, "REMISS_START") as (H & { remittent?: string; remittentArende?: string; svarSenast?: string; aot?: boolean }) | null;
  const besok = h.filter((x) => x.typ === "PLATSBESOK_GENOMFORT");
  const svar = senaste(h, "YTTRANDE_SKICKAT") as (H & { utfall?: string; villkor?: string; motivering?: string }) | null;
  const { user } = useAuth();
  const kan = user?.role === "editor";
  const { arbetar, fel, gor } = useSteg(onAndrad);
  const [besokText, setBesokText] = useState("");
  const [besokFiler, setBesokFiler] = useState<File[]>([]);
  const [utfall, setUtfall] = useState("TILLSTYRKER");
  const [motivering, setMotivering] = useState(MOTIVERING.TILLSTYRKER);
  const [villkor, setVillkor] = useState("");
  const avst = arbetar || !kan;
  const passerat = start?.svarSenast && start.svarSenast < new Date().toISOString().slice(0, 10);
  return (
    <Stack spacing={2}>
      <Huvud data={data} overline={`Remiss · ${REMISSTYPER[start?.subtyp ?? "OVRIGT"]}`} />
      <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }}>
        <Typography variant="h6" component="h2" gutterBottom>Remissen</Typography>
        <Typography variant="body2">Från {start?.remittent}{start?.remittentArende ? ` (ärende ${start.remittentArende})` : ""}.</Typography>
        {start?.svarSenast && <Typography variant="body2" color={passerat && !svar ? "error" : undefined}>Svar senast {sv(start.svarSenast)}{passerat && !svar ? " – passerat" : ""}.</Typography>}
        {data.errand.description && <Typography variant="body2" sx={{ mt: 1 }}>{data.errand.description}</Typography>}
        <Lankar id={id} lista={start?.bilagor} />
        {start?.aot && <Chip size="small" sx={{ mt: 1 }} label="Hämtad från Alkohol och tobak, simulerad i demon" />}
      </Paper>
      <Paper sx={{ p: 3 }}>
        {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}
        <Typography variant="h6" component="h2" gutterBottom>Platsbesök (vid behov)</Typography>
        {besok.map((b) => <Box key={b.tid} sx={{ mb: 1 }}><Typography variant="body2">{sv(b.datum)}: {b.text}</Typography><Lankar id={id} lista={b.bilagor} /></Box>)}
        {!svar && (
          <Stack spacing={1}>
            <TextField required size="small" fullWidth label="Vad noterades vid besöket?" value={besokText} onChange={(e) => setBesokText(e.target.value)} />
            <FilVal filer={besokFiler} setFiler={setBesokFiler} etikett="Bifoga foto" disabled={avst} />
            <Box><Button size="small" variant="outlined" disabled={avst || !besokText.trim()} onClick={() => gor(() => remissPlatsbesok(id, { text: besokText }, besokFiler), () => { setBesokText(""); setBesokFiler([]); })}>Registrera platsbesök</Button></Box>
          </Stack>
        )}
        <Divider sx={{ my: 2 }} />
        <Typography variant="h6" component="h2" gutterBottom>Yttrande</Typography>
        {svar ? (
          <Stack spacing={0.5}>
            <Typography variant="body2"><strong>{YTTRANDEN[svar.utfall ?? ""]}</strong>, skickat {sv(svar.tid)} till {svar.text} av {svar.avNamn}.</Typography>
            {svar.villkor && <Typography variant="body2">Villkor: {svar.villkor}</Typography>}
            <Typography variant="body2">Motivering: {svar.motivering}</Typography>
            <Lankar id={id} lista={svar.bilagor} />
          </Stack>
        ) : (
          <Stack spacing={1}>
            <RadioGroup value={utfall} onChange={(e) => { if (motivering === MOTIVERING[utfall]) setMotivering(MOTIVERING[e.target.value]); setUtfall(e.target.value); }} aria-label="Utfall">
              {Object.entries(YTTRANDEN).map(([v, t]) => <FormControlLabel key={v} value={v} control={<Radio size="small" />} label={t} />)}
            </RadioGroup>
            {utfall === "TILLSTYRKER_MED_VILLKOR" && <TextField required size="small" multiline minRows={2} label="Villkor" value={villkor} onChange={(e) => setVillkor(e.target.value)} />}
            <TextField required size="small" multiline minRows={3} label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)} />
            <Box>
              <Button size="small" variant="contained" disabled={avst || !motivering.trim() || (utfall === "TILLSTYRKER_MED_VILLKOR" && !villkor.trim())}
                onClick={() => gor(() => remissYttrande(id, { utfall, villkor, motivering }))}>
                {start?.aot ? "Skicka yttrandet till Alkohol och tobak" : "Skicka yttrandet"}
              </Button>
            </Box>
          </Stack>
        )}
      </Paper>
      <Tidslinje data={data} roll="admin" start="Ärendet registrerades" />
    </Stack>
  );
}

/** Tips och bedömning efter räddningsinsats (punkt 19, 48): Tillsyn inleds eller Avslutas med motivering. */
export function TipsArende({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const id = data.errand.id!;
  const navigate = useNavigate();
  const h = (data.handelser ?? []) as H[];
  const start = senaste(h, "TIPS_START") as (H & { inkomVia?: string; uppgiftslamnare?: string; insatsrapport?: string }) | null;
  const bed = senaste(h, "BEDOMNING") as (H & { utfall?: string; tillsynId?: string; tillsynNr?: string }) | null;
  const { user } = useAuth();
  const kan = user?.role === "editor";
  const { arbetar, fel, gor } = useSteg(onAndrad);
  const [rapport, setRapport] = useState<Insatsrapport | null>(null);
  const [utfall, setUtfall] = useState("TILLSYN_INLEDS");
  const [motivering, setMotivering] = useState("");
  const [lagar, setLagar] = useState<string[]>(["LSO"]);
  useEffect(() => { if (start?.insatsrapport) hamtaInsatsrapport(start.insatsrapport).then(setRapport).catch(() => setRapport(null)); }, [start?.insatsrapport]);
  const raddning = start?.subtyp === "RADDNINGSINSATS";
  return (
    <Stack spacing={2}>
      <Huvud data={data} overline={HANDELSER[start?.subtyp ?? "TIPS"]} />
      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>{raddning ? "Räddningsinsatsen" : "Tipset"}</Typography>
        <Typography variant="body2">{start?.text}</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mt: 1 }}>
          {[start?.datum ? `Datum ${sv(start.datum)}` : "", start?.inkomVia ? `Inkom via ${start.inkomVia}` : "", start?.uppgiftslamnare ? `Uppgiftslämnare: ${start.uppgiftslamnare}` : raddning ? "" : "Anonym uppgiftslämnare"].filter(Boolean).join(" · ")}
        </Typography>
        <Lankar id={id} lista={start?.bilagor} />
        {rapport && (
          <Box sx={{ mt: 2, p: 1.5, bgcolor: "action.hover", borderRadius: 1 }}>
            <Stack direction="row" spacing={1} alignItems="center" sx={{ mb: 0.5 }}>
              <Typography variant="subtitle2" component="h3">Insatsrapport {rapport.nummer}</Typography>
              <Chip size="small" label="Från Daedalos, simulerad i demon" />
            </Stack>
            <Typography variant="body2">{sv(rapport.datum)} · {rapport.handelse} · {rapport.plats}</Typography>
            <Typography variant="body2" sx={{ mt: 0.5 }}><strong>Förlopp:</strong> {rapport.forlopp}</Typography>
            <Typography variant="body2"><strong>Iakttagelser om brandskyddet:</strong> {rapport.iakttagelser}</Typography>
            <Typography variant="caption" color="text.secondary">{rapport.insatsledare}</Typography>
          </Box>
        )}
      </Paper>
      <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }}>
        <Typography variant="h6" component="h2" gutterBottom>Bedömning</Typography>
        {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}
        {bed ? (
          <Stack spacing={0.5}>
            <Typography variant="body2"><strong>{bed.utfall === "TILLSYN_INLEDS" ? "Tillsyn inleds" : "Avslutas"}</strong>, bedömt av {bed.avNamn} {sv(bed.tid)}.</Typography>
            <Typography variant="body2">Motivering: {bed.text}</Typography>
            {bed.tillsynId && <Box><Button size="small" variant="outlined" onClick={() => navigate(`/admin/errands/${bed.tillsynId}`)}>Öppna tillsynen {bed.tillsynNr}</Button></Box>}
          </Stack>
        ) : (
          <Stack spacing={1}>
            <Typography variant="body2">Ärendet avslutas först när det är bedömt.</Typography>
            <RadioGroup value={utfall} onChange={(e) => setUtfall(e.target.value)} aria-label="Bedömning">
              <FormControlLabel value="TILLSYN_INLEDS" control={<Radio size="small" />} label="Tillsyn inleds (händelsebaserad tillsyn kopplas till anläggningen)" />
              <FormControlLabel value="AVSLUTAS" control={<Radio size="small" />} label="Avslutas utan tillsyn" />
            </RadioGroup>
            {utfall === "TILLSYN_INLEDS" && (
              <FormGroup row>
                {["LSO", "LBE"].map((l) => <FormControlLabel key={l} label={l} control={<Checkbox size="small" checked={lagar.includes(l)} onChange={(e) => setLagar(e.target.checked ? [...lagar, l] : lagar.filter((x) => x !== l))} />} />)}
              </FormGroup>
            )}
            <TextField required size="small" multiline minRows={2} label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)} />
            <Box>
              <Button size="small" variant="contained" disabled={arbetar || !kan || !motivering.trim() || (utfall === "TILLSYN_INLEDS" && lagar.length === 0)}
                onClick={() => gor(async () => { const r = await tipsBedomning(id, { utfall, motivering, lagar }); if (r.tillsynId) navigate(`/admin/errands/${r.tillsynId}`); })}>
                {utfall === "TILLSYN_INLEDS" ? "Inled tillsyn" : "Avsluta ärendet"}
              </Button>
            </Box>
          </Stack>
        )}
      </Paper>
      <Tidslinje data={data} roll="admin" start="Ärendet registrerades" />
    </Stack>
  );
}

/** Dokumentation av händelser på anläggningen. Ändrar aldrig anläggningens uppgifter. */
export function DokumentationArende({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const id = data.errand.id!;
  const h = ((data.handelser ?? []) as H[]).filter((x) => x.typ === "DOK_HANDELSE");
  const { user } = useAuth();
  const { arbetar, fel, gor } = useSteg(onAndrad);
  return (
    <Stack spacing={2}>
      <Huvud data={data} overline="Dokumentation" />
      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>Händelser ({h.length})</Typography>
        <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Nya händelser dokumenteras från anläggningen med Dokumentera händelse.</Typography>
        {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}
        <Stack divider={<Divider flexItem />} spacing={1}>
          {h.map((x) => (
            <Box key={x.tid}>
              <Stack direction="row" spacing={1} alignItems="center">
                <Chip size="small" label={HANDELSER[x.subtyp ?? "OVRIGT"]} />
                <Typography variant="body2" color="text.secondary">{sv(x.datum)} · {x.avNamn}</Typography>
              </Stack>
              <Typography variant="body2" sx={{ mt: 0.5 }}>{x.text}</Typography>
              <Lankar id={id} lista={x.bilagor} />
            </Box>
          ))}
        </Stack>
        {data.errand.status !== "CLOSED" && user?.role === "editor" && (
          <Box sx={{ mt: 2 }}><Button size="small" disabled={arbetar} onClick={() => gor(() => avslutaDokumentation(id))}>Avsluta dokumentationsärendet</Button></Box>
        )}
      </Paper>
    </Stack>
  );
}

