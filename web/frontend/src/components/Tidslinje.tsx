import { Divider, Paper, Stack, Typography } from "@mui/material";
import type { ErrandDetail } from "@/api/api-service";
import { statusLabel } from "@/components/ErrandStatusChip";

/**
 * Tidslinjen: vad som hänt i ärendet och, för handläggare, vem som gjorde det (punkt 20 och 21).
 * Samma tidslinje i alla ärendetyper. Den sökande ser bara sina egna händelser och statusbyten.
 */
const svTid = (d?: string) => (d ? new Date(d).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "");

export function Tidslinje({ data, roll, start }: { data: ErrandDetail; roll: "admin" | "citizen"; start: string }) {
  const admin = roll === "admin";
  const sokande = data.errand.reporterUserId ? "Sökande" : "Räddningstjänsten";
  const rader = [
    { at: data.errand.created, vem: sokande, text: start },
    ...data.statusHistory.map((h) => ({ at: h.changedAt, vem: (h as { changedBy?: string }).changedBy ?? "Systemet", text: `Status: ${statusLabel(h.toStatus)}` })),
    ...data.notes.map((n) => ({ at: n.created, vem: n.author ?? "", text: (n.body ?? "").split("\n")[0] })),
  ].filter((r) => r.text).sort((a, b) => (b.at ?? "").localeCompare(a.at ?? ""));
  return (
    <Paper sx={{ p: 3 }} component="section" aria-labelledby="tidslinje">
      <Typography id="tidslinje" variant="h6" component="h2">Tidslinje</Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 1 }}>{admin ? "Vad som har hänt i ärendet och vem som gjorde det, senaste först." : "Vad som har hänt i ärendet, senaste först."}</Typography>
      <Stack divider={<Divider flexItem />} spacing={1}>
        {rader.map((r, i) => (
          <Stack key={i} direction={{ xs: "column", sm: "row" }} spacing={{ sm: 2 }}>
            <Typography variant="body2" color="text.secondary" sx={{ minWidth: 130 }}>{svTid(r.at)}</Typography>
            {admin && <Typography variant="body2" sx={{ minWidth: 170, fontWeight: 600 }}>{r.vem}</Typography>}
            <Typography variant="body2">{r.text}</Typography>
          </Stack>
        ))}
      </Stack>
    </Paper>
  );
}
