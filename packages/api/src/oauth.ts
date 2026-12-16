// Login con GitHub (OAuth App con PKCE) — funciones puras y llamadas a GitHub (diseño h1-api.md §3.4 y §3.5).
import { base64url, sha256Bytes } from "./crypto.js";
import type { Deps } from "./deps.js";
import type { Env } from "./env.js";

export const AUTHORIZE_URL = "https://github.com/login/oauth/authorize";
export const TOKEN_URL = "https://github.com/login/oauth/access_token";
export const USER_URL = "https://api.github.com/user";
const AVATAR_PREFIX = "https://avatars.githubusercontent.com/";
const GITHUB_TIMEOUT_MS = 10_000;

/** Ruta interna segura para volver tras el login; si no lo es, «/». */
export function safeNext(next: string | null): string {
  if (typeof next !== "string") return "/";
  if (!next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.startsWith("/api/")) return "/";
  if (/[\s\p{Cc}]/u.test(next) || next.length > 200) return "/";
  return next;
}

/** "" = nadie; "*" = todos; si no, lista de ids numéricos separados por comas (comparación por entero exacto, H1-7). */
export function isAllowed(env: Env, githubId: number): boolean {
  const lista = (env.ALLOWED_GITHUB_IDS ?? "").trim();
  if (lista === "*") return true;
  if (lista === "" || !Number.isSafeInteger(githubId)) return false;
  return lista.split(",").some((x) => {
    const t = x.trim();
    return /^\d{1,15}$/.test(t) && Number(t) === githubId;
  });
}

export async function pkceChallenge(verifier: string): Promise<string> {
  return base64url(await sha256Bytes(verifier));
}

export function redirectUri(env: Env): string {
  return `${env.APP_ORIGIN}/api/v1/auth/github/callback`;
}

/** Sin parámetro scope: solo información pública (C3). */
export function authorizeUrl(env: Env, state: string, challenge: string): string {
  const u = new URL(AUTHORIZE_URL);
  u.searchParams.set("client_id", env.GITHUB_CLIENT_ID);
  u.searchParams.set("redirect_uri", redirectUri(env));
  u.searchParams.set("state", state);
  u.searchParams.set("code_challenge", challenge);
  u.searchParams.set("code_challenge_method", "S256");
  return u.toString();
}

export async function exchangeCode(
  env: Env,
  deps: Deps,
  code: string,
  verifier: string,
): Promise<{ ok: true; accessToken: string } | { ok: false }> {
  try {
    const res = await deps.fetch(TOKEN_URL, {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/x-www-form-urlencoded", "User-Agent": "kairos-board" },
      body: new URLSearchParams({
        client_id: env.GITHUB_CLIENT_ID,
        client_secret: env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri(env),
        code_verifier: verifier,
      }).toString(),
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    if (res.status !== 200) return { ok: false };
    const j = (await res.json()) as Record<string, unknown> | null;
    const token = j?.["access_token"];
    return typeof token === "string" && token.length > 0 ? { ok: true, accessToken: token } : { ok: false };
  } catch {
    return { ok: false };
  }
}

export async function fetchGitHubUser(
  deps: Deps,
  accessToken: string,
): Promise<{ ok: true; user: { id: number; login: string; avatar_url: string | null } } | { ok: false }> {
  try {
    const res = await deps.fetch(USER_URL, {
      headers: { Authorization: `Bearer ${accessToken}`, Accept: "application/vnd.github+json", "User-Agent": "kairos-board" },
      signal: AbortSignal.timeout(GITHUB_TIMEOUT_MS),
    });
    if (res.status !== 200) return { ok: false };
    const j = (await res.json()) as Record<string, unknown> | null;
    const id = j?.["id"];
    const login = j?.["login"];
    if (typeof id !== "number" || !Number.isSafeInteger(id) || id <= 0) return { ok: false };
    if (typeof login !== "string" || login.length < 1 || login.length > 100) return { ok: false };
    const avatar = j?.["avatar_url"];
    // H1-5: solo avatares de GitHub por https.
    const avatar_url = typeof avatar === "string" && avatar.startsWith(AVATAR_PREFIX) && avatar.length <= 500 ? avatar : null;
    return { ok: true, user: { id, login, avatar_url } };
  } catch {
    return { ok: false };
  }
}
