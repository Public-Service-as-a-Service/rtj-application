import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { Alert, Box, Chip, Paper, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from "@mui/material";
import { hamtaOrganisation } from "@/api/api-service";
import { apiErrorMessage } from "@/utils/apiError";
import { AdminRam } from "./AdminRam";

/** Organisationsvy: bolagsdata, roller och anläggningar, nuvarande och tidigare (specifikationen). */
export function OrganisationPage() {
  const { idnr } = useParams();
  const navigate = useNavigate();
  const [o, setO] = useState<Awaited<ReturnType<typeof hamtaOrganisation>> | null>(null);
  const [fel, setFel] = useState<string | null>(null);
  useEffect(() => { hamtaOrganisation(idnr!).then(setO).catch((e) => setFel(apiErrorMessage(e, "Organisationen kunde inte hämtas."))); }, [idnr]);
  return (
    <AdminRam titel="Organisation">
      <>
      {fel && <Alert severity="error">{fel}</Alert>}
      {o && (
        <Stack spacing={2}>
          <Paper sx={{ p: 3 }}>
            <Typography variant="overline" component="p">Organisation · {o.idnr}</Typography>
            <Typography variant="h4" component="h1" gutterBottom>{o.namn}</Typography>
            {o.bolag ? (
              <Box>
                <Typography variant="body2">{o.bolag.form}{o.bolag.sniText ? ` · ${o.bolag.sniText}` : ""}</Typography>
                <Typography variant="body2">{o.bolag.address}</Typography>
                <Chip size="small" label="Bolagsdata simulerad i demon" sx={{ mt: 1 }} />
              </Box>
            ) : <Typography variant="body2" color="text.secondary">Ingen bolagsdata hittades.</Typography>}
          </Paper>
          <Paper sx={{ overflowX: "auto" }}>
            <Table size="small">
              <caption style={{ captionSide: "top", textAlign: "left", padding: "12px 16px" }}>Anläggningar där organisationen är part</caption>
              <TableHead><TableRow>{["Anläggning", "Typ", "Kommun", "Roller"].map((h) => <TableCell key={h} scope="col">{h}</TableCell>)}</TableRow></TableHead>
              <TableBody>
                {o.anlaggningar.map((a) => (
                  <TableRow key={a.id} hover sx={{ cursor: "pointer" }} onClick={() => navigate(`/admin/anlaggningar/${a.id}`)}>
                    <TableCell>{a.namn}<Typography variant="caption" sx={{ display: "block" }} color="text.secondary">{a.id}</Typography></TableCell>
                    <TableCell>{a.typ}</TableCell>
                    <TableCell>{a.kommun}</TableCell>
                    <TableCell>
                      <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
                        {a.roller.map((r, i) => <Chip key={i} size="small" variant={r.lage === "NUVARANDE" ? "filled" : "outlined"} label={`${r.roll}${r.lage === "TIDIGARE" ? " (tidigare)" : r.lage === "KOMMANDE" ? " (kommande)" : ""}`} />)}
                      </Stack>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Paper>
        </Stack>
      )}
      </>
    </AdminRam>
  );
}
