import React from "react";
import ReactDOM from "react-dom/client";
import { ThemeProvider, CssBaseline } from "@mui/material";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { theme } from "@/theme";
import App from "@/App";
import { ForbundProvider } from "@/forbund/ForbundContext";
import { retryBackoff, retryUpstream } from "@/utils/apiError";

// Mulish (free fallback for the brand's Protipo), latin subset only.
import "@fontsource/mulish/latin-400.css";
import "@fontsource/mulish/latin-600.css";
import "@fontsource/mulish/latin-700.css";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true, // refresh data when the tab regains focus
      staleTime: 10_000,
      // Retry only transient upstream outages (502/503/504/network), not 4xx.
      retry: retryUpstream,
      retryDelay: retryBackoff,
    },
  },
});

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <ForbundProvider>
          <App />
        </ForbundProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>,
);
