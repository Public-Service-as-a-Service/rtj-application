import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Chip, CircularProgress, Divider, Link, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { CheckCircle, RadioButtonUnchecked } from "@mui/icons-material";
import type { ErrandDetail } from "@/api/api-service";
import { adminAttachmentDownloadUrl, citizenAttachmentDownloadUrl } from "@/api/api-service";
import { useAssignErrand, useSupplementErrand } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { DecisionDialog } from "@/components/DecisionDialog";
import { RevokeDecisionDialog } from "@/components/RevokeDecisionDialog";
import { DecisionPdfCard } from "@/components/DecisionPdfCard";
import { DecisionValidityInfo } from "@/components/DecisionValidityInfo";
import { Tidslinje } from "@/components/Tidslinje";
import { Overklaga } from "@/components/arenden/Overklaga";
import { BevakningEgenSotning } from "@/components/EgenSotningTillagg";
import { FilVal } from "@/components/tillstand/FilVal";
import { outcomeMessage } from "@/utils/egensotning";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Egen sotning i samma form som övriga ärendetyper (ombyggd från sprintens vy): huvud, nästa steg,
 * ansökan, intyg, beslut och medgivande, bevakning, överklagan och tidslinje. Funktionen är densamma som
 * i sprinten; beslutsdialogen, återkallelsen och beslutskortet återanvänds.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const AVSLUTADE = ["DECIDED", "REJECTED", "REVOKED", "CLOSED"];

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

function Uppgift({ etikett, varde }: { etikett: string; varde?: React.ReactNode }) {
  return (
    <Box>
      <Typography variant="caption" color="text.secondary">{etikett}</Typography>
      <Typography variant="body2">{varde || "—"}</Typography>
    </Box>
  );
}

function Panel({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const { user } = useAuth();
  const id = data.errand.id!;
  const assign = useAssignErrand(id);
  const [beslut, setBeslut] = useState<boolean | null>(null);
  const [aterkalla, setAterkalla] = useState(false);
  const [vantar, setVantar] = useState(false);
  const [meddelande, setMeddelande] = useState<string | null>(null);
  const status = data.errand.status ?? "";
  const avgjort = status === "DECIDED" || status === "REJECTED";
  const d = data.details;
  const kan = user?.role === "editor";
  const tilldelad = !!data.errand.assignedUserId;
  const minTur = data.errand.assignedUserId === user?.username;
  const kanBesluta = tilldelad && status === "ONGOING";
  const granskning = outcomeMessage(d, status, "admin");

  // Beslutet behandlas av processen en kort stund innan ärendet får sin slutstatus.
  useEffect(() => {
    if (!vantar) return;
    if (avgjort) { setVantar(false); return; }
    const t = setInterval(onAndrad, 1500);
    const stopp = setTimeout(() => setVantar(false), 60000);
    return () => { clearInterval(t); clearTimeout(stopp); };
  }, [vantar, avgjort, onAndrad]);

  const nasta = avgjort ? null
    : !tilldelad ? "Tilldela dig ärendet"
    : kanBesluta ? "Granska intygen och fatta beslut"
    : status === "AWAITING_SUPPLEMENTATION" ? "Vänta på komplettering från den sökande" : null;

  return (
    <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }} component="section" aria-labelledby="es-steg">
      <Typography id="es-steg" variant="h6" component="h2">Nästa steg</Typography>
      {nasta && <Alert severity="info" sx={{ my: 2 }}>Föreslaget nästa steg: <strong>{nasta}</strong>.</Alert>}
      {!kan && <Alert severity="warning" sx={{ mb: 2 }}>Du har läsbehörighet och kan inte handlägga.</Alert>}
      {meddelande && <Alert severity="info" sx={{ mb: 2 }} role="status">{meddelande}</Alert>}
      <Stack divider={<Divider flexItem />}>
        <Steg klar={!!d?.lastOutcome || avgjort} rubrik="Automatisk granskning av intygen">
          {granskning ? <Alert severity={granskning.severity} sx={{ mt: 1 }}>{granskning.text}</Alert>
            : <Typography variant="body2">{avgjort ? "Klar." : "Intygen granskas automatiskt när ansökan kommer in."}</Typography>}
          {d?.documentValidationDetail && <Typography variant="body2" color="text.secondary" sx={{ mt: 0.5 }}>{d.documentValidationDetail}</Typography>}
        </Steg>
        <Steg klar={tilldelad} rubrik="Handläggare">
          {tilldelad ? <Typography variant="body2">{minTur ? "Du handlägger ärendet." : `Handläggs av ${data.errand.assignedUserId}.`}</Typography> : (
            <Box sx={{ mt: 0.5 }}>
              <Button size="small" variant="contained" disabled={!kan || assign.isPending || avgjort} onClick={async () => {
                setMeddelande(null);
                try { await assign.mutateAsync(); onAndrad(); } catch (e) { setMeddelande(apiErrorMessage(e, "Tilldelningen misslyckades.")); }
              }}>Tilldela mig</Button>
            </Box>
          )}
        </Steg>
        <Steg klar={avgjort} rubrik="Beslut">
          {avgjort ? (
            <Typography variant="body2">{status === "DECIDED" ? "Ansökan är beviljad." : "Ansökan är avslagen."}</Typography>
          ) : vantar ? (
            <Stack direction="row" spacing={1} alignItems="center"><CircularProgress size={20} /><Typography variant="body2">Beslutet behandlas…</Typography></Stack>
          ) : kanBesluta ? (
            <Stack direction="row" spacing={1} sx={{ mt: 0.5 }}>
              <Button size="small" variant="contained" color="success" disabled={!kan} onClick={() => setBeslut(true)}>Godkänn</Button>
              <Button size="small" variant="outlined" color="error" disabled={!kan} onClick={() => setBeslut(false)}>Avslå</Button>
            </Stack>
          ) : <Typography variant="body2" color="text.secondary">Tilldela dig ärendet för att kunna besluta.</Typography>}
        </Steg>
        {status === "DECIDED" && (
          <Steg klar={!d?.revokedAt} rubrik="Medgivande">
            <DecisionValidityInfo details={d} />
            {!d?.revokedAt && kan && <Box sx={{ mt: 1 }}><Button size="small" variant="outlined" color="error" onClick={() => setAterkalla(true)}>Återkalla medgivandet</Button></Box>}
          </Steg>
        )}
      </Stack>
      <DecisionDialog errandId={id} approved={beslut} onClose={() => setBeslut(null)} onConfirmed={() => { setMeddelande(beslut ? "Ansökan godkändes." : "Ansökan avslogs."); setVantar(true); }} />
      <RevokeDecisionDialog errandId={id} open={aterkalla} onClose={() => setAterkalla(false)} onRevoked={() => { setMeddelande("Medgivandet återkallades."); onAndrad(); }} />
    </Paper>
  );
}

/** Den sökande: vad som händer härnäst, och komplettering när den behövs. */
function Sokanden({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const id = data.errand.id!;
  const supplement = useSupplementErrand(id);
  const [filer, setFiler] = useState<File[]>([]);
  const [msg, setMsg] = useState<{ fel: boolean; text: string } | null>(null);
  const status = data.errand.status ?? "";
  const utfall = outcomeMessage(data.details, status);
  const kompl = status === "AWAITING_SUPPLEMENTATION";
  return (
    <Paper sx={{ p: 3, borderLeft: 4, borderColor: kompl ? "warning.main" : "primary.main" }} component="section" aria-labelledby="es-sok">
      <Typography id="es-sok" variant="h6" component="h2" gutterBottom>
        {status === "DECIDED" ? "Din ansökan är beviljad" : status === "REJECTED" ? "Din ansökan är avslagen" : kompl ? "Du behöver komplettera" : "Din ansökan handläggs"}
      </Typography>
      {utfall && <Alert severity={utfall.severity} sx={{ mb: 2 }}>{utfall.text}</Alert>}
      {(data.details?.supplementNeeds ?? []).length > 0 && kompl && (
        <Box component="ul" sx={{ mt: 0, pl: 2.5 }}>{data.details!.supplementNeeds!.map((s) => <li key={s}><Typography variant="body2">{s}</Typography></li>)}</Box>
      )}
      {kompl && (
        <Stack spacing={1}>
          {msg && <Alert severity={msg.fel ? "error" : "success"} role="status">{msg.text}</Alert>}
          <FilVal filer={filer} setFiler={setFiler} etikett="Välj nya intyg" disabled={supplement.isPending} />
          <Box>
            <Button variant="contained" disabled={filer.length === 0 || supplement.isPending} onClick={async () => {
              setMsg(null);
              try { await supplement.mutateAsync(filer); setFiler([]); setMsg({ fel: false, text: "Kompletteringen är inskickad. Ärendet granskas på nytt." }); onAndrad(); }
              catch (e) { setMsg({ fel: true, text: apiErrorMessage(e, "Kompletteringen kunde inte skickas.") }); }
            }}>{supplement.isPending ? "Skickar…" : "Skicka komplettering"}</Button>
          </Box>
        </Stack>
      )}
      {status === "DECIDED" && <DecisionValidityInfo details={data.details} />}
      {!kompl && !AVSLUTADE.includes(status) && !utfall && <Typography variant="body2">Räddningstjänsten granskar din ansökan. Du får besked här och med e-post.</Typography>}
    </Paper>
  );
}

export function EgenSotningArende({ data, roll, onAndrad }: { data: ErrandDetail; roll: "admin" | "citizen"; onAndrad: () => void }) {
  const navigate = useNavigate();
  const { errand, attachments } = data;
  const d = data.details;
  const avgjort = errand.status === "DECIDED" || errand.status === "REJECTED";
  const url = (aid: string) => (roll === "admin" ? adminAttachmentDownloadUrl(errand.id!, aid) : citizenAttachmentDownloadUrl(errand.id!, aid));
  const sokande = data.stakeholders.find((s) => s.role === "APPLICANT");
  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="flex-start">
          <Box>
            <Typography variant="overline" component="p">Egen sotning</Typography>
            <Typography variant="h5" component="h1">{errand.title}</Typography>
            <Typography variant="body2" color="text.secondary">{errand.errandNumber} · inkom {sv(errand.created)}</Typography>
            {roll === "admin" && data.anlaggning && <Link component="button" variant="body2" onClick={() => navigate(`/admin/anlaggningar/${data.anlaggning!.id}`)}>Anläggning: {data.anlaggning.namn} ({data.anlaggning.id})</Link>}
          </Box>
          <ErrandStatusChip status={errand.status} audience={roll} />
        </Stack>
      </Paper>

      {roll === "admin" ? <Panel data={data} onAndrad={onAndrad} /> : <Sokanden data={data} onAndrad={onAndrad} />}
      {roll === "admin" && <BevakningEgenSotning data={data} onAndrad={onAndrad} />}

      {avgjort && <DecisionPdfCard errandId={errand.id!} role={roll} />}
      <Overklaga data={data} roll={roll} />

      <Paper sx={{ p: 3 }} component="section" aria-labelledby="es-ansokan">
        <Typography id="es-ansokan" variant="h6" component="h2" gutterBottom>Ansökan</Typography>
        <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr" }, gap: 2 }}>
          <Uppgift etikett="Sökande" varde={[sokande?.firstName, sokande?.lastName].filter(Boolean).join(" ")} />
          <Uppgift etikett="E-post" varde={errand.applicantEmail} />
          <Uppgift etikett="Fastighetsbeteckning" varde={d?.fastighetsbeteckning} />
          <Uppgift etikett="Fastighetsadress" varde={d?.propertyAddress} />
          <Uppgift etikett="Gäller folkbokföringsadressen" varde={d?.appliesForOtherProperty ? "Nej, en annan fastighet" : "Ja"} />
          <Uppgift etikett="Äger fastigheten" varde={d?.ownsProperty === false ? `Nej: ${d?.ownershipMotivation ?? ""}` : "Ja"} />
        </Box>
        {(data.sotningsobjekt ?? []).length > 0 && (
          <Box sx={{ mt: 2, overflowX: "auto" }}>
            <Table size="small">
              <caption style={{ captionSide: "top", textAlign: "left", padding: "0 0 4px" }}>Sotningsobjekt</caption>
              <TableHead><TableRow>{["Typ", "Fabrikat", "Tillverkningsår", "Bränsle", "Mängd", "Intervall (veckor)"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {data.sotningsobjekt!.map((o, i) => (
                  <TableRow key={o.id ?? i}>
                    <TableCell>{o.typ}</TableCell><TableCell>{o.fabrikat ?? "—"}</TableCell><TableCell>{o.tillverkningsar ?? "—"}</TableCell>
                    <TableCell>{o.bransleslag ?? "—"}</TableCell><TableCell>{o.branslemangd ?? "—"}</TableCell><TableCell>{o.sotningsintervallVeckor ?? "—"}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Box>
        )}
        {errand.description && <Typography variant="body2" sx={{ mt: 2 }}>Övrigt: {errand.description}</Typography>}
      </Paper>

      <Paper sx={{ p: 3 }} component="section" aria-labelledby="es-bilagor">
        <Typography id="es-bilagor" variant="h6" component="h2" gutterBottom>Intyg och bilagor</Typography>
        {attachments.length === 0 && <Typography variant="body2">Inga bilagor.</Typography>}
        <Stack spacing={0.5}>
          {attachments.map((a) => (
            <Stack key={a.id} direction="row" spacing={1} alignItems="center">
              <Link href={url(a.id!)} target="_blank" rel="noopener" variant="body2">{a.fileName}</Link>
              {a.category && <Chip size="small" variant="outlined" label={a.category === "BRANDSKYDDSKONTROLL" ? "Brandskyddskontroll" : a.category === "UTBILDNINGSINTYG" ? "Utbildningsintyg" : a.category === "DECISION" ? "Beslut" : "Bilaga"} />}
            </Stack>
          ))}
        </Stack>
      </Paper>

      <Tidslinje data={data} roll={roll} start="Ansökan inkom" />
    </Stack>
  );
}
