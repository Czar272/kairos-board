// Credenciales: sesión por cookie, Origin en mutaciones y token de proyecto (diseño h1-api.md §3.1–§3.3).
import { clearCookie, parseCookies, sessionCookieName } from "./cookies.js";
import { sha256Hex, timingSafeEqual } from "./crypto.js";
import { findSessionUser, projectByTokenHash, type SessionUser } from "./db.js";
import type { Deps } from "./deps.js";
import type { Env } from "./env.js";
import { errorResponse } from "./errors.js";
import { PROJECT_TOKEN_RE, SECRET_RE } from "./ids.js";

export type { SessionUser } from "./db.js";

/** Hash de la cookie de sesión que llega, si tiene el formato correcto. */
export async function sessionHashFromRequest(req: Request, env: Env): Promise<string | null> {
  const valor = parseCookies(req.headers.get("Cookie")).get(sessionCookieName(env));
  return valor && SECRET_RE.test(valor) ? sha256Hex(valor) : null;
}

export async function requireSession(
  req: Request,
  env: Env,
  deps: Deps,
): Promise<{ ok: true; user: SessionUser; sessionHash: string } | { ok: false; res: Response }> {
  const nombre = sessionCookieName(env);
  const llego = parseCookies(req.headers.get("Cookie")).has(nombre);
  const hash = await sessionHashFromRequest(req, env);
  const user = hash ? await findSessionUser(env.DB, hash, deps.now().toISOString()) : null;
  if (user && hash) return { ok: true, user, sessionHash: hash };
  // Una cookie vencida o inválida se borra (L16).
  const headers: HeadersInit = llego ? { "Set-Cookie": clearCookie(env, nombre) } : {};
  return { ok: false, res: errorResponse(401, "no_session", "Inicia sesión con GitHub para continuar.", { headers }) };
}

/** CSRF: toda mutación exige Origin igual a APP_ORIGIN (§3.3, H1-4). */
export function checkOrigin(req: Request, env: Env): Response | null {
  const origin = req.headers.get("Origin");
  if (origin !== null && origin === env.APP_ORIGIN) return null;
  return errorResponse(403, "bad_origin", "La petición no viene del tablero.");
}

/** 401 del token de proyecto (también si el proyecto se borra durante el push, R2). */
export function unauthorized(): Response {
  return errorResponse(401, "unauthorized", "Falta el token del proyecto o no es válido.", {
    headers: { "WWW-Authenticate": "Bearer" },
  });
}

/** Bearer de proyecto: formato, sha256 y búsqueda por el índice UNIQUE; comparación final en tiempo constante. */
export async function requireProjectToken(
  req: Request,
  env: Env,
): Promise<{ ok: true; projectId: string } | { ok: false; res: Response }> {
  const m = /^Bearer +(\S+)$/i.exec(req.headers.get("Authorization") ?? "");
  const token = m?.[1];
  if (!token || !PROJECT_TOKEN_RE.test(token)) return { ok: false, res: unauthorized() };
  const hash = await sha256Hex(token);
  const fila = await projectByTokenHash(env.DB, hash);
  if (!fila || !timingSafeEqual(fila.token_hash, hash)) return { ok: false, res: unauthorized() };
  return { ok: true, projectId: fila.id };
}
