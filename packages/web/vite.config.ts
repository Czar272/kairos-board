// Configuración de Vite de la web (diseño h1-web.md §9.1; h1-web-seguridad.md B6).
// Dos entradas: la app (index.html) y el service worker (src/sw/sw.ts → /sw.js, sin hash ni imports).
import { fileURLToPath } from "node:url";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

const raiz = (ruta: string) => fileURLToPath(new URL(ruta, import.meta.url));

// Cambia en cada despliegue para que el navegador actualice sw.js y se limpien las cachés viejas. El build corre
// en GitHub Actions (wrangler pages deploy), así que el commit sale de GITHUB_SHA.
const idDeBuild = (process.env.GITHUB_SHA ?? "").slice(0, 12) || Date.now().toString(36);

export default defineConfig({
  plugins: [react()],
  define: { __BUILD_ID__: JSON.stringify(idDeBuild) },
  build: {
    outDir: "dist",
    // Sin data: en el bundle: la CSP (img-src) los bloquearía.
    assetsInlineLimit: 0,
    sourcemap: false,
    rolldownOptions: {
      input: { main: raiz("./index.html"), sw: raiz("./src/sw/sw.ts") },
      output: {
        entryFileNames: (chunk) => (chunk.name === "sw" ? "sw.js" : "assets/[name]-[hash].js"),
      },
    },
  },
  server: {
    // Solo localhost: nunca exponer el servidor de desarrollo (ni /@fs/) a la red local. Para el teléfono, preview:pages.
    host: "localhost",
    port: 5173,
    strictPort: true,
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.dev.vars", "**/credentials.json", "**/.wrangler/**"],
    },
    // changeOrigin: false conserva Origin y Host, que la API compara con APP_ORIGIN.
    proxy: { "/api": { target: "http://127.0.0.1:8787", changeOrigin: false } },
  },
});
