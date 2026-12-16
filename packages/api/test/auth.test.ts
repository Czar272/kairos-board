// Sesión y login con GitHub (diseño h1-api.md §3.3–§3.5 y casos L1–L22 de §9.2), con GitHub simulado.
// Aplica h1-api-seguridad.md: H1-4 (ENVIRONMENT falla cerrado), H1-5 (avatar), H1-7 (lista de ids),
// H1-8/L23 (dev-login exige Origin) y H1-10 (safeNext sobre la cookie y sesión previa borrada).
import { beforeEach, describe, expect, it } from "vitest";
import {
  AHORA,
  DB,
  DIA_MS,
  ORIGEN,
  atributos,
  base64url,
  callback,
  comprobarCabecerasJson,
  crearSesion,
  crearUsuario,
  errorDe,
  githubFalso,
  iniciarLogin,
  limpiar,
  loginCompleto,
  parametroDeIntercambio,
  pedir,
  setCookies,
  sha256Hex,
  valorCookie,
  volcadoCompleto,
} from "./ayuda.js";

beforeEach(limpiar);

/** Ruta y query de un Location, resuelto contra APP_ORIGIN (puede venir relativo o absoluto). */
function destino(res: Response): string {
  const u = new URL(res.headers.get("location") ?? "", ORIGEN + "/");
  expect(u.origin).toBe(ORIGEN);
  return u.pathname + u.search;
}

async function cuenta(tabla: "users" | "sessions"): Promise<number> {
  return (await DB.prepare(`SELECT COUNT(*) AS n FROM ${tabla}`).first<{ n: number }>())!.n;
}

async function boardCon(cookie: string, env = {}): Promise<Response> {
  return pedir("/board", { headers: { Cookie: cookie }, env });
}

describe("L1–L4: inicio del login y PKCE (§3.4)", () => {
  it("L1: GET /auth/github/login → 302 a GitHub sin scope, con PKCE S256 y cookie kb_oauth de 10 min", async () => {
    const { res, location, state, cookieOauth } = await iniciarLogin();
    expect(res.status).toBe(302);
    expect(location.origin + location.pathname).toBe("https://github.com/login/oauth/authorize");
    const q = location.searchParams;
    expect(q.has("scope")).toBe(false);
    expect(q.get("client_id")).toBe("cliente-de-prueba");
    expect(q.get("redirect_uri")).toBe(`${ORIGEN}/api/v1/auth/github/callback`);
    expect(q.get("code_challenge_method")).toBe("S256");
    expect(q.get("code_challenge")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(state).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const sc = setCookies(res).get("kb_oauth");
    expect(sc, "falta Set-Cookie kb_oauth").toBeDefined();
    const a = atributos(sc!);
    expect(a).toContain("httponly");
    expect(a).toContain("samesite=lax");
    expect(a).toContain("max-age=600");
    expect(a).toContain("path=/");
    expect(a).not.toContain("secure"); // dev: sin Secure (§3.3)
    // §3.4 paso 3: valor = state.verifier.base64url(next)
    const partes = valorCookie(sc!).split(".");
    expect(partes).toHaveLength(3);
    expect(partes[0]).toBe(state);
    expect(cookieOauth.startsWith("kb_oauth=")).toBe(true);
  });

  it("L2: callback correcto con id permitido → 302 a /, cookie de sesión de 30 días y 1 usuario sin el token de GitHub", async () => {
    const { res, cookieSesion } = await loginCompleto();
    expect(res.status).toBe(302);
    expect(destino(res)).toBe("/");
    const sc = setCookies(res).get("kb_session");
    expect(sc).toBeDefined();
    const a = atributos(sc!);
    for (const x of ["httponly", "samesite=lax", "path=/", "max-age=2592000"]) expect(a).toContain(x);
    expect(a).not.toContain("secure");
    expect(cookieSesion).not.toBeNull();
    const usuarios = (await DB.prepare("SELECT github_id, login, avatar_url FROM users").all()).results;
    expect(usuarios).toEqual([{ github_id: 1, login: "demo", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4" }]);
    // La sesión se guarda como sha256 del valor de la cookie y vence a los 30 días exactos.
    const valor = valorCookie(sc!);
    const s = await DB.prepare("SELECT created_at, expires_at FROM sessions WHERE id_hash = ?1").bind(await sha256Hex(valor)).first();
    expect(s).toEqual({ created_at: AHORA.toISOString(), expires_at: new Date(AHORA.getTime() + 30 * DIA_MS).toISOString() });
    const volcado = await volcadoCompleto();
    expect(volcado).not.toContain("gho_");
    expect(volcado).not.toContain(valor); // la cookie en claro tampoco
  });

  it("L3: con ENVIRONMENT=production la cookie es __Host-kb_session con Secure", async () => {
    const env = { ENVIRONMENT: "production" as const, APP_ORIGIN: "https://tablero.example" };
    const ini = await iniciarLogin({ env });
    const oauth = setCookies(ini.res).get("__Host-kb_oauth");
    expect(oauth, "falta __Host-kb_oauth").toBeDefined();
    expect(atributos(oauth!)).toContain("secure");
    expect(ini.location.searchParams.get("redirect_uri")).toBe("https://tablero.example/api/v1/auth/github/callback");
    const res = await callback({ state: ini.state, code: "c", cookie: ini.cookieOauth, github: githubFalso(), env });
    expect(res.status).toBe(302);
    const sc = setCookies(res).get("__Host-kb_session");
    expect(sc, "falta __Host-kb_session").toBeDefined();
    const a = atributos(sc!);
    for (const x of ["secure", "httponly", "samesite=lax", "path=/"]) expect(a).toContain(x);
    expect(setCookies(res).has("kb_session")).toBe(false);
  });

  it("L4: el code_verifier enviado a GitHub cumple base64url(sha256(verifier)) === code_challenge", async () => {
    const { github, challenge } = await loginCompleto();
    const intercambio = github.llamadas.find((l) => l.url.startsWith("https://github.com/login/oauth/access_token"));
    expect(intercambio, "no se llamó al intercambio del code").toBeDefined();
    expect(intercambio!.method).toBe("POST");
    expect(intercambio!.headers.get("accept")).toContain("application/json");
    const verifier = parametroDeIntercambio(intercambio!, "code_verifier");
    expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
    const h = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier!)));
    expect(base64url(h)).toBe(challenge);
    expect(parametroDeIntercambio(intercambio!, "client_id")).toBe("cliente-de-prueba");
    expect(parametroDeIntercambio(intercambio!, "client_secret")).toBe("secreto-de-prueba");
    expect(parametroDeIntercambio(intercambio!, "code")).toBe("codigo-de-prueba");
    expect(parametroDeIntercambio(intercambio!, "redirect_uri")).toBe(`${ORIGEN}/api/v1/auth/github/callback`);
    const usuario = github.llamadas.find((l) => l.url === "https://api.github.com/user");
    expect(usuario, "no se pidió /user").toBeDefined();
    expect(usuario!.headers.get("authorization")).toBe("Bearer gho_tokenFalsoDeGitHub0000000000000000");
    expect(usuario!.headers.get("accept")).toBe("application/vnd.github+json");
    expect(usuario!.headers.get("user-agent")).toBe("kairos-board");
  });
});

describe("L5–L11: fallos del callback (§3.4)", () => {
  it("L5: state distinto → 302 /?login_error=state_mismatch; sin sesión ni llamadas a GitHub", async () => {
    const ini = await iniciarLogin();
    const github = githubFalso();
    const res = await callback({ state: "x".repeat(43), code: "c", cookie: ini.cookieOauth, github });
    expect(res.status).toBe(302);
    expect(destino(res)).toBe("/?login_error=state_mismatch");
    expect(await cuenta("sessions")).toBe(0);
    expect(github.llamadas).toHaveLength(0);
  });

  it("L6: sin cookie kb_oauth → 302 state_mismatch", async () => {
    const ini = await iniciarLogin();
    const res = await callback({ state: ini.state, code: "c", github: githubFalso() });
    expect(destino(res)).toBe("/?login_error=state_mismatch");
  });

  it("cookie kb_oauth con formato inválido → 302 state_mismatch", async () => {
    const ini = await iniciarLogin();
    const res = await callback({ state: ini.state, code: "c", cookie: `kb_oauth=${ini.state}`, github: githubFalso() });
    expect(destino(res)).toBe("/?login_error=state_mismatch");
  });

  it("L7: error=access_denied → 302 github_denied", async () => {
    const ini = await iniciarLogin();
    const res = await callback({ extraQuery: `error=access_denied&state=${ini.state}`, cookie: ini.cookieOauth, github: githubFalso() });
    expect(res.status).toBe(302);
    expect(destino(res)).toBe("/?login_error=github_denied");
  });

  it("L8: GitHub responde {error: bad_verification_code} → 302 github_error", async () => {
    const { res } = await loginCompleto({ github: { token: { json: { error: "bad_verification_code" } } } });
    expect(destino(res)).toBe("/?login_error=github_error");
    expect(await cuenta("users")).toBe(0);
  });

  it("el intercambio con HTTP distinto de 200 → 302 github_error", async () => {
    const { res } = await loginCompleto({ github: { token: { status: 502, json: { access_token: "gho_x" } } } });
    expect(destino(res)).toBe("/?login_error=github_error");
  });

  it("L9: /user responde 500 → 302 github_error", async () => {
    const { res } = await loginCompleto({ github: { estadoUsuario: 500 } });
    expect(destino(res)).toBe("/?login_error=github_error");
  });

  it("L9: fallo de red con GitHub → 302 github_error, sin detalles en el Location", async () => {
    const { res } = await loginCompleto({ github: { sinRed: true } });
    expect(res.status).toBe(302);
    expect(destino(res)).toBe("/?login_error=github_error");
  });

  it("/user con id no entero → 302 github_error", async () => {
    const { res } = await loginCompleto({ github: { usuario: { id: "1", login: "demo" } } });
    expect(destino(res)).toBe("/?login_error=github_error");
  });

  it("L10: ALLOWED_GITHUB_IDS vacío → 302 not_invited y sin fila en users", async () => {
    const { res, cookieSesion } = await loginCompleto({ env: { ALLOWED_GITHUB_IDS: "" } });
    expect(destino(res)).toBe("/?login_error=not_invited");
    expect(cookieSesion).toBeNull();
    expect(await cuenta("users")).toBe(0);
  });

  it("L11: ALLOWED_GITHUB_IDS=* → sesión creada", async () => {
    const { res, cookieSesion } = await loginCompleto({ env: { ALLOWED_GITHUB_IDS: "*" }, github: { usuario: { id: 987654, login: "cualquiera" } } });
    expect(destino(res)).toBe("/");
    expect(cookieSesion).not.toBeNull();
    expect(await cuenta("sessions")).toBe(1);
  });

  it("H1-7: con \"12\" el id 1 no entra (comparación por entero exacto)", async () => {
    const { res } = await loginCompleto({ env: { ALLOWED_GITHUB_IDS: "12" } });
    expect(destino(res)).toBe("/?login_error=not_invited");
  });

  it("H1-7: con \"1, 2\" el id 2 sí entra", async () => {
    const { res, cookieSesion } = await loginCompleto({ env: { ALLOWED_GITHUB_IDS: "1, 2" }, github: { usuario: { id: 2, login: "dos" } } });
    expect(destino(res)).toBe("/");
    expect(cookieSesion).not.toBeNull();
  });
});

describe("L12–L15: next, usuarios y sesiones", () => {
  it("L12: login?next=//evil.example → tras el callback, 302 a /", async () => {
    const { res } = await loginCompleto({ next: "//evil.example" });
    expect(destino(res)).toBe("/");
  });

  it("L13: login?next=/proyecto/p_abcdefghijklmnop → 302 a esa ruta", async () => {
    const { res } = await loginCompleto({ next: "/proyecto/p_abcdefghijklmnop" });
    expect(destino(res)).toBe("/proyecto/p_abcdefghijklmnop");
  });

  it("H1-10: un next inseguro metido a mano en la cookie kb_oauth se vuelve a filtrar con safeNext → 302 a /", async () => {
    const state = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
    const next = base64url(new TextEncoder().encode("//evil.example"));
    const res = await callback({ state, code: "c", cookie: `kb_oauth=${state}.${verifier}.${next}`, github: githubFalso() });
    expect(res.status).toBe(302);
    expect(destino(res)).toBe("/");
  });

  it("H1-10: un login exitoso borra la fila de la sesión previa que llega en la cookie", async () => {
    const userId = await crearUsuario(1, "demo");
    const previa = await crearSesion(userId);
    const { cookieSesion } = await loginCompleto({ cookieExtra: previa.cookie });
    expect(cookieSesion).not.toBeNull();
    const fila = await DB.prepare("SELECT id_hash FROM sessions WHERE id_hash = ?1").bind(previa.hash).first();
    expect(fila).toBeNull();
    expect(await cuenta("sessions")).toBe(1);
  });

  it("L14: segundo login del mismo github_id con otro login → 1 fila con login actualizado", async () => {
    await loginCompleto();
    await loginCompleto({ github: { usuario: { id: 1, login: "demo-renombrado" } }, ahora: new Date(AHORA.getTime() + 60_000) });
    const filas = (await DB.prepare("SELECT github_id, login FROM users").all()).results;
    expect(filas).toEqual([{ github_id: 1, login: "demo-renombrado" }]);
  });

  it("H1-5 y §3.4: solo se guardan github_id, login y avatar; nunca correo ni nombre", async () => {
    await loginCompleto({
      github: { usuario: { id: 1, login: "demo", avatar_url: "https://avatars.githubusercontent.com/u/1?v=4", email: "demo@correo.example", name: "Nombre Demo" } },
    });
    const volcado = await volcadoCompleto();
    expect(volcado).not.toContain("demo@correo.example");
    expect(volcado).not.toContain("Nombre Demo");
  });

  it.each([
    ["dominio ajeno", "https://evil.example/a.png"],
    ["http en vez de https", "http://avatars.githubusercontent.com/u/1?v=4"],
    ["prefijo engañoso", "https://avatars.githubusercontent.com.evil.example/u/1"],
    ["no es texto", 42],
  ])("H1-5: avatar_url con %s se guarda como null", async (_n, avatar) => {
    await loginCompleto({ github: { usuario: { id: 1, login: "demo", avatar_url: avatar } } });
    const u = await DB.prepare("SELECT avatar_url FROM users").first<{ avatar_url: string | null }>();
    expect(u!.avatar_url).toBeNull();
  });

  it("L15: el 11.º login del mismo usuario deja 10 sesiones; la más vieja ya no sirve", async () => {
    const cookies: string[] = [];
    for (let i = 0; i < 11; i++) {
      const { cookieSesion } = await loginCompleto({ ahora: new Date(AHORA.getTime() + i * 60_000) });
      expect(cookieSesion, `login ${i + 1}`).not.toBeNull();
      cookies.push(cookieSesion!);
    }
    expect(await cuenta("sessions")).toBe(10);
    const despues = new Date(AHORA.getTime() + 20 * 60_000);
    expect((await pedir("/board", { headers: { Cookie: cookies[0]! }, ahora: despues })).status).toBe(401);
    expect((await pedir("/board", { headers: { Cookie: cookies[1]! }, ahora: despues })).status).toBe(200);
    expect((await pedir("/board", { headers: { Cookie: cookies[10]! }, ahora: despues })).status).toBe(200);
  });

  it("al iniciar sesión se borran las sesiones vencidas de todos los usuarios", async () => {
    const otro = await crearUsuario(77, "otro");
    await crearSesion(otro, new Date(AHORA.getTime() - 31 * DIA_MS));
    await loginCompleto();
    const filas = (await DB.prepare("SELECT user_id FROM sessions").all<{ user_id: number }>()).results;
    expect(filas.some((f) => f.user_id === otro)).toBe(false);
  });
});

describe("L16–L18: caducidad y logout (§3.3, §3.4)", () => {
  it("L16: board con una sesión de hace 30 días + 1 s → 401 no_session y Set-Cookie con Max-Age=0", async () => {
    const userId = await crearUsuario(1, "demo");
    const { cookie } = await crearSesion(userId, new Date(AHORA.getTime() - 30 * DIA_MS - 1000));
    const res = await boardCon(cookie);
    expect(res.status).toBe(401);
    comprobarCabecerasJson(res);
    expect((await errorDe(res)).code).toBe("no_session");
    const sc = setCookies(res).get("kb_session");
    expect(sc, "debe borrar la cookie").toBeDefined();
    expect(atributos(sc!)).toContain("max-age=0");
  });

  it("una sesión de hace 30 días − 1 s todavía sirve", async () => {
    const userId = await crearUsuario(1, "demo");
    const { cookie } = await crearSesion(userId, new Date(AHORA.getTime() - 30 * DIA_MS + 1000));
    expect((await boardCon(cookie)).status).toBe(200);
  });

  it("L17: POST /auth/logout con Origin correcto → 204, borra la cookie y la sesión ya no sirve", async () => {
    const userId = await crearUsuario(1, "demo");
    const { cookie, hash } = await crearSesion(userId);
    const res = await pedir("/auth/logout", { method: "POST", headers: { Cookie: cookie, Origin: ORIGEN } });
    expect(res.status).toBe(204);
    const sc = setCookies(res).get("kb_session");
    expect(sc).toBeDefined();
    expect(atributos(sc!)).toContain("max-age=0");
    expect(await DB.prepare("SELECT 1 FROM sessions WHERE id_hash = ?1").bind(hash).first()).toBeNull();
    expect((await boardCon(cookie)).status).toBe(401);
  });

  it("logout sin sesión también responde 204", async () => {
    const res = await pedir("/auth/logout", { method: "POST", headers: { Origin: ORIGEN } });
    expect(res.status).toBe(204);
  });

  it("L18: POST /auth/logout sin Origin → 403 bad_origin y la sesión sigue", async () => {
    const userId = await crearUsuario(1, "demo");
    const { cookie } = await crearSesion(userId);
    const res = await pedir("/auth/logout", { method: "POST", headers: { Cookie: cookie } });
    expect(res.status).toBe(403);
    expect((await errorDe(res)).code).toBe("bad_origin");
    expect((await boardCon(cookie)).status).toBe(200);
  });

  it("GET /auth/logout → 405 (ningún GET cambia estado, H1-4)", async () => {
    const userId = await crearUsuario(1, "demo");
    const { cookie } = await crearSesion(userId);
    const res = await pedir("/auth/logout", { headers: { Cookie: cookie, Origin: ORIGEN } });
    expect(res.status).toBe(405);
    expect((await boardCon(cookie)).status).toBe(200);
  });
});

describe("L19–L23: dev-login y entornos (§3.4, H1-4, H1-8)", () => {
  const cuerpoDev = JSON.stringify({ github_id: 1, login: "demo" });

  it("dev-login en dev, localhost y Origin correcto → 204 + cookie, sin consultar ALLOWED_GITHUB_IDS", async () => {
    const res = await pedir("/auth/dev-login", {
      method: "POST",
      headers: { Origin: ORIGEN, "Content-Type": "application/json" },
      body: cuerpoDev,
      env: { ALLOWED_GITHUB_IDS: "" },
    });
    expect(res.status).toBe(204);
    const sc = setCookies(res).get("kb_session");
    expect(sc).toBeDefined();
    expect((await boardCon(`kb_session=${valorCookie(sc!)}`)).status).toBe(200);
  });

  it("L19: dev-login con ENVIRONMENT=production → 404", async () => {
    const res = await pedir("/auth/dev-login", {
      method: "POST",
      headers: { Origin: ORIGEN, "Content-Type": "application/json" },
      body: cuerpoDev,
      env: { ENVIRONMENT: "production" },
    });
    expect(res.status).toBe(404);
    expect(await cuenta("users")).toBe(0);
  });

  it("L20: dev-login con ENVIRONMENT=dev y host kairos.example → 404", async () => {
    const res = await pedir("http://kairos.example/api/v1/auth/dev-login", {
      method: "POST",
      headers: { Origin: ORIGEN, "Content-Type": "application/json" },
      body: cuerpoDev,
    });
    expect(res.status).toBe(404);
    expect(await cuenta("users")).toBe(0);
  });

  it("L23 (H1-8): dev-login sin Origin → 404 o 403, sin usuario creado", async () => {
    const res = await pedir("/auth/dev-login", { method: "POST", headers: { "Content-Type": "application/json" }, body: cuerpoDev });
    expect([403, 404]).toContain(res.status);
    expect(await cuenta("users")).toBe(0);
  });

  it("L21: login con ENVIRONMENT=preview → 404 not_found", async () => {
    const res = await pedir("/auth/github/login", { env: { ENVIRONMENT: "preview" } });
    expect(res.status).toBe(404);
    expect((await errorDe(res)).code).toBe("not_found");
  });

  it("H1-4: con ENVIRONMENT=preview la sesión solo se lee de __Host-kb_session (falla cerrado)", async () => {
    const userId = await crearUsuario(1, "demo");
    const { valor } = await crearSesion(userId);
    expect((await boardCon(`kb_session=${valor}`, { ENVIRONMENT: "preview" })).status).toBe(401);
    expect((await boardCon(`__Host-kb_session=${valor}`, { ENVIRONMENT: "preview" })).status).toBe(200);
  });

  it.each([["/board"], ["/auth/github/login"]])("H1-4: ENVIRONMENT fuera de production|preview|dev → 500 internal en %s", async (ruta) => {
    const userId = await crearUsuario(1, "demo");
    const { cookie } = await crearSesion(userId);
    const res = await pedir(ruta, { headers: { Cookie: cookie }, env: { ENVIRONMENT: "staging" as never } });
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: { code: "internal", message: "Error interno. Vuelve a intentarlo." } });
  });
});

describe("L22: cabeceras de todas las respuestas del callback", () => {
  it("L22: éxito y fallos llevan Referrer-Policy: no-referrer y borran kb_oauth", async () => {
    const respuestas: Response[] = [];
    respuestas.push((await loginCompleto()).res);
    respuestas.push((await loginCompleto({ env: { ALLOWED_GITHUB_IDS: "" } })).res);
    respuestas.push((await loginCompleto({ github: { sinRed: true } })).res);
    const ini = await iniciarLogin();
    respuestas.push(await callback({ state: "y".repeat(43), code: "c", cookie: ini.cookieOauth, github: githubFalso() }));
    respuestas.push(await callback({ extraQuery: `error=access_denied&state=${ini.state}`, cookie: ini.cookieOauth, github: githubFalso() }));
    respuestas.push(await callback({ state: ini.state, code: "c", github: githubFalso() }));
    for (const [i, r] of respuestas.entries()) {
      expect(r.status, `respuesta ${i}`).toBe(302);
      expect(r.headers.get("referrer-policy"), `respuesta ${i}`).toBe("no-referrer");
      const sc = setCookies(r).get("kb_oauth");
      expect(sc, `respuesta ${i}: no borra kb_oauth`).toBeDefined();
      expect(atributos(sc!), `respuesta ${i}`).toContain("max-age=0");
      expect(r.headers.get("content-security-policy"), `respuesta ${i}`).toBe("default-src 'none'; frame-ancestors 'none'");
    }
  });
});
