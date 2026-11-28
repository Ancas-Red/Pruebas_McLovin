import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "strip-same-origin-crossorigin-for-ngrok",
      transformIndexHtml(html) {
        // Quitar `crossorigin` en scripts/CSS del mismo origen para que navegadores estrictos
        // (Edge/Safari/móvil) envíen siempre la cookie `abuse_interstitial` de ngrok al cargar JS/CSS.
        return html.replace(/ crossorigin(?=[\s>])/g, "");
      },
    },
  ],
  base: "/",
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: "http://localhost:8000",
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: "dist",
    chunkSizeWarningLimit: 1200,
  },
});
