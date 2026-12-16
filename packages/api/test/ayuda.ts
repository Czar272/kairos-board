// Utilidades compartidas por las pruebas de la API (workerd). No es un archivo de pruebas.
//
// Fuente de verdad: .claude/disenos/h1-api.md (§2–§4 y §9) y h1-api-seguridad.md, que manda sobre el diseño.
// Convenciones del diseño §9: P = un proyecto de ejemplo, T = su token, S = spec/ejemplos/snapshot-summary.json.
//
// El manejador se importa de forma dinámica en cada petición: mientras src/ no exista, cada prueba falla por
// separado con «Cannot find module», que es la funcionalidad ausente.

import { env } from "cloudflare:workers";
import EJEMPLO_SUMMARY from "../../../spec/ejemplos/snapshot-summary.json" with { type: "json" };
import type { Env } from "../src/env.js";

/** APP_ORIGIN de las pruebas (diseño §1.2: «Pruebas (vitest) · dev · http://localhost:8787»). */
export const ORIGEN = "http://localhost:8787";
export const BASE = `${ORIGEN}/api/v1`;
/** Hora fija por defecto. */
export const AHORA = new Date("2026-12-16T18:00:00.000Z");
export const DIA_MS = 86_400_000;

export const DB = (env as unknown as { DB: D1Database }).DB;

/** Entorno de pruebas. Ids de GitHub ficticios (H1-7): nunca un id real. */
export function entorno(cambios: Partial<Env> = {}): Env {
  return {
    DB,
    APP_ORIGIN: ORIGEN,
    ENVIRONMENT: "dev",
    GITHUB_CLIENT_ID: "cliente-de-prueba",
    GITHUB_CLIENT_SECRET: "secreto-de-prueba",
    ALLOWED_GITHUB_IDS: "1",
    ...cambios,
  } as Env;
}

export interface OpcionesPeticion {
  method?: string;
  headers?: Record<string, string>;
  body?: BodyInit | null;
  env?: Partial<Env>;
  /** Reemplaza el entorno completo (para quitar DB, por ejemplo). */
  envCompleto?: Env;
  ahora?: Date | (() => Date);
  fetch?: typeof fetch;
}

/** Hace una petición al manejador con dependencias inyectadas (diseño §6.1: createHandler(deps)). */
export async function pedir(ruta: string, o: OpcionesPeticion = {}): Promise<Response> {
  const { createHandler } = await import("../src/index.js");
  const ahora = o.ahora ?? AHORA;
  const deps: Record<string, unknown> = {
    now: typeof ahora === "function" ? ahora : () => new Date(ahora.getTime()),
  };
  if (o.fetch) deps["fetch"] = o.fetch;
  const handler = createHandler(deps);
  const url = ruta.startsWith("http") ? ruta : `${BASE}${ruta}`;
  const init: RequestInit = { method: o.method ?? "GET", headers: o.headers ?? {} };
  if (o.body !== undefined && o.body !== null) init.body = o.body;
  if (o.body instanceof ReadableStream) (init as RequestInit & { duplex: string }).duplex = "half";
  return handler(new Request(url, init), o.envCompleto ?? entorno(o.env));
}

// --- Criptografía y valores aleatorios de las pruebas ---

export async function sha256Hex(texto: string): Promise<string> {
  const h = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto));
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Token con el formato de §3.2: kbt_ + base64url de 32 bytes = 47 caracteres. */
export function tokenAleatorio(): string {
  return "kbt_" + base64url(crypto.getRandomValues(new Uint8Array(32)));
}

const B32 = "abcdefghijklmnopqrstuvwxyz234567";
/** Id con el formato de §2.1: p_ + 16 caracteres de [a-z2-7]. */
export function idAleatorio(): string {
  const b = crypto.getRandomValues(new Uint8Array(16));
  return "p_" + [...b].map((x) => B32[x % 32]).join("");
}

export const TOKEN_RE = /^kbt_[A-Za-z0-9_-]{43}$/;
export const ID_RE = /^p_[a-z2-7]{16}$/;

// --- D1: preparar y leer datos directamente (diseño §9: «escribir rate_window_start y rate_count en D1») ---

export async function limpiar(): Promise<void> {
  await DB.batch([
    DB.prepare("DELETE FROM project_days"),
    DB.prepare("DELETE FROM projects"),
    DB.prepare("DELETE FROM sessions"),
    DB.prepare("DELETE FROM users"),
  ]);
}

export async function crearUsuario(githubId: number, login: string, ahora = AHORA): Promise<number> {
  const r = await DB.prepare(
    "INSERT INTO users (github_id, login, avatar_url, created_at, last_login_at) VALUES (?1, ?2, NULL, ?3, ?3) RETURNING id",
  )
    .bind(githubId, login, ahora.toISOString())
    .first<{ id: number }>();
  return r!.id;
}

/** Sesión insertada a mano (§3.3: D1 guarda sha256 hex del valor de la cookie). Devuelve la cabecera Cookie. */
export async function crearSesion(userId: number, creada = AHORA): Promise<{ cookie: string; valor: string; hash: string }> {
  const valor = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await sha256Hex(valor);
  const vence = new Date(creada.getTime() + 30 * DIA_MS);
  await DB.prepare("INSERT INTO sessions (id_hash, user_id, created_at, expires_at) VALUES (?1, ?2, ?3, ?4)")
    .bind(hash, userId, creada.toISOString(), vence.toISOString())
    .run();
  return { cookie: `kb_session=${valor}`, valor, hash };
}

/** Usuario con sesión: devuelve su id y la cabecera Cookie. */
export async function usuarioConSesion(githubId = 1, login = "demo"): Promise<{ userId: number; cookie: string }> {
  const userId = await crearUsuario(githubId, login);
  const { cookie } = await crearSesion(userId);
  return { userId, cookie };
}

/** Proyecto insertado a mano con un token conocido (token_hash = sha256 del token, §3.2). */
export async function crearProyecto(
  userId: number,
  o: { nombre?: string; id?: string; token?: string; creado?: Date } = {},
): Promise<{ id: string; token: string }> {
  const id = o.id ?? idAleatorio();
  const token = o.token ?? tokenAleatorio();
  const nombre = o.nombre ?? `Proyecto ${id.slice(2, 6)}`;
  const t = (o.creado ?? AHORA).toISOString();
  await DB.prepare(
    `INSERT INTO projects (id, user_id, name, name_key, token_hash, token_hint, token_created_at, created_at, updated_at)
     VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?7, ?7)`,
  )
    .bind(id, userId, nombre, nombre.trim().toLowerCase(), await sha256Hex(token), `kbt_${token.slice(4, 8)}…`, t)
    .run();
  return { id, token };
}

export interface FilaProyecto {
  id: string;
  user_id: number;
  name: string;
  token_hash: string;
  token_hint: string;
  latest_body: string | null;
  latest_hash: string | null;
  latest_received_at: string | null;
  last_seen_at: string | null;
  rate_window_start: string | null;
  rate_count: number;
  [k: string]: unknown;
}

export async function filaProyecto(id: string): Promise<FilaProyecto | null> {
  return DB.prepare("SELECT * FROM projects WHERE id = ?1").bind(id).first<FilaProyecto>();
}

export interface FilaDia { project_id: string; day: string; percent: number | null; weight_done: number; weight_total: number; received_at: string }

export async function diasDe(id: string): Promise<FilaDia[]> {
  return (await DB.prepare("SELECT * FROM project_days WHERE project_id = ?1 ORDER BY day").bind(id).all<FilaDia>()).results;
}

/** Vuelca todas las tablas como texto, para buscar secretos que no deben guardarse. */
export async function volcadoCompleto(): Promise<string> {
  const partes: string[] = [];
  for (const t of ["users", "sessions", "projects", "project_days"]) {
    partes.push(JSON.stringify((await DB.prepare(`SELECT * FROM ${t}`).all()).results));
  }
  return partes.join("\n");
}

// --- Snapshots ---

/** Copia profunda del ejemplo summary del spec (S). */
export function snapshotS(): any {
  return structuredClone(EJEMPLO_SUMMARY);
}

/** Cuerpo como lo envía el CLI: JSON con 2 espacios y salto final. */
export function cuerpo(snapshot: unknown = snapshotS()): string {
  return JSON.stringify(snapshot, null, 2) + "\n";
}

/** POST /snapshots con el token. */
export async function enviar(
  token: string | null,
  body: BodyInit | null,
  o: { headers?: Record<string, string>; ahora?: Date; projectId?: string; env?: Partial<Env> } = {},
): Promise<Response> {
  const headers: Record<string, string> = { "Content-Type": "application/json", ...(o.headers ?? {}) };
  if (token !== null) headers["Authorization"] = `Bearer ${token}`;
  if (o.projectId) headers["Kairos-Project"] = o.projectId;
  const opciones: OpcionesPeticion = { method: "POST", headers, body };
  if (o.ahora) opciones.ahora = o.ahora;
  if (o.env) opciones.env = o.env;
  return pedir("/snapshots", opciones);
}

/** Lee `{"error": {...}}` de una respuesta de error (§4.1). */
export async function errorDe(res: Response): Promise<{ code: string; message: string; details?: { path: string; message: string }[] }> {
  const j = (await res.json()) as { error: { code: string; message: string; details?: { path: string; message: string }[] } };
  return j.error;
}

/** Cabeceras comunes de §4.1 y H1-5. */
export function comprobarCabecerasJson(res: Response): void {
  if (res.headers.get("content-type") !== "application/json; charset=utf-8") {
    throw new Error(`Content-Type inesperado: ${res.headers.get("content-type")}`);
  }
  if (res.headers.get("cache-control") !== "no-store") throw new Error(`Cache-Control: ${res.headers.get("cache-control")}`);
  if (res.headers.get("x-content-type-options") !== "nosniff") throw new Error("falta X-Content-Type-Options: nosniff");
}

export function cabecerasAccessControl(res: Response): string[] {
  const nombres: string[] = [];
  res.headers.forEach((_v, k) => {
    if (k.toLowerCase().startsWith("access-control-")) nombres.push(k);
  });
  return nombres;
}

/** Cookies de Set-Cookie como mapa nombre → atributos completos. */
export function setCookies(res: Response): Map<string, string> {
  const m = new Map<string, string>();
  for (const c of res.headers.getSetCookie()) {
    const nombre = c.slice(0, c.indexOf("="));
    m.set(nombre, c);
  }
  return m;
}

export function valorCookie(setCookie: string): string {
  const primero = setCookie.split(";")[0]!;
  return primero.slice(primero.indexOf("=") + 1);
}

/** Atributos de una cookie en minúsculas, sin el par nombre=valor. */
export function atributos(setCookie: string): string[] {
  return setCookie
    .split(";")
    .slice(1)
    .map((a) => a.trim().toLowerCase());
}

// --- GitHub falso (diseño §3.4; nunca hay red real) ---

export interface LlamadaGitHub { url: string; method: string; headers: Headers; body: string }

export interface OpcionesGitHub {
  usuario?: { id: unknown; login: unknown; avatar_url?: unknown; email?: string; name?: string };
  /** Respuesta del intercambio del code. */
  token?: { status?: number; json?: unknown };
  /** Estado HTTP de /user. */
  estadoUsuario?: number;
  /** Si es true, cualquier llamada lanza un error de red. */
  sinRed?: boolean;
}

export function githubFalso(o: OpcionesGitHub = {}): { fetch: typeof fetch; llamadas: LlamadaGitHub[] } {
  const llamadas: LlamadaGitHub[] = [];
  const f = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
    const req = new Request(entrada as RequestInfo, init);
    const body = req.method === "GET" ? "" : await req.text();
    llamadas.push({ url: req.url, method: req.method, headers: req.headers, body });
    if (o.sinRed) throw new TypeError("fetch failed");
    const u = new URL(req.url);
    if (u.origin === "https://github.com" && u.pathname === "/login/oauth/access_token") {
      const json = o.token?.json ?? { access_token: "gho_tokenFalsoDeGitHub0000000000000000", token_type: "bearer", scope: "" };
      return Response.json(json, { status: o.token?.status ?? 200 });
    }
    if (u.origin === "https://api.github.com" && u.pathname === "/user") {
      const usuario = o.usuario ?? { id: 1, login: "demo", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" };
      return Response.json(usuario, { status: o.estadoUsuario ?? 200 });
    }
    return new Response("no encontrado", { status: 404 });
  }) as typeof fetch;
  return { fetch: f, llamadas };
}

/** Lee code_verifier del intercambio, venga como formulario, JSON o query. */
export function parametroDeIntercambio(l: LlamadaGitHub, nombre: string): string | null {
  const q = new URL(l.url).searchParams.get(nombre);
  if (q !== null) return q;
  try {
    const j = JSON.parse(l.body) as Record<string, unknown>;
    if (typeof j[nombre] === "string") return j[nombre] as string;
  } catch {
    // no es JSON
  }
  return new URLSearchParams(l.body).get(nombre);
}

/**
 * Inicia el login: GET /auth/github/login y devuelve la URL de GitHub, el state y la cookie kb_oauth.
 */
export async function iniciarLogin(
  o: { next?: string; env?: Partial<Env>; ahora?: Date } = {},
): Promise<{ res: Response; location: URL; state: string; cookieOauth: string }> {
  const ruta = "/auth/github/login" + (o.next !== undefined ? `?next=${encodeURIComponent(o.next)}` : "");
  const opciones: OpcionesPeticion = {};
  if (o.env) opciones.env = o.env;
  if (o.ahora) opciones.ahora = o.ahora;
  const res = await pedir(ruta, opciones);
  const location = new URL(res.headers.get("location") ?? "about:blank");
  const state = location.searchParams.get("state") ?? "";
  const nombre = o.env?.ENVIRONMENT && o.env.ENVIRONMENT !== "dev" ? "__Host-kb_oauth" : "kb_oauth";
  const sc = setCookies(res).get(nombre);
  const cookieOauth = sc ? `${nombre}=${valorCookie(sc)}` : "";
  return { res, location, state, cookieOauth };
}

/** Termina el login: GET /auth/github/callback con code y state. */
export async function callback(
  o: {
    state?: string;
    code?: string;
    cookie?: string;
    extraQuery?: string;
    github?: { fetch: typeof fetch };
    env?: Partial<Env>;
    ahora?: Date | (() => Date);
  },
): Promise<Response> {
  const q = new URLSearchParams();
  if (o.code !== undefined) q.set("code", o.code);
  if (o.state !== undefined) q.set("state", o.state);
  const query = q.toString() + (o.extraQuery ? (q.toString() ? "&" : "") + o.extraQuery : "");
  const opciones: OpcionesPeticion = { headers: o.cookie ? { Cookie: o.cookie } : {} };
  if (o.github) opciones.fetch = o.github.fetch;
  if (o.env) opciones.env = o.env;
  if (o.ahora) opciones.ahora = o.ahora;
  return pedir(`/auth/github/callback?${query}`, opciones);
}

/** Login completo con GitHub falso. Devuelve la respuesta del callback y la cookie de sesión (si hubo). */
export async function loginCompleto(
  o: { github?: OpcionesGitHub; env?: Partial<Env>; next?: string; ahora?: Date; cookieExtra?: string } = {},
): Promise<{ res: Response; cookieSesion: string | null; github: ReturnType<typeof githubFalso>; challenge: string }> {
  const ini = await iniciarLogin({ ...(o.next !== undefined ? { next: o.next } : {}), ...(o.env ? { env: o.env } : {}), ...(o.ahora ? { ahora: o.ahora } : {}) });
  const github = githubFalso(o.github);
  const cookie = [ini.cookieOauth, o.cookieExtra].filter(Boolean).join("; ");
  const res = await callback({
    state: ini.state,
    code: "codigo-de-prueba",
    cookie,
    github,
    ...(o.env ? { env: o.env } : {}),
    ...(o.ahora ? { ahora: o.ahora } : {}),
  });
  const nombre = o.env?.ENVIRONMENT && o.env.ENVIRONMENT !== "dev" ? "__Host-kb_session" : "kb_session";
  const sc = setCookies(res).get(nombre);
  const cookieSesion = sc && !/max-age=0\b/i.test(sc) ? `${nombre}=${valorCookie(sc)}` : null;
  return { res, cookieSesion, github, challenge: ini.location.searchParams.get("code_challenge") ?? "" };
}

/** Cabeceras de una mutación con sesión (§3.3: Origin + JSON). */
export function mutacion(cookie: string, extra: Record<string, string> = {}): Record<string, string> {
  return { Cookie: cookie, Origin: ORIGEN, "Content-Type": "application/json", ...extra };
}
