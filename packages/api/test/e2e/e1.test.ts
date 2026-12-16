// E1 (diseño h1-api.md §7 y §9.7, C8): API levantada con wrangler y D1 local; dev-login; crear proyecto;
// `kairos link` (stdin); `kairos push` con `now` fijo. latest_body en D1 debe ser, byte a byte, el stdout de
// `kairos status --dry-run` con el mismo `now`, y el board lo devuelve en projects[0].snapshot.
//
// Decisión del tester: el diseño menciona `unstable_startWorker`, pero wrangler 4.175 lo marca como obsoleto y
// recomienda `createTestHarness` (developers.cloudflare.com/workers/wrangler/api, consultado el 2026-12-16).
// La prueba usa createTestHarness con el mismo wrangler.jsonc.
//
// Se corre con «pnpm --filter @kairos-board/api test:e2e» (construye el CLI antes).
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestHarness } from "wrangler";

const API = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const CLI_MAIN = join(API, "..", "cli", "dist", "main.js");
const APP_ORIGIN = "http://localhost:8787";
const AHORA = new Date("2026-12-16T16:00:00Z");
const ROADMAP = "---\nproyecto: Demo E2E\n---\n## H0 — Base [límite 2027-01-31]\n- [x] Hecha\n- [ ] Pendiente (peso 3)\n";

const harness = createTestHarness({
  root: API,
  workers: [
    {
      configPath: "./wrangler.jsonc",
      vars: { APP_ORIGIN, ENVIRONMENT: "dev", GITHUB_CLIENT_ID: "cliente-de-prueba", ALLOWED_GITHUB_IDS: "" },
      secrets: { GITHUB_CLIENT_SECRET: "secreto-de-prueba" },
    },
  ],
});

let base: URL;
const temporales: string[] = [];

beforeAll(async () => {
  ({ url: base } = await harness.listen());
  await harness.getWorker().applyD1Migrations("DB" as never);
});

afterAll(async () => {
  await harness.close();
  for (const d of temporales) await rm(d, { recursive: true, force: true });
});

async function temporal(nombre: string): Promise<string> {
  const d = await mkdtemp(join(tmpdir(), `kairos-e2e-${nombre}-`));
  temporales.push(d);
  return d;
}

async function correrCli(argv: string[], cwd: string, home: string, stdinTexto = "") {
  const { main } = (await import(CLI_MAIN)) as { main: (a: string[], d: unknown) => Promise<number> };
  let stdout = "";
  let stderr = "";
  const code = await main(argv, {
    cwd,
    now: () => new Date(AHORA.getTime()),
    stdout: (s: string) => (stdout += s),
    stderr: (s: string) => (stderr += s),
    git: async () => null,
    env: { HOME: home },
    fetch: globalThis.fetch,
    platform: process.platform,
    homedir: () => home,
    stdin: {
      isTTY: false,
      readAll: async () => stdinTexto,
      readSecret: async () => null,
    },
  });
  return { code, stdout, stderr };
}

describe("E1: CLI → API → D1 → board (C8)", () => {
  it("latest_body === status --dry-run y el board lo devuelve", async () => {
    process.env.TZ = "America/Mexico_City";
    // 1. dev-login (dev + localhost + Origin = APP_ORIGIN, H1-8)
    const login = await fetch(new URL("/api/v1/auth/dev-login", base), {
      method: "POST",
      headers: { Origin: APP_ORIGIN, "Content-Type": "application/json" },
      body: JSON.stringify({ github_id: 1, login: "demo" }),
    });
    expect(login.status).toBe(204);
    const sc = login.headers.getSetCookie().find((c) => c.startsWith("kb_session="))!;
    const cookie = sc.split(";")[0]!;

    // 2. crear proyecto
    const creado = await fetch(new URL("/api/v1/projects", base), {
      method: "POST",
      headers: { Origin: APP_ORIGIN, "Content-Type": "application/json", Cookie: cookie },
      body: JSON.stringify({ name: "Demo E2E" }),
    });
    expect(creado.status).toBe(201);
    const { token, project } = (await creado.json()) as { token: string; project: { id: string } };

    // 3. kairos link (stdin) contra el servidor local
    const dir = await temporal("proyecto");
    const home = await temporal("home");
    await writeFile(join(dir, "kairos.json"), '{"version":1}\n');
    await writeFile(join(dir, "ROADMAP.md"), ROADMAP);
    const server = new URL("/api", base).href.replace(/\/$/, "");
    const link = await correrCli(["link", project.id, "--server", server], dir, home, `${token}\n`);
    expect(link.code, link.stderr).toBe(0);

    // 4. kairos push y kairos status --dry-run con el mismo now
    const push = await correrCli(["push"], dir, home);
    expect(push.code, push.stderr).toBe(0);
    const status = await correrCli(["status", "--dry-run"], dir, home);
    expect(status.code, status.stderr).toBe(0);

    // 5. latest_body en D1, byte a byte
    const env = (await harness.getWorker().getEnv()) as unknown as { DB: { prepare(q: string): any } };
    const fila = (await env.DB.prepare("SELECT latest_body FROM projects WHERE id = ?1").bind(project.id).first()) as {
      latest_body: string;
    };
    expect(fila.latest_body).toBe(status.stdout);

    // 6. el board lo devuelve
    const board = await fetch(new URL("/api/v1/board", base), { headers: { Cookie: cookie } });
    const j = (await board.json()) as { projects: { snapshot: unknown }[] };
    expect(j.projects[0]!.snapshot).toEqual(JSON.parse(status.stdout));
  });
});
