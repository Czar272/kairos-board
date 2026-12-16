// Rutas de login, logout y dev-login (diseño h1-api.md §3.3–§3.5; H1-4, H1-8 y H1-10).
import { checkOrigin, sessionHashFromRequest } from "../auth.js";
import { clearCookie, oauthCookieName, parseCookies, sessionCookieName, setCookie } from "../cookies.js";
import { base64url, base64urlDecode, sha256Hex, timingSafeEqual } from "../crypto.js";
import { createSession, deleteSession, upsertUser } from "../db.js";
import { errorResponse, notFound } from "../errors.js";
import { SECRET_RE, newSecret } from "../ids.js";
import { OAUTH_TTL_SECONDS, SESSION_TTL_SECONDS } from "../limits.js";
import { authorizeUrl, exchangeCode, fetchGitHubUser, isAllowed, pkceChallenge, safeNext } from "../oauth.js";
import { hasExactKeys, readJsonBody, type Ctx } from "../router.js";

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** dev-login solo existe en dev y en un host local (§3.4, D18). */
export function devLoginVisible(ctx: Ctx): boolean {
  return ctx.env.ENVIRONMENT === "dev" && LOCAL_HOSTS.has(ctx.url.hostname);
}

export async function login(ctx: Ctx): Promise<Response> {
  const { env, deps, url } = ctx;
  if (env.ENVIRONMENT === "preview") return notFound();
  const state = newSecret(deps);
  const verifier = newSecret(deps);
  const next = safeNext(url.searchParams.get("next"));
  const valor = `${state}.${verifier}.${base64url(new TextEncoder().encode(next))}`;
  const headers = new Headers({ Location: authorizeUrl(env, state, await pkceChallenge(verifier)), "Referrer-Policy": "no-referrer" });
  headers.append("Set-Cookie", setCookie(env, oauthCookieName(env), valor, OAUTH_TTL_SECONDS));
  return new Response(null, { status: 302, headers });
}

type LoginError = "github_denied" | "state_mismatch" | "github_error" | "not_invited";

function decodeNext(parte: string): string {
  const bytes = base64urlDecode(parte);
  if (!bytes) return "/";
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return "/";
  }
}

export async function callback(ctx: Ctx): Promise<Response> {
  const { env, deps, url, req } = ctx;
  if (env.ENVIRONMENT === "preview") return notFound();
  const headers = new Headers({ "Referrer-Policy": "no-referrer" });
  headers.append("Set-Cookie", clearCookie(env, oauthCookieName(env)));
  const ir = (destino: string) => {
    headers.set("Location", destino);
    return new Response(null, { status: 302, headers });
  };
  const fallo = (e: LoginError) => ir(`/?login_error=${e}`);

  const q = url.searchParams;
  if (q.has("error")) return fallo(q.get("error") === "access_denied" ? "github_denied" : "github_error");

  const partes = (parseCookies(req.headers.get("Cookie")).get(oauthCookieName(env)) ?? "").split(".");
  const [state, verifier, nextCodificado] = partes;
  const stateRecibido = q.get("state") ?? "";
  if (
    partes.length !== 3 ||
    !state ||
    !verifier ||
    nextCodificado === undefined ||
    !SECRET_RE.test(state) ||
    !SECRET_RE.test(verifier) ||
    !timingSafeEqual(state, stateRecibido)
  ) {
    return fallo("state_mismatch");
  }
  const code = q.get("code");
  if (!code) return fallo("github_error");

  const intercambio = await exchangeCode(env, deps, code, verifier);
  if (!intercambio.ok) return fallo("github_error");
  const gh = await fetchGitHubUser(deps, intercambio.accessToken);
  // El access token de GitHub se descarta aquí: no se guarda (D5).
  if (!gh.ok) return fallo("github_error");
  if (!isAllowed(env, gh.user.id)) return fallo("not_invited");

  const now = deps.now();
  const user = await upsertUser(env.DB, gh.user, now.toISOString());
  const sesion = newSecret(deps);
  await createSession(env.DB, user.id, await sha256Hex(sesion), now, await sessionHashFromRequest(req, env));
  headers.append("Set-Cookie", setCookie(env, sessionCookieName(env), sesion, SESSION_TTL_SECONDS));
  // H1-10: el next de la cookie se vuelve a filtrar.
  return ir(safeNext(decodeNext(nextCodificado)));
}

export async function logout(ctx: Ctx): Promise<Response> {
  const { env, req } = ctx;
  const origen = checkOrigin(req, env);
  if (origen) return origen;
  const hash = await sessionHashFromRequest(req, env);
  if (hash) await deleteSession(env.DB, hash);
  return new Response(null, { status: 204, headers: { "Set-Cookie": clearCookie(env, sessionCookieName(env)) } });
}

export async function devLogin(ctx: Ctx): Promise<Response> {
  const { env, deps, req } = ctx;
  const origen = checkOrigin(req, env);
  if (origen) return origen;
  const cuerpo = await readJsonBody(ctx);
  if (!cuerpo.ok) return cuerpo.res;
  const v = cuerpo.value;
  if (
    !hasExactKeys(v, ["github_id", "login"]) ||
    typeof v["github_id"] !== "number" ||
    !Number.isSafeInteger(v["github_id"]) ||
    v["github_id"] <= 0 ||
    typeof v["login"] !== "string" ||
    v["login"].length < 1 ||
    v["login"].length > 100
  ) {
    return errorResponse(422, "invalid_body", "El cuerpo solo admite «github_id» (entero) y «login» (texto).");
  }
  const now = deps.now();
  const user = await upsertUser(env.DB, { id: v["github_id"], login: v["login"], avatar_url: null }, now.toISOString());
  const sesion = newSecret(deps);
  await createSession(env.DB, user.id, await sha256Hex(sesion), now, await sessionHashFromRequest(req, env));
  return new Response(null, { status: 204, headers: { "Set-Cookie": setCookie(env, sessionCookieName(env), sesion, SESSION_TTL_SECONDS) } });
}
