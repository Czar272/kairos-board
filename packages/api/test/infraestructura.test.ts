// Comprueba que la D1 de pruebas tiene el esquema del diseño (h1-api.md §2.1). No depende de src/.
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";

const db = (env as unknown as { DB: D1Database }).DB;

describe("infraestructura de pruebas", () => {
  it("la D1 local tiene las cuatro tablas del diseño", async () => {
    const r = await db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name IN ('users','sessions','projects','project_days') ORDER BY name")
      .all<{ name: string }>();
    expect(r.results.map((f) => f.name)).toEqual(["project_days", "projects", "sessions", "users"]);
  });

  it("D1 aplica las claves foráneas (un proyecto sin usuario se rechaza)", async () => {
    await expect(
      db
        .prepare(
          "INSERT INTO projects (id, user_id, name, name_key, token_hash, token_hint, token_created_at, created_at, updated_at) VALUES ('p_aaaaaaaaaaaaaaaa', 999, 'x', 'x', 'h', 'kbt_x…', 't', 't', 't')",
        )
        .run(),
    ).rejects.toThrow();
  });
});
