// Prueba E2E (diseño h1-api.md §7 y caso E1): corre en Node, levanta la API con wrangler y usa el CLI real.
// No entra en «pnpm test»; se corre con «pnpm --filter @kairos-board/api test:e2e».
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["test/e2e/*.test.ts"],
    environment: "node",
    testTimeout: 60_000,
    hookTimeout: 60_000,
  },
});
