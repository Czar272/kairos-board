// Aplica las migraciones de migrations/ a la D1 local antes de cada archivo de pruebas.
import { applyD1Migrations } from "cloudflare:test";
import { env } from "cloudflare:workers";

const entorno = env as unknown as { DB: D1Database; TEST_MIGRATIONS: Parameters<typeof applyD1Migrations>[1] };
await applyD1Migrations(entorno.DB, entorno.TEST_MIGRATIONS);
