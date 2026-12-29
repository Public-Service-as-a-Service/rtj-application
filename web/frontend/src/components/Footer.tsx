import { Box, Typography } from "@mui/material";
import { CONTENT_MAX_WIDTH } from "@/theme";
import { Logotyp } from "@/forbund/Logotyp";
import { useForbund } from "@/forbund/ForbundContext";

/**
 * Brand footer (in the spirit of sverigesraddningstjanster.se): deep-maroon bar
 * with a thin red accent line on top, the alert symbol and "Räddningstjänsten".
 * Rendered by Wrapper, so it only appears on logged-in pages.
 */
export function Footer({ offsetLeft = 0 }: { offsetLeft?: number }) {
  const { namn } = useForbund();
  return (
    <Box
      component='footer'
      sx={{
        bgcolor: "#520000",
        color: "#ffffff",
        borderTop: "4px solid",
        borderColor: "primary.main",
        // Shift the inner content right by the sidebar width so it lines up with
        // the page content; the bar itself stays full-width.
        pl: { md: `${offsetLeft}px` },
        transition: "padding-left .2s",
      }}
    >
      <Box
        sx={{
          maxWidth: CONTENT_MAX_WIDTH,
          mx: "auto",
          px: { xs: 2, sm: 3 },
          py: 4,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          flexWrap: "wrap",
          gap: 2,
        }}
      >
        <Box sx={{ display: "flex", alignItems: "center", gap: 2 }}>
          <Logotyp storlek={48} />
          <Typography variant='h6' sx={{ fontWeight: 700, letterSpacing: 0.5 }}>
            Räddningstjänsten
          </Typography>
        </Box>
        <Typography variant='body2' sx={{ opacity: 0.8 }}>
          © {new Date().getFullYear()} {namn}
        </Typography>
      </Box>
    </Box>
  );
}
