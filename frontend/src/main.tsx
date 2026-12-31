import "@fontsource/public-sans/300.css";
import "@fontsource/public-sans/400.css";
import "@fontsource/public-sans/500.css";
import "@fontsource/public-sans/600.css";
import "@fontsource/public-sans/700.css";

import { CssBaseline, ThemeProvider } from "@mui/material";
import { createAsyncStoragePersister } from "@tanstack/query-async-storage-persister";
import { QueryClient } from "@tanstack/react-query";
import { PersistQueryClientProvider } from "@tanstack/react-query-persist-client";
import { del, get, set } from "idb-keyval";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { registerSW } from "virtual:pwa-register";
import App from "./App";
import { AuthProvider } from "./auth";
import { theme } from "./theme";

registerSW({ immediate: true });
// Ancien cache de l'API publique (servi avant mise à jour réseau) : remplacé par « api-public-v2 »
if (typeof caches !== "undefined") void caches.delete("api-public");

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 7 * 24 * 60 * 60_000, // conservé une semaine pour l'usage hors ligne
      retry: (n, err) => n < 2 && (err as { status?: number }).status !== 404,
      networkMode: "offlineFirst",
      refetchOnWindowFocus: false,
    },
  },
});

// Cache des requêtes publiques conservé dans IndexedDB : l'annuaire s'affiche aussitôt, même hors ligne.
const persister = createAsyncStoragePersister({
  storage: { getItem: (k) => get(k), setItem: (k, v) => set(k, v), removeItem: (k) => del(k) },
  key: "annalia-cache",
  throttleTime: 2000,
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 7 * 24 * 60 * 60_000,
        buster: "v1",
        dehydrateOptions: {
          // Seules les données publiques sont conservées : rien de l'espace d'administration.
          shouldDehydrateQuery: (q) => q.state.status === "success" && q.queryKey[0] === "public",
        },
      }}
    >
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <BrowserRouter>
          <AuthProvider>
            <App />
          </AuthProvider>
        </BrowserRouter>
      </ThemeProvider>
    </PersistQueryClientProvider>
  </StrictMode>,
);
