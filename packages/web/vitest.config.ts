// Pruebas de la web (diseño h1-web.md §10 y §11).
// Cuatro proyectos de Vitest:
// - «logica»: funciones puras de src/logica, reductor, preferencias, cliente con fetch falso y estrategia del SW (Node).
// - «componentes»: render con Testing Library en happy-dom (jsdom 31 no corre en Node 22.19).
// - «estatico»: búsquedas en src/, CSS, _headers, _routes.json y contraste (Node).
// - «build»: prueba de humo que construye el bundle con Vite a una carpeta temporal (Node).
// Todas corren con TZ = America/Guatemala (UTC−6, sin horario de verano) para que las fechas locales sean fijas.
import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

process.env.TZ = "America/Guatemala";

export default defineConfig({
  plugins: [react()],
  test: {
    env: { TZ: "America/Guatemala" },
    projects: [
      {
        extends: true,
        test: { name: "logica", environment: "node", include: ["test/logica/**/*.test.ts"] },
      },
      {
        extends: true,
        test: {
          name: "componentes",
          environment: "happy-dom",
          include: ["test/componentes/**/*.test.tsx"],
          setupFiles: ["./test/componentes/preparar.ts"],
        },
      },
      {
        extends: true,
        test: { name: "estatico", environment: "node", include: ["test/estatico/**/*.test.ts"] },
      },
      {
        extends: true,
        test: { name: "build", environment: "node", include: ["test/build/**/*.test.ts"], testTimeout: 60_000 },
      },
    ],
  },
});
