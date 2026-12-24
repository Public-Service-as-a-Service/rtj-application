import { Tidslinje } from "@/components/Tidslinje";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Alert, Box, Button, Checkbox, Chip, FormControlLabel, FormGroup, MenuItem, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, TextField, Typography,
} from "@mui/material";
import type { ErrandDetail, Verksamhetstyp } from "@/api/api-service";
import { andringSteg, hamtaVerksamhetstyper, startaTillsyn } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { ErrandStatusChip } from "@/components/ErrandStatusChip";
import { apiErrorMessage } from "@/utils/apiError";

/**
 * Ändringsärende och anmälningar (Nytt i tjänsten). Anläggningen ändras bara genom ändringsärendet:
 * utkast, jämförelse före och efter, kontrollista och beslut. Godkännandet skriver ändringsloggen.
 */
const sv = (d?: string | null) => (d ? new Date(d).toLocaleDateString("sv-SE") : "");
const svTid = (d?: string) => (d ? new Date(d).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "");
const SUBTYPER: Record<string, string> = {
  ANLAGGNING: "Ändring av anläggningen", FORESTANDARE: "Anmälan om ny föreståndare (brandfarlig vara)", PERSONER: "Anmälan om ändrade personer (explosiv vara)", ANMALAN_18A: "Anmälan enligt 18 a § LBE",
};
const ROLLER: Record<string, string> = { RESPONSIBLE_PERSON: "Föreståndare", PARTICIPANT: "Deltagare", SIGNIFICANT_INFLUENCE: "Person med betydande inflytande" };
const PARTROLLER: Record<string, string> = {
  NYTTJANDERATTSHAVARE: "Nyttjanderättshavare", FASTIGHETSAGARE: "Fastighetsägare", TILLSTANDSHAVARE: "Tillståndshavare", ANMALARE: "Anmälare", FORESTANDARE: "Föreståndare", FAKTURAMOTTAGARE: "Fakturamottagare",
};
const BILAGAN = ["", "Vård eller omsorg", "Inlåsta personer", "Skolväsendet", "Hotell eller pensionat", "Elevhem eller förläggning", "HVB-hem", "Samlingslokal > 150 personer", "Servering efter kl. 23", "> 1 000 platser under tak", "Byggnadsminne eller skyddad kyrka", "Statligt byggnadsminne", "Statliga eller regionala museisamlingar", "> 16 våningar", "Tunnel > 500 m eller station under mark"];
export const KONTROLL = ["Uppgifterna är kontrollerade mot underlaget", "Anmälaren har rätt att anmäla ändringen", "Ändringen påverkar inte gällande beslut, eller så hanteras det separat"];

type Anl = {
  id: string; namn: string; typ: string; adress: string; kommun: string; byggar?: number | null; lagar: string[];
  fastigheter: { beteckning: string; byggnader: string[] }[]; grund: { bilaga: number[]; lokal?: string; farlig?: string };
  avvikandeFrist?: { ar: number | null; skal: string } | null;
  parter: { id: string; roll: string; namn: string; idnr: string; typ: "PERSON" | "ORG"; fran: string; till?: string | null }[];
};
type Utkast = {
  namn: string; typ: string; adress: string; kommun: string; byggar: string; lagar: string[]; fastigheter: string;
  bilaga: number[]; lokal: string; farlig: string; frist: string; skal: string;
  avsluta: Record<string, string>; nya: { roll: string; namn: string; idnr: string; typ: "PERSON" | "ORG"; fran: string }[];
};
const idag = () => new Date().toISOString().slice(0, 10);

function franAnlaggning(a: Anl): Utkast {
  return {
    namn: a.namn, typ: a.typ, adress: a.adress, kommun: a.kommun, byggar: a.byggar ? String(a.byggar) : "", lagar: [...a.lagar],
    fastigheter: a.fastigheter.map((f) => `${f.beteckning}${f.byggnader.length ? `: ${f.byggnader.join(", ")}` : ""}`).join("\n"),
    bilaga: [...a.grund.bilaga], lokal: a.grund.lokal ?? "", farlig: a.grund.farlig ?? "",
    frist: a.avvikandeFrist ? (a.avvikandeFrist.ar == null ? "INGEN" : String(a.avvikandeFrist.ar)) : "TYP", skal: a.avvikandeFrist?.skal ?? "",
    avsluta: {}, nya: [],
  };
}

/** Utkastet som en ändring: bara det som skiljer sig från anläggningen. */
function tillAndring(u: Utkast, a: Anl) {
  const fastigheter = u.fastigheter.split("\n").map((r) => r.trim()).filter(Boolean).map((r) => {
    const [b, rest] = r.split(":");
    return { beteckning: b.trim().toUpperCase(), byggnader: rest ? rest.split(",").map((x) => x.trim()).filter(Boolean) : [] };
  });
  const frist = u.frist === "TYP" ? null : { ar: u.frist === "INGEN" ? null : Number(u.frist), skal: u.skal.trim() };
  const grund = { bilaga: [...u.bilaga].sort((x, y) => x - y), ...(u.lokal.trim() ? { lokal: u.lokal.trim() } : {}), ...(u.farlig.trim() ? { farlig: u.farlig.trim() } : {}) };
  const ut: Record<string, unknown> = {};
  if (u.namn.trim() !== a.namn) ut.namn = u.namn.trim();
  if (u.typ !== a.typ) ut.typ = u.typ;
  if (u.adress.trim() !== a.adress) ut.adress = u.adress.trim();
  if (u.kommun.trim() !== a.kommun) ut.kommun = u.kommun.trim();
  if ((u.byggar ? Number(u.byggar) : null) !== (a.byggar ?? null)) ut.byggar = u.byggar ? Number(u.byggar) : null;
  if (JSON.stringify([...u.lagar].sort()) !== JSON.stringify([...a.lagar].sort())) ut.lagar = u.lagar;
  if (JSON.stringify(fastigheter) !== JSON.stringify(a.fastigheter)) ut.fastigheter = fastigheter;
  if (JSON.stringify(grund) !== JSON.stringify({ bilaga: [...a.grund.bilaga].sort((x, y) => x - y), ...(a.grund.lokal ? { lokal: a.grund.lokal } : {}), ...(a.grund.farlig ? { farlig: a.grund.farlig } : {}) })) ut.grund = grund;
  if (JSON.stringify(frist) !== JSON.stringify(a.avvikandeFrist ?? null)) ut.avvikandeFrist = frist;
  const nya = u.nya.filter((p) => p.namn.trim());
  if (nya.length) ut.parterNya = nya;
  const avslutade = Object.entries(u.avsluta).filter(([, till]) => till).map(([id, till]) => ({ id, till }));
  if (avslutade.length) ut.parterAvslutade = avslutade;
  return ut;
}

/** Jämförelse före och efter, fält för fält. */
function jamforelse(andring: Record<string, unknown>, a: Anl): { falt: string; fore: string; efter: string }[] {
  const rader: { falt: string; fore: string; efter: string }[] = [];
  const frist = (f: Anl["avvikandeFrist"]) => (f ? `${f.ar == null ? "Ingen tillsyn" : `${f.ar} år`} (skäl: ${f.skal || "saknas"})` : "Typens intervall");
  const grund = (g: Anl["grund"]) => [g.bilaga.length ? `Bilagan p. ${g.bilaga.join(", ")}` : "", g.lokal ? `Lokalt: ${g.lokal}` : "", g.farlig ? `Farlig: ${g.farlig}` : ""].filter(Boolean).join("; ") || "Ej angiven";
  if ("namn" in andring) rader.push({ falt: "Namn", fore: a.namn, efter: String(andring.namn) });
  if ("typ" in andring) rader.push({ falt: "Typ", fore: a.typ, efter: String(andring.typ) });
  if ("adress" in andring) rader.push({ falt: "Adress", fore: a.adress, efter: String(andring.adress) });
  if ("kommun" in andring) rader.push({ falt: "Kommun", fore: a.kommun, efter: String(andring.kommun) });
  if ("byggar" in andring) rader.push({ falt: "Byggår", fore: String(a.byggar ?? ""), efter: String(andring.byggar ?? "") });
  if ("lagar" in andring) rader.push({ falt: "Lag", fore: a.lagar.join(", "), efter: (andring.lagar as string[]).join(", ") });
  if ("fastigheter" in andring) rader.push({ falt: "Fastigheter", fore: a.fastigheter.map((f) => f.beteckning).join(", "), efter: (andring.fastigheter as Anl["fastigheter"]).map((f) => f.beteckning).join(", ") });
  if ("grund" in andring) rader.push({ falt: "Grund för tillsyn", fore: grund(a.grund), efter: grund(andring.grund as Anl["grund"]) });
  if ("avvikandeFrist" in andring) rader.push({ falt: "Tillsynsfrist", fore: frist(a.avvikandeFrist), efter: frist(andring.avvikandeFrist as Anl["avvikandeFrist"]) });
  for (const p of (andring.parterNya as Utkast["nya"]) ?? []) rader.push({ falt: "Ny part", fore: "", efter: `${PARTROLLER[p.roll]}: ${p.namn} (${p.idnr}) från ${p.fran}` });
  for (const s of (andring.parterAvslutade as { id: string; till: string }[]) ?? []) {
    const p = a.parter.find((x) => x.id === s.id);
    rader.push({ falt: "Part avslutas", fore: p ? `${PARTROLLER[p.roll]}: ${p.namn}` : s.id, efter: `till ${s.till}` });
  }
  return rader;
}

export function AndringArende({ data, roll, onAndrad }: { data: ErrandDetail; roll: "admin" | "citizen"; onAndrad: () => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const id = data.errand.id!;
  const h = (data.handelser ?? []) as (Record<string, unknown> & { typ: string; tid: string })[];
  const start = [...h].reverse().find((x) => x.typ === "ANDRING_START") as (Record<string, unknown> & { subtyp: string; anmalare: string; inkomVia: string; text?: string; personer?: { roll: string; namn: string; pnr: string; befintlig?: boolean }[]; anlaggningId: string }) | undefined;
  const sparat = [...h].reverse().find((x) => x.typ === "UTKAST") as { andring?: Record<string, unknown>; tid: string } | undefined;
  const beslut = [...h].reverse().find((x) => x.typ === "ANDRING_BESLUT") as { godkand?: boolean; text?: string; avNamn?: string; tid: string } | undefined;
  const a = data.anlaggningNu as Anl | null | undefined;
  const kan = user?.role === "editor";
  const [arbetar, setArbetar] = useState(false);
  const [fel, setFel] = useState<string | null>(null);
  const [typer, setTyper] = useState<Verksamhetstyp[]>([]);
  const [u, setU] = useState<Utkast | null>(a ? franAnlaggning(a) : null);
  const [kontroll, setKontroll] = useState<string[]>([]);
  const [motivering, setMotivering] = useState(
    start?.subtyp === "ANMALAN_18A" ? "Anmälan är granskad och registreras på anläggningen."
      : start?.subtyp === "ANLAGGNING" ? "Ändringen är kontrollerad mot underlaget och godkänns enligt anmälan."
      : "Alla personer är prövade. Ett samlat beslut om godkännande ersätter det tidigare.",
  );
  const [prov, setProv] = useState<Record<number, string>>({});
  useEffect(() => { if (roll === "admin") hamtaVerksamhetstyper().then((d) => setTyper(d.typer)).catch(() => undefined); }, [roll]);
  const andring = useMemo(() => (u && a ? tillAndring(u, a) : {}), [u, a]);
  const rader = a ? jamforelse(andring, a) : [];
  const avgjord = data.errand.status === "CLOSED";
  const provningar = (i: number) => [...h].reverse().find((x) => x.typ === "PROVNING" && x.personId === String(i)) as { godkand?: boolean; text?: string } | undefined;
  const gor = async (fn: () => Promise<unknown>) => {
    setArbetar(true); setFel(null);
    try { await fn(); onAndrad(); } catch (e) { setFel(apiErrorMessage(e, "Steget kunde inte genomföras.")); } finally { setArbetar(false); }
  };
  const avst = arbetar || !kan;
  const fristKraverSkal = u && (u.frist === "INGEN" || (u.frist !== "TYP" && Number(u.frist) > 6));

  return (
    <Stack spacing={2}>
      <Paper sx={{ p: 3 }}>
        <Stack direction="row" justifyContent="space-between" spacing={2} alignItems="flex-start">
          <Box>
            <Typography variant="overline" component="p">{SUBTYPER[start?.subtyp ?? "ANLAGGNING"]}</Typography>
            <Typography variant="h5" component="h1">{data.errand.title}</Typography>
            <Typography variant="body2" color="text.secondary">{data.errand.errandNumber} · anmäld {sv(data.errand.created)} av {start?.anmalare} ({start?.inkomVia})</Typography>
            {roll === "admin" && data.anlaggning && <Button size="small" sx={{ px: 0 }} onClick={() => navigate(`/admin/anlaggningar/${data.anlaggning!.id}`)}>Anläggning: {data.anlaggning.namn}</Button>}
          </Box>
          <Stack direction="row" spacing={1}><Chip size="small" label="Nytt i tjänsten" /><ErrandStatusChip status={data.errand.status} /></Stack>
        </Stack>
        {start?.text && <Typography variant="body2" sx={{ mt: 1 }}>{start.text}</Typography>}
      </Paper>

      {fel && <Alert severity="error" role="status">{fel}</Alert>}

      {roll === "citizen" && (
        <Paper sx={{ p: 3 }}>
          {beslut ? <Typography variant="body1">Er anmälan är {beslut.godkand ? "godkänd" : "avslagen"}. {beslut.text}</Typography>
            : <Typography variant="body1">Räddningstjänsten handlägger er anmälan.</Typography>}
        </Paper>
      )}

      {roll === "admin" && start?.subtyp === "ANLAGGNING" && a && u && (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" component="h2" gutterBottom>Utkast till ändring</Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2 }}>Ändra i utkastet. Anläggningen ändras först när ändringen godkänns.</Typography>
          <Stack spacing={2}>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField size="small" fullWidth label="Namn" value={u.namn} onChange={(e) => setU({ ...u, namn: e.target.value })} disabled={avgjord} />
              <TextField select size="small" label="Typ" value={u.typ} onChange={(e) => setU({ ...u, typ: e.target.value })} sx={{ minWidth: 220 }} disabled={avgjord}>
                {(typer.some((t) => t.namn === u.typ) ? typer : [...typer, { namn: u.typ, intervall: null }]).map((t) => <MenuItem key={t.namn} value={t.namn}>{t.namn}</MenuItem>)}
              </TextField>
            </Stack>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField size="small" fullWidth label="Adress" value={u.adress} onChange={(e) => setU({ ...u, adress: e.target.value })} disabled={avgjord} />
              <TextField size="small" label="Kommun" value={u.kommun} onChange={(e) => setU({ ...u, kommun: e.target.value })} disabled={avgjord} />
              <TextField size="small" label="Byggår" value={u.byggar} onChange={(e) => setU({ ...u, byggar: e.target.value.replace(/\D/g, "") })} disabled={avgjord} />
            </Stack>
            <FormGroup row>
              {["LSO", "LBE"].map((l) => <FormControlLabel key={l} label={l} disabled={avgjord} control={<Checkbox size="small" checked={u.lagar.includes(l)} onChange={(e) => setU({ ...u, lagar: e.target.checked ? [...u.lagar, l] : u.lagar.filter((x) => x !== l) })} />} />)}
            </FormGroup>
            <TextField size="small" multiline minRows={2} label="Fastigheter (en per rad: BETECKNING: byggnad, byggnad)" value={u.fastigheter} onChange={(e) => setU({ ...u, fastigheter: e.target.value })} disabled={avgjord} />
            <Box>
              <Typography variant="subtitle2" component="h3">Grund för tillsyn</Typography>
              <FormGroup row>
                {BILAGAN.slice(1).map((t, i) => (
                  <FormControlLabel key={i + 1} disabled={avgjord} sx={{ width: { xs: "100%", md: "48%" } }} label={<Typography variant="body2">p. {i + 1}: {t}</Typography>}
                    control={<Checkbox size="small" checked={u.bilaga.includes(i + 1)} onChange={(e) => setU({ ...u, bilaga: e.target.checked ? [...u.bilaga, i + 1] : u.bilaga.filter((x) => x !== i + 1) })} />} />
                ))}
              </FormGroup>
              <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
                <TextField size="small" fullWidth label="Lokalt identifierad (motivering)" value={u.lokal} onChange={(e) => setU({ ...u, lokal: e.target.value })} disabled={avgjord} />
                <TextField size="small" fullWidth label="Farlig verksamhet (beslut)" value={u.farlig} onChange={(e) => setU({ ...u, farlig: e.target.value })} disabled={avgjord} />
              </Stack>
            </Box>
            <Stack direction={{ xs: "column", sm: "row" }} spacing={1}>
              <TextField select size="small" label="Tillsynsfrist" value={u.frist} onChange={(e) => setU({ ...u, frist: e.target.value })} sx={{ minWidth: 220 }} disabled={avgjord}>
                <MenuItem value="TYP">Typens intervall</MenuItem>
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => <MenuItem key={n} value={String(n)}>{n} år (avvikande)</MenuItem>)}
                <MenuItem value="INGEN">Ingen tillsyn</MenuItem>
              </TextField>
              {u.frist !== "TYP" && <TextField size="small" fullWidth required={!!fristKraverSkal} label={fristKraverSkal ? "Skäl (krävs över sex år eller Ingen tillsyn)" : "Skäl"} value={u.skal} onChange={(e) => setU({ ...u, skal: e.target.value })} disabled={avgjord} />}
            </Stack>
            <Box>
              <Typography variant="subtitle2" component="h3">Parter</Typography>
              {a.parter.filter((p) => !p.till || p.till >= idag()).map((p) => (
                <Stack key={p.id} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }} sx={{ py: 0.5 }}>
                  <Typography variant="body2" sx={{ flex: 1 }}>{PARTROLLER[p.roll]}: {p.namn} ({p.idnr}) från {p.fran}</Typography>
                  <TextField size="small" type="date" label="Avsluta per" InputLabelProps={{ shrink: true }} value={u.avsluta[p.id] ?? ""} onChange={(e) => setU({ ...u, avsluta: { ...u.avsluta, [p.id]: e.target.value } })} disabled={avgjord} />
                </Stack>
              ))}
              {u.nya.map((p, i) => (
                <Stack key={i} direction={{ xs: "column", md: "row" }} spacing={1} sx={{ py: 0.5 }}>
                  <TextField select size="small" label="Roll" value={p.roll} sx={{ minWidth: 190 }} onChange={(e) => setU({ ...u, nya: u.nya.map((x, j) => (j === i ? { ...x, roll: e.target.value } : x)) })}>
                    {Object.entries(PARTROLLER).map(([v, t]) => <MenuItem key={v} value={v}>{t}</MenuItem>)}
                  </TextField>
                  <TextField size="small" label="Namn" value={p.namn} onChange={(e) => setU({ ...u, nya: u.nya.map((x, j) => (j === i ? { ...x, namn: e.target.value } : x)) })} />
                  <TextField size="small" label="Person- eller organisationsnummer" value={p.idnr} onChange={(e) => setU({ ...u, nya: u.nya.map((x, j) => (j === i ? { ...x, idnr: e.target.value, typ: e.target.value.replace(/\D/g, "").length === 10 && Number(e.target.value.replace(/\D/g, "")[2]) >= 2 ? "ORG" : "PERSON" } : x)) })} />
                  <TextField size="small" type="date" label="Från" InputLabelProps={{ shrink: true }} value={p.fran} onChange={(e) => setU({ ...u, nya: u.nya.map((x, j) => (j === i ? { ...x, fran: e.target.value } : x)) })} />
                </Stack>
              ))}
              {!avgjord && <Button size="small" onClick={() => setU({ ...u, nya: [...u.nya, { roll: "NYTTJANDERATTSHAVARE", namn: "", idnr: "", typ: "ORG", fran: idag() }] })}>Lägg till part</Button>}
            </Box>
            <Box>
              <Typography variant="subtitle2" component="h3">Före och efter</Typography>
              {rader.length === 0 ? <Typography variant="body2" color="text.secondary">Inga ändringar i utkastet ännu.</Typography> : (
                <Table size="small">
                  <caption style={{ captionSide: "top", textAlign: "left", padding: 0 }}>{rader.length} ändringar</caption>
                  <TableHead><TableRow>{["Fält", "Före", "Efter"].map((x) => <TableCell key={x} scope="col">{x}</TableCell>)}</TableRow></TableHead>
                  <TableBody>{rader.map((r, i) => <TableRow key={i}><TableCell>{r.falt}</TableCell><TableCell>{r.fore}</TableCell><TableCell>{r.efter}</TableCell></TableRow>)}</TableBody>
                </Table>
              )}
            </Box>
            {!avgjord && (
              <Box>
                <Button size="small" variant="outlined" disabled={avst || rader.length === 0 || (!!fristKraverSkal && !u.skal.trim())} onClick={() => gor(() => andringSteg(id, "utkast", { andring }))}>Spara utkast</Button>
                {sparat && <Typography variant="caption" sx={{ ml: 1 }} color="text.secondary">Senast sparat {svTid(sparat.tid)}</Typography>}
              </Box>
            )}
          </Stack>
        </Paper>
      )}

      {roll === "admin" && (start?.subtyp === "FORESTANDARE" || start?.subtyp === "PERSONER") && (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" component="h2" gutterBottom>{start.subtyp === "PERSONER" ? "Lämplighetsprövning (19 och 19 a §§ LBE)" : "Bedömning av kompetens och befogenheter"}</Typography>
          {start.subtyp === "PERSONER" && (
            <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>
              Alla personer på tillståndet prövas på nytt, även de som redan finns. Polisen yttrar sig om alla. Beslutet blir ett samlat godkännande som ersätter det tidigare.
            </Typography>
          )}
          <Stack spacing={1}>
            {(start.personer ?? []).map((p, i) => {
              const pr = provningar(i);
              return (
                <Box key={i} sx={{ p: 1, bgcolor: "action.hover", borderRadius: 1 }}>
                  <Stack direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "center" }}>
                    <Typography variant="body2" sx={{ flex: 1 }}><strong>{p.namn}</strong>{p.pnr ? ` (${p.pnr})` : ""} · {ROLLER[p.roll]}{p.befintlig ? " · redan på tillståndet" : ""}</Typography>
                    {pr && <Chip size="small" color={pr.godkand ? "success" : "error"} label={pr.godkand ? (start.subtyp === "PERSONER" ? "Godkänd" : "Lämplig") : (start.subtyp === "PERSONER" ? "Inte godkänd" : "Inte lämplig")} />}
                  </Stack>
                  {pr?.text && <Typography variant="body2" color="text.secondary">{pr.text}</Typography>}
                  {!avgjord && (
                    <Stack direction={{ xs: "column", sm: "row" }} spacing={1} sx={{ mt: 1 }}>
                      <TextField size="small" fullWidth label="Motivering (krävs vid nej)" value={prov[i] ?? ""} onChange={(e) => setProv({ ...prov, [i]: e.target.value })} />
                      <Button size="small" variant="outlined" color="success" disabled={avst} onClick={() => gor(() => andringSteg(id, "provning", { index: i, godkand: true, motivering: prov[i] ?? "" }))}>{start.subtyp === "PERSONER" ? "Godkänn" : "Lämplig"}</Button>
                      <Button size="small" variant="outlined" color="error" disabled={avst || !(prov[i] ?? "").trim()} onClick={() => gor(() => andringSteg(id, "provning", { index: i, godkand: false, motivering: prov[i] }))}>{start.subtyp === "PERSONER" ? "Godkänn inte" : "Inte lämplig"}</Button>
                    </Stack>
                  )}
                </Box>
              );
            })}
          </Stack>
        </Paper>
      )}

      {roll === "admin" && (
        <Paper sx={{ p: 3, borderLeft: 4, borderColor: "primary.main" }}>
          <Typography variant="h6" component="h2" gutterBottom>Beslut</Typography>
          {beslut ? (
            <Stack spacing={1}>
              <Typography variant="body2"><strong>{beslut.godkand ? "Ändringen godkänns" : "Ändringen avslås"}</strong>, beslutat av {beslut.avNamn} {sv(beslut.tid)}. {beslut.text}</Typography>
              {beslut.godkand && start?.subtyp === "ANMALAN_18A" && data.anlaggning && (
                <Box><Button size="small" variant="outlined" disabled={avst} onClick={() => gor(async () => {
                  const tid = await startaTillsyn(data.anlaggning!.id, { lagar: ["LBE"], subtyp: "VID_ANMALAN_18A", anledning: `Anmälan enligt 18 a § (${data.errand.errandNumber})` });
                  navigate(`/admin/errands/${tid}`);
                })}>Starta tillsyn vid anmälan</Button></Box>
              )}
            </Stack>
          ) : (
            <Stack spacing={1}>
              <FormGroup>
                {KONTROLL.map((k) => <FormControlLabel key={k} label={<Typography variant="body2">{k}</Typography>} control={<Checkbox size="small" checked={kontroll.includes(k)} onChange={(e) => setKontroll(e.target.checked ? [...kontroll, k] : kontroll.filter((x) => x !== k))} />} />)}
              </FormGroup>
              <TextField size="small" multiline minRows={2} required label="Motivering" value={motivering} onChange={(e) => setMotivering(e.target.value)}
                helperText="Krävs både vid godkännande och avslag. Justera texten vid behov." />
              {start?.subtyp === "ANMALAN_18A" && (
                <Alert severity="info">När anmälan är godkänd kan du starta en tillsyn vid anmälan härifrån.</Alert>
              )}
              {kontroll.length < KONTROLL.length && <Typography variant="caption" color="text.secondary">Bocka av kontrollistan för att kunna godkänna.</Typography>}
              <Stack direction="row" spacing={1}>
                <Button size="small" variant="contained" disabled={avst || !motivering.trim() || kontroll.length < KONTROLL.length} onClick={() => gor(() => andringSteg(id, "beslut", { godkand: true, motivering, kontroll }))}>Godkänn och genomför</Button>
                <Button size="small" variant="outlined" color="error" disabled={avst || !motivering.trim()} onClick={() => gor(() => andringSteg(id, "beslut", { godkand: false, motivering }))}>Avslå</Button>
              </Stack>
              {start?.subtyp === "ANLAGGNING" && !sparat && <Typography variant="caption" color="text.secondary">Spara utkastet innan ändringen godkänns.</Typography>}
            </Stack>
          )}
        </Paper>
      )}

      {roll === "admin" && (
        <Tidslinje data={data} roll={roll} start="Ändringen anmäldes" />
      )}
    </Stack>
  );
}
