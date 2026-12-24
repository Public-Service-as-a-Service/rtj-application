import { Box, Button, IconButton, MenuItem, Stack, TextField } from "@mui/material";
import { Delete } from "@mui/icons-material";
import type { AnmaldPerson } from "@/api/api-service";

/**
 * Anmälda personer: roll, namn och personnummer. Varje rad som lagts till måste vara ifylld,
 * och personnumret ska ha 10 eller 12 siffror.
 */
export const giltigtPnr = (s: string) => /^(\d{2})?\d{6}[-+]?\d{4}$/.test(s.trim());
export const personerKlara = (lista: AnmaldPerson[]) => lista.length > 0 && lista.every((p) => p.namn.trim() && giltigtPnr(p.pnr));

export function PersonRader({ personer, setPersoner, flera, lasRoll }: { personer: AnmaldPerson[]; setPersoner: (p: AnmaldPerson[]) => void; flera: boolean; lasRoll?: boolean }) {
  const andra = (i: number, x: Partial<AnmaldPerson>) => setPersoner(personer.map((p, j) => (j === i ? { ...p, ...x } : p)));
  return (
    <Stack spacing={1.5}>
      {personer.map((p, i) => {
        const pnrFel = !!p.pnr.trim() && !giltigtPnr(p.pnr);
        return (
          <Stack key={i} direction={{ xs: "column", sm: "row" }} spacing={1} alignItems={{ sm: "flex-start" }}>
            <TextField select size="small" label="Roll" value={p.roll} sx={{ minWidth: 200 }} disabled={lasRoll} onChange={(e) => andra(i, { roll: e.target.value })}>
              <MenuItem value="RESPONSIBLE_PERSON">Föreståndare</MenuItem>
              <MenuItem value="PARTICIPANT">Deltagare</MenuItem>
              <MenuItem value="SIGNIFICANT_INFLUENCE">Person med betydande inflytande</MenuItem>
            </TextField>
            <TextField size="small" required label="Namn" value={p.namn} onChange={(e) => andra(i, { namn: e.target.value })} />
            <TextField size="small" required label="Personnummer" placeholder="ÅÅÅÅMMDD-NNNN" value={p.pnr} onChange={(e) => andra(i, { pnr: e.target.value })}
              error={pnrFel} helperText={pnrFel ? "10 eller 12 siffror" : " "} />
            {personer.length > 1 && (
              <IconButton aria-label={`Ta bort person ${i + 1}`} onClick={() => setPersoner(personer.filter((_, j) => j !== i))}><Delete /></IconButton>
            )}
          </Stack>
        );
      })}
      {flera && <Box><Button size="small" onClick={() => setPersoner([...personer, { roll: "PARTICIPANT", namn: "", pnr: "" }])}>Lägg till person</Button></Box>}
    </Stack>
  );
}
