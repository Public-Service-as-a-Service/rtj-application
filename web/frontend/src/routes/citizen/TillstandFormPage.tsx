import { useForbund } from "@/forbund/ForbundContext";
import { useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  Alert, Box, Button, Chip, FormControl, FormControlLabel, FormLabel, IconButton, MenuItem, Paper, Radio, RadioGroup,
  Stack, TextField, Typography,
} from "@mui/material";
import { Add, Delete } from "@mui/icons-material";
import { apiService, submitTillstand } from "@/api/api-service";
import { useEngagements } from "@/api/queries";
import { useAuth } from "@/auth/AuthContext";
import { Wrapper } from "@/components/Wrapper";
import { apiErrorMessage } from "@/utils/apiError";
import { giltigtPnr } from "@/components/PersonRader";
import {
  ENHET, FORVARING, FORVARING_EXPLOSIV, KATEGORI, PLACERING, PYROKATEGORI, RISKKLASS, ROLL, SAMHANTERINGSGRUPP, SLAG, SUBTYP, TillstandSlag,
  TYP_AV_HANTERING, TYP_EXPLOSIV, VERKSAMHETSTYP,
} from "@/utils/tillstand";

/**
 * Ansökan om tillstånd för explosiv eller brandfarlig vara (Nytt i tjänsten).
 * Sökanden är ett företag där den inloggade är firmatecknare. Fälten följer ärendetjänstens ansökningsmodell.
 */
type Vara = {
  productName: string; klass: string; quantity: string; quantityUnit: string; storageType: string; storageLocation: string; flashPoint: string;
  typ: string; pyrokategori: string; nettovikt: string; samhanteringsgrupp: string;
};
type Person = { role: string; firstName: string; lastName: string; personnummer: string; email: string; phone: string };

const tomVara = (explosiv: boolean): Vara => ({
  productName: "", klass: explosiv ? "1.1" : "LIQUID", quantity: "", quantityUnit: explosiv ? "KG" : "L",
  storageType: explosiv ? "MAGAZINE" : "CISTERN", storageLocation: "OUTDOOR", flashPoint: "",
  typ: "SPRANGAMNE", pyrokategori: "", nettovikt: "", samhanteringsgrupp: "D",
});
const tomPerson = (): Person => ({ role: "RESPONSIBLE_PERSON", firstName: "", lastName: "", personnummer: "", email: "", phone: "" });

// demodata: start
/** Påhittade exempeluppgifter, så att en demo går fort. */
type Plats = { fastighetsbeteckning: string; handlingLocationAddress: string; handlingLocationZipCode: string; handlingLocationCity: string };
const EXEMPEL: Record<TillstandSlag, { plats: Plats; varor: Vara[]; personer: Person[]; beskrivning: string; verksamhet: string }> = {
  "explosiv-vara": {
    plats: { fastighetsbeteckning: "TIMRÅ BÖLE 1:42", handlingLocationAddress: "Bergvägen 12", handlingLocationZipCode: "861 33", handlingLocationCity: "Timrå" },
    varor: [
      { productName: "Emulsionssprängämne", klass: "1.1", quantity: "250", quantityUnit: "KG", storageType: "MAGAZINE", storageLocation: "OUTDOOR", flashPoint: "", typ: "SPRANGAMNE", pyrokategori: "", nettovikt: "250", samhanteringsgrupp: "D" },
      { productName: "Sprängkapslar", klass: "1.4", quantity: "500", quantityUnit: "STK", storageType: "MAGAZINE", storageLocation: "OUTDOOR", flashPoint: "", typ: "SPRANGKAPSLAR", pyrokategori: "", nettovikt: "1", samhanteringsgrupp: "B" },
    ],
    personer: [
      { role: "RESPONSIBLE_PERSON", firstName: "Karin", lastName: "Boström", personnummer: "190101012383", email: "karin@bolebergteknik.example", phone: "070-000 00 01" },
      { role: "PARTICIPANT", firstName: "Olle", lastName: "Lind", personnummer: "190505052387", email: "olle@bolebergteknik.example", phone: "070-000 00 02" },
    ],
    beskrivning: "Förvaring av sprängämnen i förråd för bergsprängning vid vägbyggen i Medelpad.",
    verksamhet: "STORAGE",
  },
  "brandfarlig-vara": {
    plats: { fastighetsbeteckning: "SUNDSVALL STENSTADEN 2:7", handlingLocationAddress: "Esplanaden 20", handlingLocationZipCode: "852 31", handlingLocationCity: "Sundsvall" },
    varor: [
      { productName: "Bensin", klass: "LIQUID", quantity: "30000", quantityUnit: "L", storageType: "CISTERN", storageLocation: "UNDERGROUND", flashPoint: "-40", typ: "", pyrokategori: "", nettovikt: "", samhanteringsgrupp: "" },
      { productName: "Diesel", klass: "LIQUID", quantity: "20000", quantityUnit: "L", storageType: "CISTERN", storageLocation: "UNDERGROUND", flashPoint: "60", typ: "", pyrokategori: "", nettovikt: "", samhanteringsgrupp: "" },
      { productName: "Gasol", klass: "GAS", quantity: "300", quantityUnit: "KG", storageType: "LOOSE_CONTAINER", storageLocation: "OUTDOOR", flashPoint: "", typ: "", pyrokategori: "", nettovikt: "", samhanteringsgrupp: "" },
    ],
    personer: [
      { role: "RESPONSIBLE_PERSON", firstName: "Anna", lastName: "Sundberg", personnummer: "191212121212", email: "anna@stenstadensdrivmedel.example", phone: "070-000 00 03" },
    ],
    beskrivning: "Drivmedelsstation med försäljning av bensin, diesel och gasol.",
    verksamhet: "FUEL_STATION",
  },
};

// demodata: slut

export function TillstandFormPage() {
  const { demo } = useForbund();
  const { slag: slagParam } = useParams();
  const slag = (slagParam === "explosiv-vara" || slagParam === "brandfarlig-vara" ? slagParam : "explosiv-vara") as TillstandSlag;
  const explosiv = slag === "explosiv-vara";
  const navigate = useNavigate();
  const { user, clear } = useAuth();
  const { data: engagemang, isLoading: laddarForetag } = useEngagements();
  const foretag = useMemo(() => (engagemang ?? []).filter((e) => e.isAuthorizedSignatory || e.isSoleTrader), [engagemang]);

  const [orgNr, setOrgNr] = useState("");
  const [epost, setEpost] = useState("");
  const [kontakt, setKontakt] = useState({ namn: "", epost: "", telefon: "" });
  const [plats, setPlats] = useState({ fastighetsbeteckning: "", handlingLocationAddress: "", handlingLocationZipCode: "", handlingLocationCity: "" });
  const [subtyp, setSubtyp] = useState("NY_ANLAGGNING");
  const [koord, setKoord] = useState({ n: "", e: "" });
  const [forvaring, setForvaring] = useState("FAST");
  const [verksamhet, setVerksamhet] = useState(explosiv ? "STORAGE" : "FUEL_STATION");
  const [beskrivning, setBeskrivning] = useState("");
  const [varor, setVaror] = useState<Vara[]>([tomVara(explosiv)]);
  const [personer, setPersoner] = useState<Person[]>([tomPerson()]);
  const [filer, setFiler] = useState<File[]>([]);
  const [skickar, setSkickar] = useState(false);
  const [drar, setDrar] = useState(false);
  // Nya filer läggs till i listan. En fil med samma namn ersätter den tidigare.
  const laggTillFiler = (nya: File[]) => setFiler((l) => [...l.filter((f) => !nya.some((n) => n.name === f.name)), ...nya]);
  const [fel, setFel] = useState<string | null>(null);
  const valtForetag = foretag.find((f) => f.organizationNumber === orgNr) ?? (foretag.length === 1 ? foretag[0] : undefined);

  async function logout() {
    await apiService.post("/citizen/logout");
    clear();
    navigate("/", { replace: true });
  }

  function fyllExempel() {
    const ex = EXEMPEL[slag];
    setPlats(ex.plats);
    setVaror(ex.varor);
    setPersoner(ex.personer);
    setBeskrivning(ex.beskrivning);
    setVerksamhet(ex.verksamhet);
    setSubtyp("NY_ANLAGGNING");
    setForvaring("FAST");
    setEpost(ex.personer[0].email);
    setKontakt({ namn: `${ex.personer[0].firstName} ${ex.personer[0].lastName}`, epost: ex.personer[0].email, telefon: ex.personer[0].phone });
  }

  const saknas: string[] = [];
  if (!valtForetag) saknas.push("företag");
  if (!/^\S+@\S+\.\S+$/.test(epost)) saknas.push("e-post");
  const overforing = subtyp === "OVERFORING";
  if (!overforing && !plats.fastighetsbeteckning.trim() && !(koord.n.trim() && koord.e.trim())) saknas.push("fastighetsbeteckning eller koordinater");
  // Varje rad som lagts till ska vara ifylld (eller tas bort): varor med namn och mängd, personer med
  // namn och personnummer, eftersom de prövas. Samma regler kontrolleras i BFF:n.
  if (varor.some((v) => !v.productName.trim() || !(Number(v.quantity) > 0))) saknas.push("namn och mängd för varje vara");
  if (personer.some((p) => !p.firstName.trim() || !p.lastName.trim())) saknas.push("förnamn och efternamn för varje person");
  if (personer.some((p) => !giltigtPnr(p.personnummer))) saknas.push("giltigt personnummer för varje person");
  if (explosiv && !personer.some((p) => p.role === "RESPONSIBLE_PERSON")) saknas.push("minst en föreståndare");
  if (filer.length === 0) saknas.push("minst en bilaga");

  async function skicka() {
    if (!valtForetag || saknas.length) return;
    setSkickar(true);
    setFel(null);
    const products = varor.map((v) => ({
      productName: v.productName.trim(),
      ...(explosiv ? { hazardClass: v.klass } : { category: v.klass, flashPoint: v.flashPoint ? Number(v.flashPoint) : undefined }),
      quantity: v.quantity ? Number(v.quantity) : undefined,
      quantityUnit: v.quantityUnit,
      storageType: v.storageType,
      storageLocation: v.storageLocation,
    }));
    const pers = personer.map((p) => ({
      ...(explosiv ? { role: p.role } : {}),
      firstName: p.firstName.trim(), lastName: p.lastName.trim(), personnummer: p.personnummer.replace(/\D/g, ""), email: p.email, phone: p.phone,
    }));
    const application: Record<string, unknown> = {
      title: `${SLAG[slag].kort} – ${valtForetag.name}`,
      description: beskrivning || undefined,
      applicantEmail: epost,
      organizationNumber: valtForetag.organizationNumber,
      companyName: valtForetag.name,
      contactPersonName: kontakt.namn || undefined,
      contactPersonEmail: kontakt.epost || undefined,
      contactPersonPhone: kontakt.telefon || undefined,
      anlaggningTyp: subtyp === "NY_ANLAGGNING" ? "NEW" : "EXISTING",
      ...plats,
      // Ärendetjänsten kräver fastighetsbeteckning; vid överföring eller bara koordinater anges det i klartext.
      fastighetsbeteckning: plats.fastighetsbeteckning.trim() || (overforing ? "Överföring – ingen hanteringsplats" : "Saknas, se koordinater"),
      tillagg: {
        subtyp,
        koordinater: koord.n.trim() && koord.e.trim() ? { n: koord.n.trim(), e: koord.e.trim() } : undefined,
        forvaring: explosiv && verksamhet === "STORAGE" ? forvaring : undefined,
        varor: explosiv
          ? varor.filter((v) => v.productName.trim()).map((v) => ({
              productName: v.productName.trim(), typ: v.typ, pyrokategori: v.typ === "PYROTEKNIK" ? v.pyrokategori || undefined : undefined,
              nettovikt: v.nettovikt ? Number(v.nettovikt) : undefined, samhanteringsgrupp: v.samhanteringsgrupp || undefined,
            }))
          : undefined,
      },
      ...(explosiv ? { typAvHantering: verksamhet, persons: pers } : { verksamhetstyp: verksamhet, responsiblePersons: pers }),
      products,
    };
    try {
      const id = await submitTillstand(slag, application, filer);
      navigate(`/errands/${id}`, { replace: true });
    } catch (e) {
      setFel(apiErrorMessage(e, "Ansökan kunde inte skickas."));
      setSkickar(false);
    }
  }

  const andraVara = (i: number, f: keyof Vara, v: string) => setVaror((l) => l.map((x, j) => (j === i ? { ...x, [f]: v } : x)));
  const andraPerson = (i: number, f: keyof Person, v: string) => setPersoner((l) => l.map((x, j) => (j === i ? { ...x, [f]: v } : x)));
  const val = (karta: Record<string, string>) => Object.entries(karta).map(([v, e]) => <MenuItem key={v} value={v}>{e}</MenuItem>);
  const forvaringsTyper = explosiv ? { MAGAZINE: FORVARING.MAGAZINE } : Object.fromEntries(Object.entries(FORVARING).filter(([k]) => k !== "MAGAZINE"));
  const enheter: Record<string, string> = explosiv ? { KG: ENHET.KG, STK: ENHET.STK, L: ENHET.L } : { L: ENHET.L, KG: ENHET.KG, M3: ENHET.M3 };

  return (
    <Wrapper title={SLAG[slag].rubrik} logout={logout} color="primary" user={user} showNav navType="citizen">
      <Stack spacing={2}>
        <Paper sx={{ p: 3 }}>
          <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" spacing={2}>
            <Box>
              <Typography variant="h4" component="h1" gutterBottom>Ansök om {SLAG[slag].rubrik.toLowerCase()}</Typography>
              <Typography variant="body2">Du ansöker för ett företag där du är firmatecknare. Ansökan handläggs av räddningstjänsten.</Typography>
            </Box>
            <Box><Chip label="Nytt i tjänsten" size="small" /></Box>
          </Stack>
          {demo && <Button variant="outlined" size="small" sx={{ mt: 2 }} onClick={fyllExempel}>Fyll i exempeluppgifter</Button>}
        </Paper>

        <Paper sx={{ p: 3 }} component="section" aria-labelledby="rubrik-foretag">
          <Typography id="rubrik-foretag" variant="h6" component="h2" gutterBottom>Företag</Typography>
          {laddarForetag ? <Typography variant="body2">Hämtar dina företag…</Typography>
            : foretag.length === 0 ? <Alert severity="info">Du är inte firmatecknare för något företag och kan därför inte söka tillstånd.</Alert>
            : (
              <TextField select fullWidth label="Sökande företag" value={valtForetag?.organizationNumber ?? ""} onChange={(e) => setOrgNr(e.target.value)}
                helperText="Hämtat från Bolagsverket via kommunens tjänst för företagsengagemang (simulerad i demon)">
                {foretag.map((f) => <MenuItem key={f.organizationNumber} value={f.organizationNumber}>{f.name} ({f.organizationNumber})</MenuItem>)}
              </TextField>
            )}
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }}>
            <TextField fullWidth required label="E-post för beslut och kompletteringar" type="email" value={epost} onChange={(e) => setEpost(e.target.value)} />
          </Stack>
          <Stack direction={{ xs: "column", sm: "row" }} spacing={2} sx={{ mt: 2 }}>
            <TextField fullWidth label="Kontaktperson" value={kontakt.namn} onChange={(e) => setKontakt({ ...kontakt, namn: e.target.value })} />
            <TextField fullWidth label="Kontaktpersonens e-post" value={kontakt.epost} onChange={(e) => setKontakt({ ...kontakt, epost: e.target.value })} />
            <TextField fullWidth label="Kontaktpersonens telefon" value={kontakt.telefon} onChange={(e) => setKontakt({ ...kontakt, telefon: e.target.value })} />
          </Stack>
        </Paper>

        <Paper sx={{ p: 3 }} component="section" aria-labelledby="rubrik-plats">
          <Typography id="rubrik-plats" variant="h6" component="h2" gutterBottom>Hanteringsplats</Typography>
          <Stack spacing={2}>
            <FormControl>
              <FormLabel id="subtyp">Vad gäller ansökan?</FormLabel>
              <RadioGroup aria-labelledby="subtyp" value={subtyp} onChange={(e) => setSubtyp(e.target.value)}>
                {Object.entries(SUBTYP).filter(([v]) => explosiv || v !== "OVERFORING").map(([v, e]) => <FormControlLabel key={v} value={v} control={<Radio />} label={e} />)}
              </RadioGroup>
            </FormControl>
            {overforing && <Alert severity="info">Tillstånd till överföring av explosiva varor inom Sverige har ingen hanteringsplats.</Alert>}
            {!overforing && <TextField required={!(koord.n.trim() && koord.e.trim())} label="Fastighetsbeteckning" helperText="Eller koordinater nedan, om platsen saknar fastighetsbeteckning" value={plats.fastighetsbeteckning} onChange={(e) => setPlats({ ...plats, fastighetsbeteckning: e.target.value })} />}
            <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
              <TextField fullWidth label="Adress" value={plats.handlingLocationAddress} onChange={(e) => setPlats({ ...plats, handlingLocationAddress: e.target.value })} />
              <TextField label="Postnummer" value={plats.handlingLocationZipCode} onChange={(e) => setPlats({ ...plats, handlingLocationZipCode: e.target.value })} />
              <TextField label="Ort" value={plats.handlingLocationCity} onChange={(e) => setPlats({ ...plats, handlingLocationCity: e.target.value })} />
            </Stack>
            {!overforing && (
              <Stack direction={{ xs: "column", sm: "row" }} spacing={2}>
                <TextField label="Koordinat N (SWEREF 99 TM)" value={koord.n} onChange={(e) => setKoord({ ...koord, n: e.target.value })} helperText="Om platsen saknar adress, till exempel en sprängarbetsplats" />
                <TextField label="Koordinat E (SWEREF 99 TM)" value={koord.e} onChange={(e) => setKoord({ ...koord, e: e.target.value })} />
              </Stack>
            )}
            <TextField select label={explosiv ? "Typ av hantering" : "Verksamhet"} value={verksamhet} onChange={(e) => setVerksamhet(e.target.value)}>
              {val(explosiv ? TYP_AV_HANTERING : VERKSAMHETSTYP)}
            </TextField>
            {explosiv && verksamhet === "STORAGE" && (
              <FormControl>
                <FormLabel id="forvaring">Förvaring</FormLabel>
                <RadioGroup row aria-labelledby="forvaring" value={forvaring} onChange={(e) => setForvaring(e.target.value)}>
                  {Object.entries(FORVARING_EXPLOSIV).map(([v, e]) => <FormControlLabel key={v} value={v} control={<Radio />} label={e} />)}
                </RadioGroup>
              </FormControl>
            )}
            <TextField multiline minRows={2} label="Beskriv verksamheten" value={beskrivning} onChange={(e) => setBeskrivning(e.target.value)} />
          </Stack>
        </Paper>

        <Paper sx={{ p: 3 }} component="section" aria-labelledby="rubrik-varor">
          <Typography id="rubrik-varor" variant="h6" component="h2" gutterBottom>{explosiv ? "Explosiva varor" : "Brandfarliga varor"}</Typography>
          <Stack spacing={2}>
            {varor.map((v, i) => (
              <Box key={i} sx={{ display: "grid", gap: 1, gridTemplateColumns: { xs: "1fr", sm: "repeat(auto-fill, minmax(170px, 1fr))" }, alignItems: "center",
                p: 1.5, border: 1, borderColor: "divider", borderRadius: 1 }}>
                <TextField required label={`Vara ${i + 1}`} value={v.productName} onChange={(e) => andraVara(i, "productName", e.target.value)} sx={{ gridColumn: { sm: "span 2" } }} />
                {explosiv && (
                  <TextField select label="Typ" value={v.typ} onChange={(e) => andraVara(i, "typ", e.target.value)} sx={{ minWidth: 170 }}>{val(TYP_EXPLOSIV)}</TextField>
                )}
                {explosiv && v.typ === "PYROTEKNIK" && (
                  <TextField select label="Kategori" value={v.pyrokategori} onChange={(e) => andraVara(i, "pyrokategori", e.target.value)} sx={{ minWidth: 150 }}>{val(PYROKATEGORI)}</TextField>
                )}
                <TextField select label={explosiv ? "Riskgrupp" : "Kategori"} value={v.klass} onChange={(e) => andraVara(i, "klass", e.target.value)} sx={{ minWidth: 150 }}>
                  {val(explosiv ? RISKKLASS : KATEGORI)}
                </TextField>
                {explosiv && (
                  <TextField select label="Samhanteringsgrupp" value={v.samhanteringsgrupp} onChange={(e) => andraVara(i, "samhanteringsgrupp", e.target.value)} sx={{ width: 160 }}>
                    {SAMHANTERINGSGRUPP.map((g) => <MenuItem key={g} value={g}>{g}</MenuItem>)}
                  </TextField>
                )}
                {explosiv && <TextField label="Nettovikt kg" type="number" value={v.nettovikt} onChange={(e) => andraVara(i, "nettovikt", e.target.value)} sx={{ width: 120 }} />}
                <TextField required label="Mängd" type="number" inputProps={{ min: 0 }} value={v.quantity} onChange={(e) => andraVara(i, "quantity", e.target.value)} sx={{ width: 120 }} />
                <TextField select label="Enhet" value={v.quantityUnit} onChange={(e) => andraVara(i, "quantityUnit", e.target.value)} sx={{ width: 100 }}>{val(enheter)}</TextField>
                {!explosiv && <TextField label="Flampunkt °C" type="number" value={v.flashPoint} onChange={(e) => andraVara(i, "flashPoint", e.target.value)} sx={{ width: 130 }} />}
                <TextField select label="Förvaring" value={v.storageType} onChange={(e) => andraVara(i, "storageType", e.target.value)} sx={{ minWidth: 150 }}>{val(forvaringsTyper)}</TextField>
                <TextField select label="Placering" value={v.storageLocation} onChange={(e) => andraVara(i, "storageLocation", e.target.value)} sx={{ minWidth: 130 }}>{val(PLACERING)}</TextField>
                <IconButton aria-label={`Ta bort vara ${i + 1}`} onClick={() => setVaror((l) => l.filter((_, j) => j !== i))} disabled={varor.length === 1} sx={{ justifySelf: "start" }}><Delete /></IconButton>
              </Box>
            ))}
            <Box><Button startIcon={<Add />} onClick={() => setVaror((l) => [...l, tomVara(explosiv)])}>Lägg till vara</Button></Box>
          </Stack>
        </Paper>

        <Paper sx={{ p: 3 }} component="section" aria-labelledby="rubrik-personer">
          <Typography id="rubrik-personer" variant="h6" component="h2" gutterBottom>{explosiv ? "Föreståndare och andra personer" : "Föreståndare"}</Typography>
          <Stack spacing={2}>
            {personer.map((p, i) => (
              <Stack key={i} direction={{ xs: "column", md: "row" }} spacing={1} alignItems={{ md: "flex-start" }}>
                {explosiv && (
                  <TextField select label="Roll" value={p.role} onChange={(e) => andraPerson(i, "role", e.target.value)} sx={{ minWidth: 230 }}>
                    {["RESPONSIBLE_PERSON", "PARTICIPANT", "SIGNIFICANT_INFLUENCE"].map((r) => <MenuItem key={r} value={r}>{ROLL[r]}</MenuItem>)}
                  </TextField>
                )}
                <TextField required label="Förnamn" value={p.firstName} onChange={(e) => andraPerson(i, "firstName", e.target.value)} />
                <TextField required label="Efternamn" value={p.lastName} onChange={(e) => andraPerson(i, "lastName", e.target.value)} />
                <TextField required label="Personnummer" placeholder="ÅÅÅÅMMDD-NNNN" value={p.personnummer} onChange={(e) => andraPerson(i, "personnummer", e.target.value)}
                  error={!!p.personnummer.trim() && !giltigtPnr(p.personnummer)} helperText={p.personnummer.trim() && !giltigtPnr(p.personnummer) ? "10 eller 12 siffror" : undefined} />
                <TextField label="E-post" value={p.email} onChange={(e) => andraPerson(i, "email", e.target.value)} />
                <IconButton aria-label={`Ta bort person ${i + 1}`} onClick={() => setPersoner((l) => l.filter((_, j) => j !== i))} disabled={personer.length === 1} sx={{ mt: { md: 1 } }}><Delete /></IconButton>
              </Stack>
            ))}
            <Box><Button startIcon={<Add />} onClick={() => setPersoner((l) => [...l, tomPerson()])}>Lägg till person</Button></Box>
          </Stack>
        </Paper>

        <Paper sx={{ p: 3 }} component="section" aria-labelledby="rubrik-bilagor">
          <Typography id="rubrik-bilagor" variant="h6" component="h2" gutterBottom>Bilagor</Typography>
          <Typography variant="body2" sx={{ mb: 1 }}>
            Bifoga situationsplan, ritning och riskbedömning. I demon går det bra med testdokumenten på din översikt.
          </Typography>
          <Box
            onDragOver={(e) => { e.preventDefault(); setDrar(true); }}
            onDragLeave={() => setDrar(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDrar(false);
              laggTillFiler(Array.from(e.dataTransfer.files ?? []).filter((f) => f.type === "application/pdf" || f.type.startsWith("image/")));
            }}
            sx={{
              border: "2px dashed",
              borderColor: drar ? "primary.main" : "divider",
              bgcolor: drar ? "action.hover" : "transparent",
              borderRadius: 2,
              p: 3,
              textAlign: "center",
            }}
          >
            <Typography variant="body2" sx={{ mb: 1 }}>Dra och släpp filerna här (PDF eller bild), eller</Typography>
            <Button variant="outlined" component="label">
              Välj filer
              <input
                hidden
                multiple
                type="file"
                accept="application/pdf,image/*"
                onChange={(e) => {
                  laggTillFiler(Array.from(e.target.files ?? []));
                  e.target.value = "";
                }}
              />
            </Button>
          </Box>
          <Stack sx={{ mt: 1 }} spacing={0.5}>
            {filer.map((f) => (
              <Stack key={f.name} direction="row" alignItems="center" spacing={1}>
                <Typography variant="body2">{f.name}</Typography>
                <IconButton size="small" aria-label={`Ta bort ${f.name}`} onClick={() => setFiler((l) => l.filter((x) => x.name !== f.name))}>
                  <Delete fontSize="small" />
                </IconButton>
              </Stack>
            ))}
          </Stack>
        </Paper>

        <Paper sx={{ p: 3 }}>
          {fel && <Alert severity="error" role="status" sx={{ mb: 2 }}>{fel}</Alert>}
          {saknas.length > 0 && <Typography variant="body2" role="status" sx={{ mb: 2 }}>Saknas: {saknas.join(", ")}.</Typography>}
          <Stack direction="row" spacing={2}>
            <Button variant="contained" disabled={skickar || saknas.length > 0} onClick={skicka}>{skickar ? "Skickar…" : "Skicka ansökan"}</Button>
            <Button onClick={() => navigate("/dashboard")}>Avbryt</Button>
          </Stack>
        </Paper>
      </Stack>
    </Wrapper>
  );
}
