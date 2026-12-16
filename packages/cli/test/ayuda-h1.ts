// Utilidades de las pruebas de H1 del CLI (link, push y hook). No es un archivo de pruebas.
//
// Fuente de verdad: .claude/disenos/h1-api.md §5 y §6.2 y h1-api-seguridad.md (manda sobre el diseño).
// Solo datos de ejemplo: ids y tokens ficticios; nunca hay red real salvo servidores locales en 127.0.0.1.

import { execFileSync } from "node:child_process";
import { chmod, mkdir, writeFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { dirname, join } from "node:path";
import type { Deps } from "../src/main.js";
import type { GitRunner } from "../src/io.js";
import { realGit } from "../src/io.js";
import { AHORA, carpetaTemporal, escribir, gitFalso, type Resultado } from "./ayuda.js";

export const ID = "p_abcdefghijklmnop";
export const ID_B = "p_bbbbbbbbbbbbbbbb";
/** Tokens ficticios con el formato de §3.2: kbt_ + 43 caracteres base64url. */
export const TOKEN = "kbt_" + "A1b2C3d4E5".repeat(4) + "xyz";
export const TOKEN_ENV = "kbt_" + "Z9y8X7w6V5".repeat(4) + "uvw";
export const SERVIDOR = "https://kairos-board.pages.dev/api";
export const ORIGEN = "https://kairos-board.pages.dev";
export const RUTA_CRED_REL = join(".config", "kairos", "credentials.json");

/** ROADMAP simple: «Demo», 1 de 2 casillas = 50 %. */
export const SIMPLE = "---\nproyecto: Demo\n---\n## H0 — Base\n- [x] Hecha\n- [ ] Pendiente\n";

// --- Servidor falso (fetch inyectado) ---

export interface PeticionFalsa {
  url: string;
  method: string;
  headers: Headers;
  body: string;
  init: RequestInit;
}

export function fetchFalso(
  responder: (p: PeticionFalsa) => Response | Promise<Response> = () => creado(),
): { fetch: typeof fetch; peticiones: PeticionFalsa[] } {
  const peticiones: PeticionFalsa[] = [];
  const f = (async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const body = typeof init.body === "string" ? init.body : init.body == null ? "" : String(init.body);
    const p: PeticionFalsa = { url, method: init.method ?? "GET", headers: new Headers(init.headers), body, init };
    peticiones.push(p);
    return responder(p);
  }) as typeof fetch;
  return { fetch: f, peticiones };
}

export const creado = () =>
  Response.json({ status: "created", project_id: ID, received_at: "2026-12-16T16:00:00.000Z" }, { status: 201 });
export const sinCambios = () =>
  Response.json({ status: "unchanged", project_id: ID, received_at: "2026-12-16T16:00:00.000Z" }, { status: 200 });
export const errorJson = (status: number, code: string, message: string, extra: Record<string, unknown> = {}, headers: HeadersInit = {}) =>
  new Response(JSON.stringify({ error: { code, message, ...extra } }), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...Object.fromEntries(new Headers(headers)) },
  });

/** Error de red como lo produce el fetch de Node (undici): TypeError("fetch failed") con `cause.code`. */
export function errorDeRed(code: string): TypeError {
  return new TypeError("fetch failed", { cause: Object.assign(new Error(`connect ${code} 127.0.0.1:9`), { code }) });
}

/** Tiempo agotado como lo produce AbortSignal.timeout en fetch. */
export function errorDeTiempo(): DOMException {
  return new DOMException("The operation was aborted due to timeout", "TimeoutError");
}

// --- Entrada estándar falsa ---

export interface StdinFalso {
  isTTY: boolean;
  readAll(maxBytes: number): Promise<string>;
  readSecret(prompt: string): Promise<string | null>;
  prompts: string[];
}

export function stdinTexto(texto: string): StdinFalso {
  const prompts: string[] = [];
  return {
    isTTY: false,
    prompts,
    readAll: async (max) => Buffer.from(texto, "utf8").subarray(0, max).toString("utf8"),
    readSecret: async (prompt) => {
      prompts.push(prompt);
      return texto;
    },
  };
}

export function stdinTty(respuesta: string | null): StdinFalso {
  const prompts: string[] = [];
  return {
    isTTY: true,
    prompts,
    readAll: async () => {
      throw new Error("con TTY no se lee stdin entero");
    },
    readSecret: async (prompt) => {
      prompts.push(prompt);
      return respuesta;
    },
  };
}

// --- Ejecutar main con las dependencias de H1 ---

export interface OpcionesH1 {
  home: string;
  fetch?: typeof fetch;
  env?: Record<string, string | undefined>;
  stdin?: StdinFalso;
  now?: Date;
  git?: GitRunner;
  platform?: NodeJS.Platform;
}

export async function ejecutarH1(argv: string[], cwd: string, o: OpcionesH1): Promise<Resultado & { fetchLlamado: number }> {
  const { main } = await import("../src/main.js");
  let stdout = "";
  let stderr = "";
  let llamadas = 0;
  const fetchBase = o.fetch ?? fetchFalso().fetch;
  const deps = {
    cwd,
    now: () => new Date((o.now ?? AHORA).getTime()),
    stdout: (s: string) => {
      stdout += s;
    },
    stderr: (s: string) => {
      stderr += s;
    },
    git: o.git ?? gitFalso().run,
    env: { HOME: o.home, ...(o.env ?? {}) },
    fetch: ((...a: Parameters<typeof fetch>) => {
      llamadas++;
      return fetchBase(...a);
    }) as typeof fetch,
    platform: o.platform ?? process.platform,
    homedir: () => o.home,
    stdin: o.stdin ?? stdinTexto(""),
  } as unknown as Deps;
  const code = await main(argv, deps);
  return { code, stdout, stderr, fetchLlamado: llamadas };
}

// --- Carpetas: HOME con credenciales y proyecto vinculado ---

export async function homeTemporal(): Promise<string> {
  return carpetaTemporal("home");
}

export function rutaCredenciales(home: string): string {
  return join(home, RUTA_CRED_REL);
}

/** Escribe credentials.json (§5.3) con modo 0600 y carpeta 0700, salvo que se pida otro. */
export async function guardarCredenciales(
  home: string,
  tokens: Record<string, string>,
  o: { modo?: number; modoCarpeta?: number; texto?: string } = {},
): Promise<string> {
  const ruta = rutaCredenciales(home);
  await mkdir(dirname(ruta), { recursive: true, mode: 0o700 });
  await chmod(dirname(ruta), o.modoCarpeta ?? 0o700);
  await writeFile(ruta, o.texto ?? JSON.stringify({ version: 1, tokens }, null, 2) + "\n", { mode: o.modo ?? 0o600 });
  await chmod(ruta, o.modo ?? 0o600);
  return ruta;
}

/** Proyecto con ROADMAP y kairos.json; por defecto vinculado a ID y sin server. */
export async function proyecto(
  config: Record<string, unknown> | null = { version: 1, project_id: ID },
  archivos: Record<string, string> = { "ROADMAP.md": SIMPLE },
  nombre = "mi-proyecto",
): Promise<string> {
  const dir = await carpetaTemporal(nombre);
  const todo = { ...archivos };
  if (config !== null) todo["kairos.json"] = JSON.stringify(config, null, 2) + "\n";
  await escribir(dir, todo);
  return dir;
}

/** Proyecto vinculado y HOME con el token de ORIGEN#ID. */
export async function vinculado(
  config: Record<string, unknown> = { version: 1, project_id: ID },
  archivos?: Record<string, string>,
): Promise<{ dir: string; home: string }> {
  const dir = await proyecto(config, archivos);
  const home = await homeTemporal();
  await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN });
  return { dir, home };
}

// --- Git real en carpetas temporales (para hook y rebase) ---

/** Entorno de git aislado: HOME temporal y sin la configuración del sistema ni del usuario. */
export function entornoGit(home: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    PATH: process.env["PATH"] ?? "/usr/bin:/bin",
    HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Demo",
    GIT_AUTHOR_EMAIL: "demo@ejemplo.invalid",
    GIT_COMMITTER_NAME: "Demo",
    GIT_COMMITTER_EMAIL: "demo@ejemplo.invalid",
    ...extra,
  };
}

export function git(args: string[], cwd: string, home: string, extra: Record<string, string> = {}): string {
  return execFileSync("git", args, { cwd, env: entornoGit(home, extra), encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

/** Repo git real con un HOME vacío (sin core.hooksPath global del usuario). */
export async function repo(nombre = "repo"): Promise<{ dir: string; home: string }> {
  const dir = await carpetaTemporal(nombre);
  const home = await homeTemporal();
  await writeFile(join(home, ".gitconfig"), "");
  git(["init", "-q"], dir, home);
  git(["config", "commit.gpgsign", "false"], dir, home);
  return { dir, home };
}

/** GitRunner real de H0 con el HOME aislado. */
export function gitReal(home: string): GitRunner {
  return realGit({ PATH: process.env["PATH"] ?? "/usr/bin:/bin", HOME: home, GIT_CONFIG_NOSYSTEM: "1" });
}

// --- Servidores locales reales (U14, G20) ---

export async function escuchar(manejador: Parameters<typeof createServer>[1]): Promise<{ server: Server; puerto: number; cerrar: () => Promise<void> }> {
  const server = createServer(manejador);
  await new Promise<void>((ok) => server.listen(0, "127.0.0.1", ok));
  const puerto = (server.address() as AddressInfo).port;
  return {
    server,
    puerto,
    cerrar: () => new Promise<void>((ok) => server.close(() => ok())),
  };
}

/** Un puerto de 127.0.0.1 donde nadie escucha. */
export async function puertoCerrado(): Promise<number> {
  const s = await escuchar((_q, r) => r.end());
  await s.cerrar();
  return s.puerto;
}

// --- Bloque del hook (§5.6) ---

export const INICIO = "# >>> kairos-board >>>";
export const FIN = "# <<< kairos-board <<<";

/** Bloque exacto de §5.6 para las dirs dadas (ya ordenadas), con salto final. */
export function bloque(dirs: string[]): string {
  const lineas = dirs.map((d) => (d === "." ? "    kairos push --hook || true" : `    kairos push --hook --dir '${d}' || true`));
  return [
    INICIO,
    "# Lo instaló «kairos hook install»; quítalo con «kairos hook uninstall». Nunca bloquea el commit.",
    'if [ "${KAIROS_SKIP_HOOK:-}" != "1" ]; then',
    "  if command -v kairos >/dev/null 2>&1; then",
    ...lineas,
    "  else",
    '    echo "Aviso: no se encontró «kairos» en el PATH; el avance no se envió." >&2',
    "  fi",
    "fi",
    FIN,
  ].join("\n") + "\n";
}

