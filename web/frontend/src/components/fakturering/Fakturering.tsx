import { useCallback, useEffect, useState } from "react";
import {
  Accordion, AccordionDetails, AccordionSummary, Alert, Box, Button, Chip, Dialog, DialogActions, DialogContent, DialogTitle, Divider, IconButton, MenuItem, Paper, Stack,
  Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import { Delete, ExpandMore } from "@mui/icons-material";
import type { ErrandDetail, FakturaFormular, FaktureringArende, Fakturapost, FKontering, FMottagare } from "@/api/api-service";
import { fakturaAtgard, hamtaFakturering, sattIngenDebitering, sparaFaktura } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { Saknas } from "@/components/Saknas";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Fakturering i ärendet (Nytt i tjänsten), byggd efter MEX-drakens flik Fakturering: fakturaunderlag med
 * mottagare, tjänster och kontering, fakturaspecifikationer, godkännande och status.
 */
export const FSTATUS: Record<string, { text: string; farg: "default" | "info" | "success" | "error" }> = {
  NEW: { text: "Ny", farg: "info" }, APPROVED: { text: "Godkänd", farg: "success" }, INVOICED: { text: "Fakturerad", farg: "default" }, REJECTED: { text: "Avslagen", farg: "error" },
};
export const kr = (n: number) => `${n.toLocaleString("sv-SE", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} kr`;
const sv = (d?: string) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const idag = () => new Date().toISOString().slice(0, 10);
const forstaNastaManad = () => { const d = new Date(); return new Date(Date.UTC(d.getFullYear(), d.getMonth() + 1, 1)).toISOString().slice(0, 10); };
const KONTO: { falt: keyof FKontering; text: string }[] = [
  { falt: "costCenter", text: "Ansvar" }, { falt: "subaccount", text: "Underkonto" }, { falt: "department", text: "Verksamhet" },
  { falt: "activity", text: "Aktivitet" }, { falt: "project", text: "Projekt" }, { falt: "article", text: "Objekt" },
];
type Rad = { tjanstId: string; antal: string; aPris: string; beskrivning: string; utokad: string; kontering: Partial<FKontering> };

function Formular({ data, f, post, onStang, onSparad }: { data: ErrandDetail; f: FaktureringArende; post: Fakturapost | null; onStang: () => void; onSparad: () => void }) {
  const { user } = useAuth();
  const [mottagare, setMottagare] = useState<FMottagare | null>(post?.recipient ?? f.mottagare[0] ?? null);
  const [rader, setRader] = useState<Rad[]>(post ? post.invoice.invoiceRows.map((r) => ({
    tjanstId: r.tjanstId, antal: String(r.quantity), aPris: String(r.costPerUnit), beskrivning: r.descriptions[0] ?? "", utokad: r.detailedDescriptions.join("\n"), kontering: r.accountInformation[0] ?? {},
  })) : []);
  const [spec, setSpec] = useState({
    varReferens: post?.invoice.ourReference ?? (user?.name ?? "").replace(/\s*\((admin|editor|viewer)\)\s*$/, ""),
    kundensReferens: post?.invoice.customerReference ?? "",
    aviseringsdatum: post?.transferDate ?? forstaNastaManad(),
    avitext: post?.invoice.description ?? `${data.errand.title ?? ""} (${data.errand.errandNumber ?? ""})`,
  });
  const [ny, setNy] = useState("");
  const [fel, setFel] = useState<string | null>(null);
  const [arbetar, setArbetar] = useState(false);
  const tjanst = (id: string) => f.tjanster.find((t) => t.id === id);
  const summa = rader.reduce((s, r) => s + (Number(r.antal) || 0) * (Number(r.aPris) || 0), 0);
  const adressOk = !!mottagare?.addressDetails.street?.trim() && !!mottagare.addressDetails.postalCode?.trim() && !!mottagare.addressDetails.city?.trim();
  const saknas = [
    !mottagare && "fakturamottagare", mottagare && !adressOk && "mottagarens adress", rader.length === 0 && "minst en tjänst",
    rader.some((r) => !(Number(r.antal) > 0)) && "antal för varje tjänst", !spec.varReferens.trim() && "vår referens", !spec.aviseringsdatum && "aviseringsdatum", !spec.avitext.trim() && "avitext",
  ];
  const sattAdress = (k: "street" | "postalCode" | "city", v: string) => mottagare && setMottagare({ ...mottagare, addressDetails: { ...mottagare.addressDetails, [k]: v } });

  return (
    <Dialog open onClose={() => !arbetar && onStang()} fullWidth maxWidth="md">
      <DialogTitle>{post ? "Redigera fakturaunderlag" : "Nytt fakturaunderlag"}</DialogTitle>
      <DialogContent dividers>
        <Stack spacing={3}>
          {fel && <Alert severity="error" role="status">{fel}</Alert>}
          <Box component="section" aria-labelledby="f-mottagare">
            <Typography id="f-mottagare" variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>Fakturamottagare</Typography>
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>Föreslås i ordningen fakturamottagare, nyttjanderättshavare, tillståndshavare och ärendeägare.{f.via.map((v) => ` ${v.part} faktureras via ${v.namn}.`)}</Typography>
            {f.mottagare.length === 0 ? <Alert severity="warning">Ärendet saknar parter att fakturera.</Alert> : (
              <TextField select required fullWidth size="small" label="Välj fakturamottagare" value={mottagare ? f.mottagare.findIndex((m) => m.namn === mottagare.namn) : ""}
                onChange={(e) => setMottagare(f.mottagare[Number(e.target.value)])}>
                {f.mottagare.map((m, i) => <MenuItem key={i} value={i}>{m.namn} ({m.legalId ?? m.partyId ?? "–"}) · {m.roll.toLowerCase().replace(/_/g, " ")}</MenuItem>)}
              </TextField>
            )}
            {mottagare && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
                <TextField required size="small" fullWidth label="Gatuadress" value={mottagare.addressDetails.street} onChange={(e) => sattAdress("street", e.target.value)} />
                <TextField required size="small" label="Postnummer" value={mottagare.addressDetails.postalCode} onChange={(e) => sattAdress("postalCode", e.target.value)} />
                <TextField required size="small" label="Ort" value={mottagare.addressDetails.city} onChange={(e) => sattAdress("city", e.target.value)} />
              </Stack>
            )}
          </Box>

          <Box component="section" aria-labelledby="f-tjanster">
            <Typography id="f-tjanster" variant="subtitle1" component="h3" sx={{ fontWeight: 600 }}>Tjänster</Typography>
            {rader.length === 0 && <Typography variant="body2" color="text.secondary">Inga tjänster tillagda.</Typography>}
            <Stack spacing={1.5} sx={{ mt: 1 }}>
              {rader.map((r, i) => {
                const t = tjanst(r.tjanstId);
                const andra = (x: Partial<Rad>) => setRader(rader.map((y, j) => (j === i ? { ...y, ...x } : y)));
                return (
                  <Paper key={i} variant="outlined" sx={{ p: 1.5 }}>
                    <Stack direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "center" }}>
                      <Typography variant="body2" sx={{ fontWeight: 600, flex: 1 }}>{t?.namn}</Typography>
                      <TextField required size="small" type="number" label={t?.enhet === "timme" ? "Timmar" : "Antal"} value={r.antal} onChange={(e) => andra({ antal: e.target.value })} sx={{ width: 110 }} inputProps={{ min: 0, step: t?.enhet === "timme" ? 0.5 : 1 }} />
                      <TextField size="small" type="number" label="Pris" value={r.aPris} disabled={t?.fastPris} onChange={(e) => andra({ aPris: e.target.value })} sx={{ width: 130 }} helperText={t?.fastPris ? "Fast pris" : t?.enhet === "timme" ? "Timtaxa" : " "} />
                      <Typography variant="body2" sx={{ minWidth: 120, textAlign: "right" }}>{kr((Number(r.antal) || 0) * (Number(r.aPris) || 0))}</Typography>
                      <IconButton aria-label={`Ta bort ${t?.namn}`} onClick={() => setRader(rader.filter((_, j) => j !== i))}><Delete /></IconButton>
                    </Stack>
                    <Stack direction={{ xs: "column", md: "row" }} spacing={1} sx={{ mt: 1 }}>
                      <TextField size="small" fullWidth label="Beskrivning" value={r.beskrivning} onChange={(e) => andra({ beskrivning: e.target.value })} />
                      <TextField size="small" fullWidth multiline label="Utökad beskrivning" value={r.utokad} onChange={(e) => andra({ utokad: e.target.value })} />
                    </Stack>
                    <Accordion disableGutters elevation={0} sx={{ mt: 1, "&:before": { display: "none" } }}>
                      <AccordionSummary expandIcon={<ExpandMore />}><Typography variant="body2">Kontering</Typography></AccordionSummary>
                      <AccordionDetails>
                        <Stack direction="row" spacing={1} useFlexGap flexWrap="wrap">
                          {KONTO.map((k) => (
                            <TextField key={k.falt} size="small" label={k.text} value={String(r.kontering[k.falt] ?? t?.kontering[k.falt] ?? "")} sx={{ width: 140 }}
                              onChange={(e) => andra({ kontering: { ...r.kontering, [k.falt]: e.target.value } })} />
                          ))}
                        </Stack>
                      </AccordionDetails>
                    </Accordion>
                  </Paper>
                );
              })}
            </Stack>
            <Stack direction="row" spacing={1} sx={{ mt: 1 }}>
              <TextField select size="small" label="Välj tjänst" value={ny} onChange={(e) => setNy(e.target.value)} sx={{ minWidth: 320 }}>
                {f.tjanster.map((t) => <MenuItem key={t.id} value={t.id}>{t.namn} · {kr(t.aPris)}{t.enhet === "timme" ? "/tim" : ""}</MenuItem>)}
              </TextField>
              <Button variant="outlined" size="small" disabled={!ny} onClick={() => {
                const t = tjanst(ny)!;
                setRader([...rader, { tjanstId: t.id, antal: t.enhet === "timme" ? "" : "1", aPris: String(t.aPris), beskrivning: t.namn, utokad: "", kontering: { ...t.kontering } }]);
                setNy("");
              }}>Lägg till tjänst</Button>
            </Stack>
          </Box>

          <Box component="section" aria-labelledby="f-spec">
            <Typography id="f-spec" variant="subtitle1" component="h3" sx={{ fontWeight: 600, mb: 1 }}>Fakturaspecifikationer</Typography>
            <Stack spacing={1.5}>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
                <TextField required size="small" fullWidth label="Vår referens" value={spec.varReferens} onChange={(e) => setSpec({ ...spec, varReferens: e.target.value })} />
                <TextField size="small" fullWidth label="Kundens referens" placeholder="Ange kundens referens" value={spec.kundensReferens} onChange={(e) => setSpec({ ...spec, kundensReferens: e.target.value })} />
              </Stack>
              <TextField required size="small" type="date" label="Aviseringsdatum" InputLabelProps={{ shrink: true }} value={spec.aviseringsdatum} onChange={(e) => setSpec({ ...spec, aviseringsdatum: e.target.value })}
                helperText="Välj den första dagen i månaden. Underlaget kan ändras till dagen före." sx={{ maxWidth: 260 }} />
              <TextField required size="small" multiline minRows={2} label="Avitext" helperText="Ange vad fakturan avser och vilken period den gäller." value={spec.avitext} onChange={(e) => setSpec({ ...spec, avitext: e.target.value })} />
            </Stack>
          </Box>
          <Divider />
          <Typography variant="h6" component="p" sx={{ textAlign: "right" }}>Summa {kr(summa)}</Typography>
        </Stack>
      </DialogContent>
      <DialogActions>
        <Box sx={{ flex: 1, pl: 2 }}><Saknas lista={saknas} /></Box>
        <Button onClick={onStang} disabled={arbetar}>Avbryt</Button>
        <Button variant="contained" disabled={arbetar || saknas.some(Boolean)} onClick={async () => {
          setArbetar(true); setFel(null);
          const form: FakturaFormular = {
            mottagare: mottagare!, varReferens: spec.varReferens, kundensReferens: spec.kundensReferens, aviseringsdatum: spec.aviseringsdatum, avitext: spec.avitext,
            rader: rader.map((r) => ({ tjanstId: r.tjanstId, antal: Number(r.antal), aPris: Number(r.aPris), beskrivning: r.beskrivning, utokad: r.utokad.split("\n"), kontering: r.kontering })),
          };
          try { await sparaFaktura(data.errand.id!, form, post?.id); onSparad(); } catch (e) { setFel(apiErrorMessage(e, "Underlaget kunde inte sparas.")); } finally { setArbetar(false); }
        }}>Spara underlag</Button>
      </DialogActions>
    </Dialog>
  );
}

export function Fakturering({ data, onAndrad }: { data: ErrandDetail; onAndrad: () => void }) {
  const { user } = useAuth();
  const id = data.errand.id!;
  const kan = user?.role === "editor";
  const [f, setF] = useState<FaktureringArende | null>(null);
  const [form, setForm] = useState<{ post: Fakturapost | null } | null>(null);
  const [ingen, setIngen] = useState("");
  const [visaIngen, setVisaIngen] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const hamta = useCallback(() => hamtaFakturering(id).then(setF).catch((e) => setFel(apiErrorMessage(e, "Faktureringen kunde inte hämtas."))), [id]);
  useEffect(() => { hamta(); }, [hamta]);
  const efter = () => { hamta(); onAndrad(); };
  const gor = async (fn: () => Promise<void>) => { setFel(null); try { await fn(); efter(); } catch (e) { setFel(apiErrorMessage(e, "Det gick inte att genomföra.")); } };
  if (!f) return null;
  return (
    <Paper sx={{ p: 3 }} component="section" aria-labelledby="fakturering">
      <Stack direction="row" alignItems="center" spacing={1}>
        <Typography id="fakturering" variant="h6" component="h2" sx={{ flex: 1 }}>Fakturering</Typography>
        {!f.beslutat ? <Chip size="small" label="Efter beslut" /> : f.klar ? <Chip size="small" color="success" label={f.ingenDebitering ? "Debiteras inte" : "Godkänt underlag finns"} /> : <Chip size="small" color="warning" label="Underlag saknas" />}
        <Chip size="small" label="Nytt i tjänsten" />
      </Stack>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>
        {f.beslutat
          ? "Skapa och godkänn ett fakturaunderlag, eller ange varför ärendet inte debiteras."
          : "Fakturering blir möjlig när beslutet är fattat."}
      </Typography>
      {fel && <Alert severity="error" sx={{ mb: 2 }}>{fel}</Alert>}
      {f.poster.length === 0 ? <Typography variant="body2">Inga fakturaunderlag skapade.</Typography> : (
        <Box sx={{ overflowX: "auto" }}>
          <Table size="small">
            <caption style={{ captionSide: "top", textAlign: "left", padding: "0 0 4px" }}>Skapade fakturaunderlag</caption>
            <TableHead><TableRow>{["Status", "Mottagare", "Tjänster", "Summa", "Avisering", ""].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
            <TableBody>
              {f.poster.map((p) => (
                <TableRow key={p.id}>
                  <TableCell><Chip size="small" color={FSTATUS[p.status].farg} label={FSTATUS[p.status].text} />{p.approvedBy && <Typography variant="caption" sx={{ display: "block" }}>Godkänd av {p.approvedBy}</Typography>}{p.rejectionReason && <Typography variant="caption" color="error" sx={{ display: "block" }}>{p.rejectionReason}</Typography>}</TableCell>
                  <TableCell>{p.recipient.namn}</TableCell>
                  <TableCell>{p.invoice.invoiceRows.map((r) => `${r.descriptions[0]} (${r.quantity})`).join(", ")}</TableCell>
                  <TableCell>{kr(p.invoice.totalAmount)}</TableCell>
                  <TableCell>{sv(p.transferDate)}</TableCell>
                  <TableCell>
                    <Stack direction="row" spacing={1}>
                      {p.status === "NEW" && <Button size="small" variant="contained" disabled={!kan} onClick={() => gor(() => fakturaAtgard(p.id, "godkann"))}>Godkänn underlag</Button>}
                      {(p.status === "NEW" || (p.status === "APPROVED" && idag() < p.transferDate)) && <Button size="small" disabled={!kan} onClick={() => setForm({ post: p })}>Redigera</Button>}
                      {p.status === "NEW" && <Button size="small" color="error" disabled={!kan} onClick={() => gor(() => fakturaAtgard(p.id, "ta-bort"))}>Ta bort</Button>}
                    </Stack>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Box>
      )}
      <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 2 }}>
        <Button variant="contained" size="small" disabled={!kan || !f.beslutat} onClick={() => setForm({ post: null })}>Nytt fakturaunderlag</Button>
        {f.ingenDebitering ? (
          <Alert severity="info" sx={{ flex: 1 }} action={kan ? <Button size="small" color="inherit" onClick={() => gor(() => sattIngenDebitering(id, null))}>Ångra</Button> : undefined}>
            Debiteras inte: {f.ingenDebitering.motivering} ({f.ingenDebitering.av})
          </Alert>
        ) : <Button size="small" disabled={!kan || !f.beslutat} onClick={() => setVisaIngen(!visaIngen)}>Ärendet debiteras inte</Button>}
      </Stack>
      {visaIngen && !f.ingenDebitering && (
        <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
          <TextField required size="small" fullWidth label="Varför debiteras ärendet inte?" value={ingen} onChange={(e) => setIngen(e.target.value)} />
          <Button size="small" variant="outlined" disabled={!ingen.trim()} onClick={() => gor(async () => { await sattIngenDebitering(id, ingen); setIngen(""); setVisaIngen(false); })}>Spara</Button>
        </Stack>
      )}
      {form && <Formular data={data} f={f} post={form.post} onStang={() => setForm(null)} onSparad={() => { setForm(null); efter(); }} />}
    </Paper>
  );
}
