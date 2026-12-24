import { Typography } from "@mui/material";

/** Förklarar varför en knapp är grå: vilka uppgifter som saknas. Visas bara när något saknas. */
export function Saknas({ lista }: { lista: (string | false | null | undefined)[] }) {
  const s = lista.filter(Boolean) as string[];
  if (s.length === 0) return null;
  return (
    <Typography variant="caption" color="text.secondary" role="status" sx={{ display: "block", mt: 0.5 }}>
      Saknas: {s.join(", ")}.
    </Typography>
  );
}
