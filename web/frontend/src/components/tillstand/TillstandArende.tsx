import { Fakturering } from "@/components/fakturering/Fakturering";
import { Tidslinje } from "@/components/Tidslinje";
import { useState } from "react";
import { Alert, Box, Button, Chip, Link, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography } from "@mui/material";
import { laggTillHandlingar, supplementErrand } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { apiErrorMessage } from "@/utils/apiError";
import { FilVal } from "./FilVal";
import { Overklaga } from "@/components/arenden/Overklaga";
import type { ErrandDetail, Stakeholder } from "@/api/api-service";
import { adminAttachmentDownloadUrl, adminDecisionPdfUrl, citizenAttachmentDownloadUrl, citizenDecisionPdfUrl } from "@/api/api-service";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import {
  ENHET, etikett, FORVARING, FORVARING_EXPLOSIV, HANDLINGSTYP, KATEGORI, mangderPerKategori, PLACERING, PYROKATEGORI, RISKKLASS, ROLL, SAMMANHANG, SLAG, slagForTyp,
  SUBTYP, TYP_AV_HANTERING, TYP_EXPLOSIV, VERKSAMHETSTYP,
} from "@/utils/tillstand";

/**
 * Ett ärende om tillstånd för explosiv eller brandfarlig vara: sökande, hanteringsplats, varor,
 * personer, bilagor och tidslinje. Samma vy för handläggare och sökande; `extra` är plats för
 * handläggningen (Nästa steg), som läggs till i nästa del.
 */
const datum = (s?: string) => (s ? new Date(s).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "");
const namn = (s: Stakeholder) => s.organizationName || [s.firstName, s.lastName].filter(Boolean).join(" ") || "—";
const kanal = (s: Stakeholder, nyckel: string) => s.contactChannels?.find((c) => c.key === nyckel)?.value;

function Rad({ etikett: e, children }: { etikett: string; children: React.ReactNode }) {
  return (
    <Stack direction={{ xs: "column", sm: "row" }} spacing={{ sm: 2 }} sx={{ py: 0.5 }}>
      <Typography variant="body2" color="text.secondary" sx={{ minWidth: 200 }}>{e}</Typography>
      <Typography variant="body2" component="div">{children}</Typography>
    </Stack>
  );
}

/** Den sökande ser vad som ska kompletteras och laddar upp det. */
function Komplettering({ errandId, text, onAndrad }: { errandId: string; text: string; onAndrad?: () => void }) {
  const [filer, setFiler] = useState<File[]>([]);
  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  return (
    <Paper sx={{ p: 3, borderLeft: 4, borderColor: "warning.main" }} component="section" aria-labelledby="komplettering">
      <Typography id="komplettering" variant="h6" component="h2" gutterBottom>Räddningstjänsten behöver en komplettering</Typography>
      <Typography variant="body1" sx={{ mb: 2, whiteSpace: "pre-line" }}>{text}</Typography>
      {fel && <Alert severity="error" role="status" sx={{ mb: 1 }}>{fel}</Alert>}
      <FilVal filer={filer} setFiler={setFiler} etikett="Välj filer" disabled={skickar} />
      <Button sx={{ mt: 1 }} variant="contained" disabled={skickar || filer.length === 0} onClick={async () => {
        setSkickar(true); setFel(null);
        try { await supplementErrand(errandId, filer); setFiler([]); onAndrad?.(); }
        catch (e) { setFel(apiErrorMessage(e, "Kompletteringen kunde inte skickas.")); }
        finally { setSkickar(false); }
      }}>{skickar ? "Skickar…" : "Skicka komplettering"}</Button>
    </Paper>
  );
}

/** Handläggaren lägger till handlingar i ärendet, med typ av handling. */
function LaggTillHandling({ errandId, onAndrad }: { errandId: string; onAndrad?: () => void }) {
  const [typ, setTyp] = useState("TJANSTEANTECKNING");
  const [filer, setFiler] = useState<File[]>([]);
  const [skickar, setSkickar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  return (
    <Box sx={{ mt: 2 }}>
      {fel && <Alert severity="error" role="status" sx={{ mb: 1 }}>{fel}</Alert>}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
        <TextField select size="small" label="Typ av handling" value={typ} onChange={(e) => setTyp(e.target.value)} sx={{ minWidth: 240 }}>
          {Object.entries(HANDLINGSTYP).map(([v, e]) => <MenuItem key={v} value={v}>{e}</MenuItem>)}
        </TextField>
        <FilVal filer={filer} setFiler={setFiler} etikett="Välj filer" disabled={skickar} />
        <Button size="small" variant="outlined" disabled={skickar || filer.length === 0} onClick={async () => {
          setSkickar(true); setFel(null);
          try { await laggTillHandlingar(errandId, typ, filer); setFiler([]); onAndrad?.(); }
          catch (e) { setFel(apiErrorMessage(e, "Handlingen kunde inte läggas till.")); }
          finally { setSkickar(false); }
        }}>Lägg till handling</Button>
      </Stack>
    </Box>
  );
}

export function TillstandArende({ data, roll, extra: panel, onAndrad }: { data: ErrandDetail; roll: "admin" | "citizen"; extra?: React.ReactNode; onAndrad?: () => void }) {
  const { errand, stakeholders, attachments } = data;
  const { user } = useAuth();
  const handlingar = data.tillstandLage?.handlingar ?? {};
  const tillagg = data.tillstandLage?.tillagg ?? data.tillstandTillagg ?? null;
  const provningar = data.tillstandLage?.provningar ?? {};
  const extra = (namn?: string) => tillagg?.varor?.find((x) => x.productName === namn);
  const slag = slagForTyp(errand.typeSlug);
  const d = data.tillstand?.details ?? null;
  const varor = data.tillstand?.goods ?? [];
  const explosiv = slag === "explosiv-vara";
  const sokande = stakeholders.find((s) => s.role === "APPLICANT");
  const kontakt = stakeholders.find((s) => s.role === "CONTACT_PERSON");
  const personer = stakeholders.filter((s) => ["RESPONSIBLE_PERSON", "PARTICIPANT", "SIGNIFICANT_INFLUENCE"].includes(s.role ?? ""));
  const nedladdning = (id?: string) =>
    id && errand.id ? (roll === "admin" ? adminAttachmentDownloadUrl(errand.id, id) : citizenAttachmentDownloadUrl(errand.id, id)) : undefined;

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" alignItems="flex-start" spacing={2}>
          <Box>
            <Typography variant="overline" component="p">{slag ? SLAG[slag].rubrik : "Tillstånd"}</Typography>
            <Typography variant="h5" component="h1">{sokande ? namn(sokande) : errand.title}</Typography>
            <Typography variant="body2" color="text.secondary">
              {errand.errandNumber} · inkom {datum(errand.created)}
            </Typography>
            {roll === "admin" && data.anlaggning && (
              <Link href={`/admin/anlaggningar/${data.anlaggning.id}`} variant="body2">Anläggning: {data.anlaggning.namn} ({data.anlaggning.id})</Link>
            )}
          </Box>
          <ErrandStatusChip status={errand.status} />
        </Stack>
      </Paper>

      {roll === "citizen" && ((data.tillstandDokument?.length ?? 0) > 0 || data.tillstandBeslutSenast) && (
        <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }} component="section" aria-labelledby="fran-rtj">
          <Typography id="fran-rtj" variant="h6" component="h2" gutterBottom>Från räddningstjänsten</Typography>
          {data.tillstandBeslutSenast && (
            <Typography variant="body1" sx={{ mb: 1 }}>
              Er ansökan är fullständig. Räddningstjänsten fattar beslut senast {new Date(data.tillstandBeslutSenast).toLocaleDateString("sv-SE")}.
            </Typography>
          )}
          {(data.tillstandDokument ?? []).map((dok) => (
            <Rad key={dok.id} etikett={`${dok.typ}${dok.datum ? ` ${new Date(dok.datum).toLocaleDateString("sv-SE")}` : ""}`}>
              <Link href={nedladdning(dok.id)} target="_blank" rel="noopener">{dok.fileName}</Link>
            </Rad>
          ))}
        </Paper>
      )}

      {roll === "citizen" && data.tillstandKomplettering && errand.id && (
        <Komplettering errandId={errand.id} text={data.tillstandKomplettering.text} onAndrad={onAndrad} />
      )}

      {panel}

      {(data.tillstandBeslut?.length ?? 0) > 0 || data.decisions.length > 0 ? (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" component="h2" gutterBottom>Beslut och tillstånd</Typography>
          {data.decisions.map((b) => (
            <Rad key={b.id} etikett={`Beslut ${datum(b.created)}`}>{b.value === "APPROVED" ? "Tillstånd beviljas" : b.value === "REJECTED" ? "Ansökan avslås" : b.value}{b.description ? <Typography variant="body2" sx={{ whiteSpace: "pre-line", mt: 0.5 }}>{b.description}</Typography> : null}</Rad>
          ))}
          {(data.tillstandBeslut ?? []).map((p) => (
            <Rad key={p.id} etikett="Tillstånd">
              {p.status === "REVOKED" ? "Återkallat" : "Gäller"} {p.validFrom} till {p.validUntil}
            </Rad>
          ))}
          {(errand.status === "DECIDED" || errand.status === "REJECTED") && errand.id && (
            <Rad etikett="Beslutsdokument">
              <Link href={roll === "admin" ? adminDecisionPdfUrl(errand.id) : citizenDecisionPdfUrl(errand.id)} target="_blank" rel="noopener">
                Öppna beslutet (PDF)
              </Link>
            </Rad>
          )}
        </Paper>
      ) : null}

      {roll === "admin" && <Fakturering data={data} onAndrad={() => onAndrad?.()} />}
      <Overklaga data={data} roll={roll} />

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>Sökande</Typography>
        <Rad etikett="Företag">{sokande ? `${namn(sokande)} (${sokande.externalId ?? ""})` : "—"}</Rad>
        <Rad etikett="Adress">{[sokande?.address, sokande?.zipCode, sokande?.city].filter(Boolean).join(", ") || "—"}</Rad>
        <Rad etikett="E-post">{(sokande && kanal(sokande, "EMAIL")) || errand.applicantEmail || "—"}</Rad>
        {kontakt && <Rad etikett="Kontaktperson">{[namn(kontakt), kanal(kontakt, "EMAIL"), kanal(kontakt, "PHONE")].filter(Boolean).join(" · ")}</Rad>}
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>Hanteringsplats</Typography>
        <Rad etikett="Ansökan gäller">{tillagg?.subtyp ? SUBTYP[tillagg.subtyp] ?? tillagg.subtyp : "—"}</Rad>
        <Rad etikett="Fastighet">{d?.fastighetsbeteckning || "—"}</Rad>
        <Rad etikett="Adress">{[d?.handlingLocationAddress, d?.handlingLocationZipCode, d?.handlingLocationCity].filter(Boolean).join(", ") || "—"}</Rad>
        {tillagg?.koordinater && <Rad etikett="Koordinater (SWEREF 99 TM)">N {tillagg.koordinater.n}, E {tillagg.koordinater.e}</Rad>}
        {explosiv && tillagg?.forvaring && <Rad etikett="Förvaring">{FORVARING_EXPLOSIV[tillagg.forvaring] ?? tillagg.forvaring}</Rad>}
        {explosiv
          ? <Rad etikett="Typ av hantering">{etikett(TYP_AV_HANTERING, d?.typAvHantering)}</Rad>
          : <Rad etikett="Verksamhet">{etikett(VERKSAMHETSTYP, d?.verksamhetstyp)}</Rad>}
        {errand.description && <Rad etikett="Beskrivning">{errand.description}</Rad>}
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>{explosiv ? "Explosiva varor" : "Brandfarliga varor"}</Typography>
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <caption style={{ captionSide: "top", textAlign: "left", padding: 0 }}>
              <Typography variant="body2" color="text.secondary">{varor.length} varor i ansökan</Typography>
            </caption>
            <TableHead>
              <TableRow>
                <TableCell scope="col">Vara</TableCell>
                {explosiv && <TableCell scope="col">Typ</TableCell>}
                <TableCell scope="col">{explosiv ? "Riskgrupp" : "Kategori"}</TableCell>
                {explosiv && <TableCell scope="col">Samhanteringsgrupp</TableCell>}
                <TableCell scope="col" align="right">Mängd</TableCell>
                {explosiv && <TableCell scope="col" align="right">Nettovikt</TableCell>}
                {!explosiv && <TableCell scope="col" align="right">Flampunkt</TableCell>}
                <TableCell scope="col">Förvaring</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {varor.map((v, i) => (
                <TableRow key={v.id ?? i}>
                  <TableCell>{v.productName || "—"}</TableCell>
                  {explosiv && (
                    <TableCell>
                      {etikett(TYP_EXPLOSIV, extra(v.productName)?.typ)}
                      {extra(v.productName)?.pyrokategori ? `, ${PYROKATEGORI[extra(v.productName)!.pyrokategori!]?.split(" – ")[0] ?? ""}` : ""}
                    </TableCell>
                  )}
                  <TableCell>{explosiv ? etikett(RISKKLASS, v.hazardClass) : etikett(KATEGORI, v.category)}</TableCell>
                  {explosiv && <TableCell>{extra(v.productName)?.samhanteringsgrupp ?? "—"}</TableCell>}
                  <TableCell align="right">{v.quantity ?? "—"} {etikett(ENHET, v.quantityUnit)}</TableCell>
                  {explosiv && <TableCell align="right">{extra(v.productName)?.nettovikt != null ? `${extra(v.productName)!.nettovikt} kg` : "—"}</TableCell>}
                  {!explosiv && <TableCell align="right">{v.flashPoint != null ? `${v.flashPoint} °C` : "—"}</TableCell>}
                  <TableCell>{[etikett(FORVARING, v.storageType), v.storageLocation ? etikett(PLACERING, v.storageLocation) : null].filter(Boolean).join(", ")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
        {!explosiv && varor.length > 0 && (
          <Box sx={{ mt: 2 }}>
            <Typography variant="subtitle2" component="h3">Mängder per kategori</Typography>
            {mangderPerKategori(varor).map((k) => <Rad key={k.kategori} etikett={k.kategori}>{k.mangd}</Rad>)}
          </Box>
        )}
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>Personer</Typography>
        {personer.length === 0 && <Typography variant="body2">Inga personer anmälda.</Typography>}
        <Stack spacing={1}>
          {personer.map((p, i) => (
            <Stack key={p.id ?? i} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
              <Chip size="small" label={etikett(ROLL, p.role)} sx={{ minWidth: 200 }} />
              <Typography variant="body2">{namn(p)}{roll === "admin" && p.externalId ? ` (${p.externalId})` : ""}</Typography>
              {roll === "admin" && p.id && provningar[p.id] && (
                <Chip size="small" color={provningar[p.id].godkand ? "success" : "error"} variant="outlined" label={provningar[p.id].godkand ? "Godkänd" : "Inte godkänd"} />
              )}
            </Stack>
          ))}
        </Stack>
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" component="h2" gutterBottom>Bilagor</Typography>
        {attachments.length === 0 && <Typography variant="body2">Inga bilagor.</Typography>}
        <Stack spacing={0.5}>
          {attachments.filter((a) => roll === "admin" || !(data.tillstandDokument ?? []).some((d) => d.id === a.id)).map((a) => {
            const h = a.id ? handlingar[a.id] : undefined;
            return (
              <Stack key={a.id} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                <Link href={nedladdning(a.id)} target="_blank" rel="noopener">{a.fileName}</Link>
                {roll === "admin" && h?.typ && <Chip size="small" variant="outlined" label={HANDLINGSTYP[h.typ] ?? h.typ} />}
                {roll === "admin" && h && h.sammanhang !== "EGEN" && <Chip size="small" variant="outlined" label={SAMMANHANG[h.sammanhang] ?? h.sammanhang} />}
              </Stack>
            );
          })}
        </Stack>
        {roll === "admin" && user?.role === "editor" && errand.id && <LaggTillHandling errandId={errand.id} onAndrad={onAndrad} />}
      </Paper>

      <Tidslinje data={data} roll={roll} start="Ansökan inkom" />
    </Stack>
  );
}
