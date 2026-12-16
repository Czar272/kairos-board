// Cookies de sesión y de OAuth (diseño h1-api.md §3.3 y §3.4; H1-4: fuera de dev siempre __Host- y Secure).
import type { Env } from "./env.js";

export function parseCookies(header: string | null): Map<string, string> {
  const m = new Map<string, string>();
  if (!header) return m;
  for (const parte of header.split(";")) {
    const i = parte.indexOf("=");
    if (i < 0) continue;
    const nombre = parte.slice(0, i).trim();
    if (nombre && !m.has(nombre)) m.set(nombre, parte.slice(i + 1).trim());
  }
  return m;
}

const esDev = (env: Env) => env.ENVIRONMENT === "dev";

export function sessionCookieName(env: Env): "__Host-kb_session" | "kb_session" {
  return esDev(env) ? "kb_session" : "__Host-kb_session";
}

export function oauthCookieName(env: Env): "__Host-kb_oauth" | "kb_oauth" {
  return esDev(env) ? "kb_oauth" : "__Host-kb_oauth";
}

export function setCookie(env: Env, name: string, value: string, maxAge: number): string {
  return `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${esDev(env) ? "" : "; Secure"}`;
}

export function clearCookie(env: Env, name: string): string {
  return setCookie(env, name, "", 0);
}
