import { useForbund } from "@/forbund/ForbundContext";
import { NollstallDemodata } from "@/components/NollstallDemodata";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Alert, Box, Button, Card, CardContent, Chip, CircularProgress, Container, Stack, Typography } from "@mui/material";
import { Logotyp } from "@/forbund/Logotyp";
import { apiService, testSsoLogin } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";

type Person = { index: number; label: string };
type Handlaggare = { id: number; name: string; role: string };
const ROLL: Record<string, string> = { admin: "Chef", editor: "Handläggare", viewer: "Läsbehörighet" };

/**
 * Startsidan för tjänsten. Verksamheten går bara in här och når Mina sidor och
 * handläggarstödet därifrån. Texten beskriver vad som går att prova, inte hur det är byggt.
 */

const MARKNINGAR = [
  { etikett: "Från sprinten", text: "Byggt i sprinten om egen sotning i juni 2026." },
  { etikett: "Återanvänd tjänst", text: "En tjänst som kommunen redan använder i andra lösningar." },
  { etikett: "Nytt i tjänsten", text: "Byggt för den här tjänsten. Finns inte i dag." },
  { etikett: "Simulerad i demon", text: "Fungerar i demon, men kopplingen till det riktiga systemet är inte byggd." },
];

export function StartPage() {
  const navigate = useNavigate();
  const { demo } = useForbund();
  const { refresh } = useAuth();
  const [personer, setPersoner] = useState<Person[]>([]);
  const [handlaggare, setHandlaggare] = useState<Handlaggare[]>([]);
  const [pagar, setPagar] = useState<string | null>(null);
  const [fel, setFel] = useState<string | null>(null);

  // Utvecklingsmiljön: inloggningen sker direkt härifrån. Lösenordet till webbplatsen räcker.
  useEffect(() => {
    apiService.get<{ persons: Person[] }>("/citizen/login/options").then(({ data }) => setPersoner(data.persons)).catch(() => setPersoner([]));
    apiService.get<{ users: Handlaggare[] }>("/admin/test-login/options").then(({ data }) => setHandlaggare(data.users)).catch(() => setHandlaggare([]));
  }, []);

  async function somPerson(p: Person) {
    setFel(null);
    setPagar(`p${p.index}`);
    try {
      const { data: order } = await apiService.post<{ orderRef: string }>("/citizen/login/start", { personIndex: p.index });
      const slut = Date.now() + 30000;
      while (Date.now() < slut) {
        const { data } = await apiService.post<{ status: string }>("/citizen/login/collect", { orderRef: order.orderRef });
        if (data.status === "complete") {
          await refresh();
          navigate("/dashboard");
          return;
        }
        if (data.status === "failed") throw new Error();
        await new Promise((r) => setTimeout(r, 700));
      }
      throw new Error();
    } catch {
      setFel(`Det gick inte att logga in som ${p.label}.`);
      setPagar(null);
    }
  }

  async function somHandlaggare(h: Handlaggare) {
    setFel(null);
    setPagar(`h${h.id}`);
    try {
      await testSsoLogin(h.id, "");
      await refresh();
      navigate("/admin/dashboard");
    } catch {
      setFel(`Det gick inte att logga in som ${h.name}.`);
      setPagar(null);
    }
  }

  const ingangar = [
    {
      rubrik: "Mina sidor",
      text: "För den som söker. Ansök, följ dina ärenden och se dina tillstånd och beslut. Välj vem du är.",
      val: personer.map((p) => ({ nyckel: `p${p.index}`, namn: p.label, roll: "", gor: () => somPerson(p) })),
    },
    {
      rubrik: "Handläggarstöd",
      text: "För räddningstjänsten. Handlägg ärenden, fatta beslut och följ upp. Välj vem du är.",
      val: handlaggare.map((h) => {
        // Namnen har rollen i parentes, till exempel "Tilda Chef (admin)". Visa namnet och rollen på svenska.
        const m = h.name.match(/^(.*?)\s*\((admin|editor|viewer)\)\s*$/);
        return { nyckel: `h${h.id}`, namn: m ? m[1] : h.name, roll: ROLL[m ? m[2] : h.role] ?? "", gor: () => somHandlaggare(h) };
      }),
    },
  ];

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "background.default", py: { xs: 4, md: 8 } }}>
      <Container maxWidth="md">
        <Stack spacing={4}>
          <Stack direction="row" spacing={2} alignItems="center">
            <Box sx={{ width: 48, height: 48 }}>
              <Logotyp storlek={48} />
            </Box>
            <Typography variant="overline" component="p">Under utveckling</Typography>
          </Stack>

          <Box>
            <Typography variant="h3" component="h1" gutterBottom>
              Räddningstjänsten
            </Typography>
            <Typography variant="body1" sx={{ maxWidth: 680 }}>
              Här provar ni hur ansökningar, tillstånd och tillsyn kan hanteras i en gemensam tjänst.
              All data är påhittad och kan nollställas mellan testomgångarna.
            </Typography>
          </Box>

          {fel && <Alert severity="error" role="status">{fel}</Alert>}

          <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", sm: "1fr 1fr" } }}>
            {ingangar.map((ing) => (
              <Card key={ing.rubrik} variant="outlined">
                <CardContent>
                  <Typography variant="h5" component="h2" gutterBottom>{ing.rubrik}</Typography>
                  <Typography variant="body2" sx={{ mb: 2 }}>{ing.text}</Typography>
                  <Stack spacing={1}>
                    {ing.val.length === 0 && <CircularProgress size={24} aria-label="Hämtar användare" />}
                    {ing.val.map((v) => (
                      <Button key={v.nyckel} variant="contained" onClick={v.gor} disabled={pagar !== null}
                        sx={{ justifyContent: "space-between" }}
                        endIcon={pagar === v.nyckel ? <CircularProgress size={18} color="inherit" /> : undefined}>
                        <span>{v.namn}</span>
                        {v.roll && <span style={{ opacity: 0.85, fontWeight: 400 }}>{v.roll}</span>}
                      </Button>
                    ))}
                  </Stack>
                </CardContent>
              </Card>
            ))}
          </Box>

          <Box component="section" aria-labelledby="markningar">
            <Typography id="markningar" variant="h5" component="h2" gutterBottom>
              Så ser du vad som finns i dag
            </Typography>
            <Typography variant="body2" sx={{ mb: 2 }}>
              Delarna i tjänsten är märkta med en av fyra etiketter.
            </Typography>
            <Stack spacing={1.5}>
              {MARKNINGAR.map((m) => (
                <Stack key={m.etikett} direction={{ xs: "column", sm: "row" }} spacing={1.5} alignItems={{ sm: "center" }}>
                  <Chip label={m.etikett} size="small" sx={{ minWidth: 160 }} />
                  <Typography variant="body2">{m.text}</Typography>
                </Stack>
              ))}
            </Stack>
            {/* Bilden ligger i proxyn, som bara finns i utvecklingsmiljön */}
            {demo && (
              <Button variant="outlined" href="/losningsbild" target="_blank" rel="noopener" sx={{ mt: 2 }}>
                Se hela lösningsbilden (öppnas i ny flik)
              </Button>
            )}
          </Box>

          <NollstallDemodata />

          {/* demodata: start */}
          {demo && (
            <Box component="section" aria-labelledby="bakgrund">
              <Typography id="bakgrund" variant="h5" component="h2" gutterBottom>
                Bakgrund
              </Typography>
              <Typography variant="body2" sx={{ mb: 2, maxWidth: 680 }}>
                Tjänsten bygger vidare på sprinten om egen sotning, som räddningstjänsten och Sundsvalls kommun genomförde
                2–3 juni 2026. Där finns processen, deltagarna, besluten och restlistan från sprinten.
              </Typography>
              <Button variant="outlined" href="https://sprint-egen-sotning-app.lovable.app" target="_blank" rel="noopener">
                Om sprinten för egen sotning (öppnas i ny flik)
              </Button>
            </Box>
          )}
          {/* demodata: slut */}
        </Stack>
      </Container>
    </Box>
  );
}
