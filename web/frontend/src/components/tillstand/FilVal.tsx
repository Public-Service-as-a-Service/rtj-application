import { Box, Button, IconButton, Stack, Typography } from "@mui/material";
import { AttachFile, Delete } from "@mui/icons-material";

/** Välj en eller flera filer att skicka med ett steg. Nya val läggs till; en fil med samma namn ersätts. */
export function FilVal({ filer, setFiler, etikett = "Bifoga filer", disabled }: { filer: File[]; setFiler: (f: File[]) => void; etikett?: string; disabled?: boolean }) {
  return (
    <Box>
      <Button size="small" variant="text" component="label" startIcon={<AttachFile />} disabled={disabled}>
        {etikett}
        <input
          hidden
          multiple
          type="file"
          onChange={(e) => {
            const nya = Array.from(e.target.files ?? []);
            setFiler([...filer.filter((f) => !nya.some((n) => n.name === f.name)), ...nya]);
            e.target.value = "";
          }}
        />
      </Button>
      {filer.length > 0 && (
        <Stack spacing={0.25} sx={{ ml: 1 }}>
          {filer.map((f) => (
            <Stack key={f.name} direction="row" alignItems="center" spacing={0.5}>
              <Typography variant="body2">{f.name}</Typography>
              <IconButton size="small" aria-label={`Ta bort ${f.name}`} onClick={() => setFiler(filer.filter((x) => x.name !== f.name))}>
                <Delete fontSize="small" />
              </IconButton>
            </Stack>
          ))}
        </Stack>
      )}
    </Box>
  );
}
