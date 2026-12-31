/// <reference types="vitest" />
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";
import { VitePWA } from "vite-plugin-pwa";

const API_TARGET = process.env.API_TARGET ?? "http://localhost:8000";
const JOUR = 24 * 60 * 60;

export default defineConfig({
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["favicon.svg"],
      manifest: {
        name: "Annalia — épreuves et corrigés",
        short_name: "Annalia",
        description: "Les épreuves et corrigés de votre université, même hors ligne.",
        lang: "fr",
        start_url: "/",
        display: "standalone",
        background_color: "#f5f5f9",
        theme_color: "#696cff",
        icons: [{ src: "/favicon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }],
      },
      workbox: {
        // Interface mise en cache à l'installation : l'application s'ouvre sans réseau
        globPatterns: ["**/*.{js,css,html,svg,woff2}"],
        navigateFallback: "/index.html",
        navigateFallbackDenylist: [/^\/api\//],
        cleanupOutdatedCaches: true,
        runtimeCaching: [
          {
            // Annuaire, référentiel, vitrine : toujours la version à jour du réseau ;
            // la copie en cache ne sert que hors ligne ou si le réseau tarde (4 s).
            // (L'affichage immédiat est assuré par le cache de React Query.)
            urlPattern: ({ url, request }) =>
              request.method === "GET" &&
              url.pathname.startsWith("/api/public/") &&
              !url.pathname.startsWith("/api/public/fichiers/") &&
              !url.pathname.startsWith("/api/public/medias/"),
            handler: "NetworkFirst",
            options: {
              cacheName: "api-public-v2",
              networkTimeoutSeconds: 4,
              expiration: { maxEntries: 300, maxAgeSeconds: 7 * JOUR },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Images des annonces et flyers : immuables (nouvel identifiant à chaque changement)
            urlPattern: ({ url }) => url.pathname.startsWith("/api/public/medias/"),
            handler: "CacheFirst",
            options: {
              cacheName: "medias",
              expiration: { maxEntries: 80, maxAgeSeconds: 7 * JOUR, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // PDF déjà consultés : disponibles hors ligne (taille et durée plafonnées)
            urlPattern: ({ url }) => url.pathname.startsWith("/api/public/fichiers/"),
            handler: "CacheFirst",
            options: {
              cacheName: "fichiers",
              expiration: { maxEntries: 60, maxAgeSeconds: 30 * JOUR, purgeOnQuotaError: true },
              cacheableResponse: { statuses: [200] },
              rangeRequests: true,
            },
          },
          {
            // Propositions et signalements envoyés hors ligne : renvoyés au retour du réseau
            urlPattern: ({ url }) =>
              url.pathname.startsWith("/api/public/propositions/") || url.pathname === "/api/public/signalements",
            method: "POST",
            handler: "NetworkOnly",
            options: { backgroundSync: { name: "envois-hors-ligne", options: { maxRetentionTime: 24 * 60 } } },
          },
        ],
      },
    }),
  ],
  build: {
    rollupOptions: {
      output: {
        // Bibliothèques séparées du code applicatif : elles restent en cache entre deux déploiements.
        manualChunks: {
          react: ["react", "react-dom", "react-router-dom"],
          mui: ["@mui/material", "@emotion/react", "@emotion/styled"],
          query: ["@tanstack/react-query", "@tanstack/react-query-persist-client", "@tanstack/query-async-storage-persister", "idb-keyval"],
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: { "/api": { target: API_TARGET, changeOrigin: true } },
  },
  test: { environment: "jsdom" },
});
