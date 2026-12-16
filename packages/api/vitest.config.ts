// Pruebas de la API (diseño h1-api.md §7).
// - Proyecto «workers»: corre dentro de workerd con @cloudflare/vitest-plugin y una D1 local de Miniflare.
//   La configuración es explícita (sin wrangler.jsonc ni .dev.vars) para que no dependa de la máquina.
//   Las pruebas importan createHandler de src/index.ts e inyectan reloj y fetch de GitHub falsos.
// - Proyecto «node»: comprobaciones sobre archivos del repo (validador generado y configuración de despliegue).
import { join } from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

const aqui = import.meta.dirname;

export default defineConfig({
  test: {
    projects: [
      {
        plugins: [
          cloudflareTest(async () => ({
            remoteBindings: false,
            miniflare: {
              compatibilityDate: "2026-12-01",
              d1Databases: ["DB"],
              bindings: { TEST_MIGRATIONS: await readD1Migrations(join(aqui, "migrations")) },
            },
          })),
        ],
        test: {
          name: "workers",
          include: ["test/*.test.ts"],
          setupFiles: ["./test/aplicar-migraciones.ts"],
        },
      },
      {
        test: {
          name: "node",
          include: ["test/node/*.test.ts"],
          environment: "node",
        },
      },
    ],
  },
});
