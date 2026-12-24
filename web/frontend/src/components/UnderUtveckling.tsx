import { Box, Typography } from "@mui/material";

/** Raden överst på alla sidor: tjänsten är under utveckling, förändras kontinuerligt och kan ibland vara trasig. */
export function UnderUtveckling() {
  return (
    <Box
      component="aside"
      aria-label="Under utveckling"
      sx={{ bgcolor: "#fff4e5", color: "#5f2b01", borderBottom: "1px solid #f0c48a", px: { xs: 2, sm: 3 }, py: 1 }}
    >
      <Typography variant="body2" align="center">
        <strong>Under utveckling.</strong> Tjänsten är inte bara en prototyp, utan byggs vidare på. Den förändras
        kontinuerligt och kan ibland vara trasig.
      </Typography>
    </Box>
  );
}
