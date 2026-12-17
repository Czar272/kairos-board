// L34–L37: cliente de la API con fetch falso (h1-web.md §3).
import { afterEach, describe, expect, it, vi } from "vitest";
import { API_BASE, crearClienteApi } from "../../src/api/cliente";
import { board, proyecto } from "../datos/fabricas";

const ID = "p_abcdefghijklmnop";

function json(cuerpo: unknown, status = 200, cabeceras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", ...cabeceras },
  });
}

function falso(respuesta: (url: string, init: RequestInit) => Response | Promise<Response>) {
  return vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => respuesta(String(url), init ?? {}));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("L34 401 → onUnauthorized una vez", () => {
  it("en board", async () => {
    const onUnauthorized = vi.fn();
    const api = crearClienteApi({ fetch: falso(() => json({ error: { code: "no_session", message: "Sin sesión." } }, 401)), onUnauthorized });
    const r = await api.board();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatchObject({ kind: "http", status: 401 });
  });

  it("en createProject", async () => {
    const onUnauthorized = vi.fn();
    const f = falso(() => json({ error: { code: "unauthorized", message: "Sin sesión." } }, 401));
    const api = crearClienteApi({ fetch: f, onUnauthorized });
    const r = await api.createProject("Proyecto de ejemplo");
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    expect(f).toHaveBeenCalledTimes(1); // sin reintentos
    if (!r.ok) expect(r.error).toMatchObject({ kind: "http", status: 401 });
    else throw new Error("se esperaba error");
  });

  it("un 401 sin cuerpo JSON también avisa", async () => {
    const onUnauthorized = vi.fn();
    const api = crearClienteApi({ fetch: falso(() => new Response("", { status: 401 })), onUnauthorized });
    const r = await api.board();
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    if (!r.ok) expect(r.error).toMatchObject({ kind: "http", status: 401 });
  });
});

describe("L35 errores", () => {
  it("409 con cuerpo de error → code y message del servidor", async () => {
    const api = crearClienteApi({
      fetch: falso(() => json({ error: { code: "duplicate_name", message: "Ya tienes un proyecto llamado «Tienda Ceiba»." } }, 409)),
      onUnauthorized: vi.fn(),
    });
    const r = await api.createProject("Tienda Ceiba");
    expect(r).toEqual({
      ok: false,
      error: { kind: "http", status: 409, code: "duplicate_name", message: "Ya tienes un proyecto llamado «Tienda Ceiba».", retryAfterSeconds: null },
    });
  });

  it("429 con Retry-After: 120 → retryAfterSeconds 120", async () => {
    const api = crearClienteApi({
      fetch: falso(() => json({ error: { code: "rate_limited", message: "Demasiadas peticiones." } }, 429, { "Retry-After": "120" })),
      onUnauthorized: vi.fn(),
    });
    const r = await api.board();
    if (r.ok) throw new Error("se esperaba error");
    expect(r.error).toMatchObject({ kind: "http", status: 429, retryAfterSeconds: 120 });
  });

  it.each(["abc", "-5", "1.5", ""])("Retry-After inválido (%j) → null", async (v) => {
    const api = crearClienteApi({
      fetch: falso(() => json({ error: { code: "rate_limited", message: "x" } }, 429, v ? { "Retry-After": v } : {})),
      onUnauthorized: vi.fn(),
    });
    const r = await api.board();
    if (r.ok) throw new Error("se esperaba error");
    expect(r.error).toMatchObject({ kind: "http", retryAfterSeconds: null });
  });

  it("500 con HTML → code y message null", async () => {
    const api = crearClienteApi({
      fetch: falso(() => new Response("<html><body>Error</body></html>", { status: 500, headers: { "Content-Type": "text/html" } })),
      onUnauthorized: vi.fn(),
    });
    const r = await api.board();
    if (r.ok) throw new Error("se esperaba error");
    expect(r.error).toMatchObject({ kind: "http", status: 500, code: null, message: null });
  });

  it("200 con HTML o forma inesperada → bad_response", async () => {
    const html = crearClienteApi({ fetch: falso(() => new Response("<html></html>", { status: 200 })), onUnauthorized: vi.fn() });
    expect(await html.board()).toEqual({ ok: false, error: { kind: "bad_response" } });
    const forma = crearClienteApi({ fetch: falso(() => json({ user: {}, projects: "no" })), onUnauthorized: vi.fn() });
    expect(await forma.board()).toEqual({ ok: false, error: { kind: "bad_response" } });
  });

  it("fetch rechaza → network", async () => {
    const api = crearClienteApi({
      fetch: vi.fn(async () => {
        throw new TypeError("Failed to fetch");
      }),
      onUnauthorized: vi.fn(),
    });
    expect(await api.board()).toEqual({ ok: false, error: { kind: "network" } });
  });

  it("sin respuesta dentro del plazo → timeout (no network)", async () => {
    // Plazo corto con timeoutMs para no depender de cómo se implemente el temporizador.
    const f = vi.fn(
      (_u: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener("abort", () => rej(new DOMException("Abortado", "AbortError")));
        }),
    );
    const api = crearClienteApi({ fetch: f, onUnauthorized: vi.fn(), timeoutMs: 30 });
    expect(await api.board()).toEqual({ ok: false, error: { kind: "timeout" } });
  });

  it("el plazo por defecto es 15 s (timers falsos)", async () => {
    vi.useFakeTimers();
    const f = vi.fn(
      (_u: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener("abort", () => rej(new DOMException("Abortado", "AbortError")));
        }),
    );
    const api = crearClienteApi({ fetch: f, onUnauthorized: vi.fn() });
    let resultado: unknown = "pendiente";
    void api.board().then((r) => (resultado = r));
    await vi.advanceTimersByTimeAsync(14_900);
    expect(resultado).toBe("pendiente");
    await vi.advanceTimersByTimeAsync(200);
    expect(resultado).toEqual({ ok: false, error: { kind: "timeout" } });
  });

  it("(M1) abortado por la app → abortado, ni network ni timeout", async () => {
    const f = vi.fn(
      (_u: RequestInfo | URL, init?: RequestInit) =>
        new Promise<Response>((_res, rej) => {
          init?.signal?.addEventListener("abort", () => rej(new DOMException("Abortado", "AbortError")));
        }),
    );
    const api = crearClienteApi({ fetch: f, onUnauthorized: vi.fn() });
    const ctrl = new AbortController();
    const p = api.board({ signal: ctrl.signal });
    ctrl.abort();
    expect(await p).toEqual({ ok: false, error: { kind: "abortado" } });
  });
});

describe("L36 opciones de cada llamada", () => {
  const casos: { nombre: string; llamar: (api: ReturnType<typeof crearClienteApi>) => Promise<unknown>; metodo: string; url: string; cuerpo: unknown; status: number; respuesta: unknown }[] = [
    { nombre: "board", llamar: (a) => a.board(), metodo: "GET", url: `${API_BASE}/board`, cuerpo: undefined, status: 200, respuesta: board([proyecto()]) },
    { nombre: "history", llamar: (a) => a.history(ID), metodo: "GET", url: `${API_BASE}/projects/${ID}/history`, cuerpo: undefined, status: 200, respuesta: { project_id: ID, days: [] } },
    {
      nombre: "createProject",
      llamar: (a) => a.createProject("Proyecto de ejemplo"),
      metodo: "POST",
      url: `${API_BASE}/projects`,
      cuerpo: { name: "Proyecto de ejemplo" },
      status: 201,
      respuesta: { project: proyecto({ id: ID, snapshot: null }), token: "kbt_x", setup: { server: "https://kairos-board.pages.dev/api", project_id: ID } },
    },
    {
      nombre: "renameProject",
      llamar: (a) => a.renameProject(ID, "Nombre nuevo"),
      metodo: "PATCH",
      url: `${API_BASE}/projects/${ID}`,
      cuerpo: { name: "Nombre nuevo" },
      status: 200,
      respuesta: { project: proyecto({ id: ID, name: "Nombre nuevo" }) },
    },
    { nombre: "deleteProject", llamar: (a) => a.deleteProject(ID), metodo: "DELETE", url: `${API_BASE}/projects/${ID}`, cuerpo: undefined, status: 204, respuesta: null },
    {
      nombre: "rotateToken",
      llamar: (a) => a.rotateToken(ID),
      metodo: "POST",
      url: `${API_BASE}/projects/${ID}/token`,
      cuerpo: undefined,
      status: 200,
      respuesta: { token: "kbt_y", token_hint: "kbt_y", token_created_at: "2026-12-16T21:00:00.000Z" },
    },
    { nombre: "logout", llamar: (a) => a.logout(), metodo: "POST", url: `${API_BASE}/auth/logout`, cuerpo: undefined, status: 204, respuesta: null },
  ];

  it.each(casos)("$nombre: método, URL, cache, credentials, redirect y Content-Type solo con cuerpo", async (c) => {
    const f = falso(() => (c.status === 204 ? new Response(null, { status: 204 }) : json(c.respuesta, c.status)));
    const api = crearClienteApi({ fetch: f, onUnauthorized: vi.fn() });
    const r = (await c.llamar(api)) as { ok: boolean; value?: unknown };
    expect(r.ok).toBe(true);
    if (c.status === 204) expect(r.value).toBeNull();
    expect(f).toHaveBeenCalledTimes(1);
    const [url, init] = f.mock.calls[0]!;
    expect(String(url)).toBe(c.url);
    const i = init as RequestInit;
    expect((i.method ?? "GET").toUpperCase()).toBe(c.metodo);
    expect(i.cache).toBe("no-store");
    expect(i.credentials).toBe("same-origin");
    expect(i.redirect).toBe("error");
    expect(i.signal).toBeInstanceOf(AbortSignal);
    const ct = new Headers(i.headers).get("Content-Type");
    if (c.cuerpo === undefined) {
      expect(i.body == null).toBe(true);
      expect(ct).toBeNull();
    } else {
      expect(ct).toMatch(/^application\/json/);
      expect(JSON.parse(String(i.body))).toEqual(c.cuerpo);
    }
  });

  it.each([
    ["history", (a: ReturnType<typeof crearClienteApi>) => a.history("x")],
    ["renameProject", (a: ReturnType<typeof crearClienteApi>) => a.renameProject("P_ABCDEFGHIJKLMNOP", "n")],
    ["deleteProject", (a: ReturnType<typeof crearClienteApi>) => a.deleteProject("p_abc/../../board")],
    ["rotateToken", (a: ReturnType<typeof crearClienteApi>) => a.rotateToken("p_abcdefghijklmno1")],
  ])("id inválido en %s → 404 not_found sin petición", async (_n, llamar) => {
    const f = falso(() => json({}));
    const api = crearClienteApi({ fetch: f, onUnauthorized: vi.fn() });
    const r = (await llamar(api)) as { ok: boolean; error?: unknown };
    expect(f).not.toHaveBeenCalled();
    expect(r).toMatchObject({ ok: false, error: { kind: "http", status: 404, code: "not_found" } });
  });

  it("API_BASE es /api/v1", () => {
    expect(API_BASE).toBe("/api/v1");
  });

  it("no reintenta ante 5xx", async () => {
    const f = falso(() => json({ error: { code: "internal", message: "Error interno." } }, 500));
    const api = crearClienteApi({ fetch: f, onUnauthorized: vi.fn() });
    await api.board();
    expect(f).toHaveBeenCalledTimes(1);
  });
});

describe("L37 nunca usa response.text()", () => {
  it("ni en éxito ni en error", async () => {
    const espia = vi.spyOn(Response.prototype, "text");
    const ok = crearClienteApi({ fetch: falso(() => json(board([proyecto()]))), onUnauthorized: vi.fn() });
    await ok.board();
    const mal = crearClienteApi({ fetch: falso(() => json({ error: { code: "internal", message: "x" } }, 500)), onUnauthorized: vi.fn() });
    await mal.board();
    const html = crearClienteApi({ fetch: falso(() => new Response("<html></html>", { status: 502 })), onUnauthorized: vi.fn() });
    await html.board();
    expect(espia).not.toHaveBeenCalled();
  });
});
