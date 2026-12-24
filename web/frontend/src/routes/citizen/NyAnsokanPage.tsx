import { useNavigate } from "react-router-dom";
import { Box, Button, Card, CardActions, CardContent, Stack, Typography } from "@mui/material";
import { apiService } from "@/api/api-service";
import { useAuth } from "@/auth/AuthContext";
import { Wrapper } from "@/components/Wrapper";

/** Ny ansökan: den sökande väljer vilken ansökan det gäller. Alla ärendetyper som går att söka finns här. */
const ANSOKNINGAR = [
  {
    rubrik: "Egen sotning",
    text: "Medgivande att själv sota eldstäder på din fastighet. Du behöver en brandskyddskontroll och ett utbildningsintyg.",
    till: "/errand/new",
    knapp: "Ansök om egen sotning",
  },
  {
    rubrik: "Tillstånd för explosiv vara",
    text: "För företag som förvarar, använder, handlar med eller överför explosiva varor, till exempel sprängämnen eller pyrotekniska artiklar.",
    till: "/tillstand/explosiv-vara/ny",
    knapp: "Ansök om tillstånd",
  },
  {
    rubrik: "Tillstånd för brandfarlig vara",
    text: "För företag som hanterar brandfarliga gaser och vätskor över de mängder som kräver tillstånd, till exempel en drivmedelsstation.",
    till: "/tillstand/brandfarlig-vara/ny",
    knapp: "Ansök om tillstånd",
  },
];

export function NyAnsokanPage() {
  const navigate = useNavigate();
  const { user, clear } = useAuth();
  async function logout() {
    await apiService.post("/citizen/logout");
    clear();
    navigate("/", { replace: true });
  }
  return (
    <Wrapper title="Räddningstjänsten Medelpad - Ny ansökan" logout={logout} color="primary" user={user} showNav navType="citizen">
      <Stack spacing={2}>
        <Box>
          <Typography variant="h4" component="h1" gutterBottom>Ny ansökan</Typography>
          <Typography variant="body1">Välj vad du vill ansöka om.</Typography>
        </Box>
        <Box sx={{ display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "1fr 1fr 1fr" } }}>
          {ANSOKNINGAR.map((a) => (
            <Card key={a.till} variant="outlined" sx={{ display: "flex", flexDirection: "column" }}>
              <CardContent sx={{ flex: 1 }}>
                <Typography variant="h6" component="h2" gutterBottom>{a.rubrik}</Typography>
                <Typography variant="body2">{a.text}</Typography>
              </CardContent>
              <CardActions sx={{ p: 2, pt: 0 }}>
                <Button variant="contained" onClick={() => navigate(a.till)}>{a.knapp}</Button>
              </CardActions>
            </Card>
          ))}
        </Box>
      </Stack>
    </Wrapper>
  );
}
