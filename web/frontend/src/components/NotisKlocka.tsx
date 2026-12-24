import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Badge, Box, Chip, Divider, IconButton, Menu, MenuItem, Typography } from "@mui/material";
import { Notifications } from "@mui/icons-material";
import { hamtaNotiser, kvitteraNotiser, type Notis } from "@/api/api-service";

/**
 * Notiser i sidhuvudet (Nytt i tjänsten). Handläggaren ser nya ärenden, tilldelningar, kompletteringar,
 * remissvar, kvalitetsgranskning och frister som närmar sig. Den sökande ser besked om sina ärenden.
 * Olästa visas först. Ett klick öppnar ärendet och kvitterar notiserna där.
 */
const datum = (s?: string) => (s ? new Date(s).toLocaleString("sv-SE", { dateStyle: "short", timeStyle: "short" }) : "");

export function NotisKlocka({ roll }: { roll: "admin" | "citizen" }) {
  const navigate = useNavigate();
  const [notiser, setNotiser] = useState<Notis[]>([]);
  const [ankare, setAnkare] = useState<HTMLElement | null>(null);

  async function hamta() {
    try {
      setNotiser(await hamtaNotiser(roll));
    } catch {
      /* notiserna är ett stöd, ett fel här ska inte störa sidan */
    }
  }

  useEffect(() => {
    hamta();
    const t = setInterval(hamta, 30000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roll]);

  const olasta = notiser.filter((n) => !n.acknowledged).length;

  async function oppna(n: Notis) {
    setAnkare(null);
    if (!n.errandId) return;
    if (!n.bevakning) await kvitteraNotiser(roll, n.errandId).catch(() => undefined);
    navigate(roll === "admin" ? `/admin/errands/${n.errandId}` : `/errands/${n.errandId}`);
    hamta();
  }

  return (
    <>
      <IconButton
        size="large"
        color="inherit"
        aria-label={olasta ? `Notiser, ${olasta} olästa` : "Notiser"}
        aria-haspopup="true"
        onClick={(e) => { setAnkare(e.currentTarget); hamta(); }}
      >
        <Badge badgeContent={olasta} color="error">
          <Notifications />
        </Badge>
      </IconButton>
      <Menu anchorEl={ankare} open={!!ankare} onClose={() => setAnkare(null)} slotProps={{ paper: { sx: { width: 380, maxHeight: 480 } } }}>
        <Box sx={{ px: 2, py: 1 }}>
          <Typography variant="subtitle1" component="h2" sx={{ fontWeight: 600 }}>Notiser</Typography>
        </Box>
        <Divider />
        {notiser.length === 0 && <MenuItem disabled>Inga notiser</MenuItem>}
        {notiser.slice(0, 30).map((n) => (
          <MenuItem key={n.id} onClick={() => oppna(n)} sx={{ whiteSpace: "normal", alignItems: "flex-start", gap: 1, opacity: n.acknowledged ? 0.65 : 1 }}>
            <Box sx={{ flex: 1 }}>
              <Typography variant="body2" sx={{ fontWeight: n.acknowledged ? 400 : 600 }}>{n.description}</Typography>
              <Typography variant="caption" color="text.secondary">
                {[n.errandNumber, n.errandTitle, n.bevakning ? null : datum(n.created)].filter(Boolean).join(" · ")}
              </Typography>
            </Box>
            {n.bevakning && <Chip size="small" color="warning" label="Bevakning" />}
          </MenuItem>
        ))}
      </Menu>
    </>
  );
}
