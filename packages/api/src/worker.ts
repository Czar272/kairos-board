// Worker de desarrollo y pruebas (wrangler dev, vitest y la prueba E2E). Producción usa Pages Functions.
import type { Env } from "./env.js";
import { handler } from "./index.js";

export default {
  fetch: (req: Request, env: Env) => handler(req, env),
} satisfies ExportedHandler<Env>;
