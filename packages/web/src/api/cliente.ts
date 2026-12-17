// Cliente de la API con tipos, plazo y errores (h1-web.md §3). Solo lee JSON (H1-5), nunca reintenta solo
// (W22) y avisa de todo 401 con onUnauthorized antes de devolver el error.
import type { Board, CrearRespuesta, ErrorCode, HistoryResponse, Proyecto, RotateTokenResponse } from "./tipos";

export type ApiError =
  | { kind: "http"; status: number; code: ErrorCode | null; message: string | null; retryAfterSeconds: number | null }
  | { kind: "network" }
  | { kind: "timeout" }
  | { kind: "bad_response" }
  | { kind: "abortado" };

export type Resultado<T> = { ok: true; value: T } | { ok: false; error: ApiError };

export interface OpcionesLlamada {
  signal?: AbortSignal;
}

export interface ClienteApi {
  board(o?: OpcionesLlamada): Promise<Resultado<Board>>;
  history(id: string, o?: OpcionesLlamada): Promise<Resultado<HistoryResponse>>;
  createProject(name: string): Promise<Resultado<CrearRespuesta>>;
  renameProject(id: string, name: string): Promise<Resultado<{ project: Proyecto }>>;
  deleteProject(id: string): Promise<Resultado<null>>;
  rotateToken(id: string): Promise<Resultado<RotateTokenResponse>>;
  logout(): Promise<Resultado<null>>;
  devLogin?(): Promise<Resultado<null>>;
}

export const API_BASE = "/api/v1";
const ID_VALIDO = /^p_[a-z2-7]{16}$/;
const PLAZO_MS = 15_000;

const esObjeto = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** Forma mínima del board: el servidor ya validó cada snapshot (DW4). */
export function isBoard(x: unknown): x is Board {
  if (!esObjeto(x) || !esObjeto(x.user) || typeof x.user.login !== "string" || typeof x.server_time !== "string") return false;
  return Array.isArray(x.projects) && x.projects.every((p) => esObjeto(p) && typeof p.id === "string" && typeof p.name === "string");
}

const esProyecto = (x: unknown): x is Proyecto => esObjeto(x) && typeof x.id === "string" && typeof x.name === "string";
const esHistoria = (x: unknown): x is HistoryResponse => esObjeto(x) && Array.isArray(x.days);
const esCreacion = (x: unknown): x is CrearRespuesta =>
  esObjeto(x) && esProyecto(x.project) && typeof x.token === "string" && esObjeto(x.setup) && typeof x.setup.server === "string";
const esRenombre = (x: unknown): x is { project: Proyecto } => esObjeto(x) && esProyecto(x.project);
const esRotacion = (x: unknown): x is RotateTokenResponse =>
  esObjeto(x) && typeof x.token === "string" && typeof x.token_hint === "string" && typeof x.token_created_at === "string";

const noEncontrado = <T>(): Resultado<T> => ({
  ok: false,
  error: { kind: "http", status: 404, code: "not_found", message: null, retryAfterSeconds: null },
});

function retryAfter(r: Response): number | null {
  const v = r.headers.get("Retry-After");
  return v !== null && /^\d+$/.test(v.trim()) ? Number(v.trim()) : null;
}

export function crearClienteApi(opts: { fetch?: typeof fetch; onUnauthorized: () => void; timeoutMs?: number }): ClienteApi {
  // Se resuelve en cada llamada, para usar el fetch global vigente.
  const hacerFetch: typeof fetch = (entrada, init) => (opts.fetch ?? globalThis.fetch)(entrada, init);
  const plazo = opts.timeoutMs ?? PLAZO_MS;

  async function llamar<T>(
    metodo: "GET" | "POST" | "PATCH" | "DELETE",
    ruta: string,
    valido: ((x: unknown) => x is T) | null,
    o: { cuerpo?: unknown; signal?: AbortSignal | undefined } = {},
  ): Promise<Resultado<T>> {
    if (o.signal?.aborted) return { ok: false, error: { kind: "abortado" } };
    const ctrl = new AbortController();
    let porPlazo = false;
    let porApp = false;
    const alAbortar = () => {
      porApp = true;
      ctrl.abort();
    };
    o.signal?.addEventListener("abort", alAbortar);
    const temporizador = setTimeout(() => {
      porPlazo = true;
      ctrl.abort();
    }, plazo);

    const init: RequestInit = {
      method: metodo,
      credentials: "same-origin",
      cache: "no-store",
      redirect: "error",
      signal: ctrl.signal,
    };
    if (o.cuerpo !== undefined) {
      init.headers = { "Content-Type": "application/json" };
      init.body = JSON.stringify(o.cuerpo);
    }

    const fallo = (): Resultado<T> => ({
      ok: false,
      error: porApp ? { kind: "abortado" } : porPlazo ? { kind: "timeout" } : { kind: "network" },
    });

    try {
      let r: Response;
      try {
        r = await hacerFetch(API_BASE + ruta, init);
      } catch {
        return fallo();
      }

      if (r.status === 401) opts.onUnauthorized();

      if (!r.ok) {
        let code: ErrorCode | null = null;
        let message: string | null = null;
        try {
          const cuerpo: unknown = await r.json();
          if (esObjeto(cuerpo) && esObjeto(cuerpo.error) && typeof cuerpo.error.code === "string" && typeof cuerpo.error.message === "string") {
            code = cuerpo.error.code as ErrorCode;
            message = cuerpo.error.message;
          }
        } catch {
          if (porApp || porPlazo) return fallo();
        }
        return { ok: false, error: { kind: "http", status: r.status, code, message, retryAfterSeconds: retryAfter(r) } };
      }

      if (valido === null) return { ok: true, value: null as T };

      let cuerpo: unknown;
      try {
        cuerpo = await r.json();
      } catch {
        if (porApp || porPlazo) return fallo();
        return { ok: false, error: { kind: "bad_response" } };
      }
      return valido(cuerpo) ? { ok: true, value: cuerpo } : { ok: false, error: { kind: "bad_response" } };
    } finally {
      clearTimeout(temporizador);
      o.signal?.removeEventListener("abort", alAbortar);
    }
  }

  const conId = <T>(id: string, f: () => Promise<Resultado<T>>): Promise<Resultado<T>> =>
    ID_VALIDO.test(id) ? f() : Promise.resolve(noEncontrado<T>());

  const cliente: ClienteApi = {
    board: (o) => llamar("GET", "/board", isBoard, { signal: o?.signal }),
    history: (id, o) => conId(id, () => llamar("GET", `/projects/${id}/history`, esHistoria, { signal: o?.signal })),
    createProject: (name) => llamar("POST", "/projects", esCreacion, { cuerpo: { name } }),
    renameProject: (id, name) => conId(id, () => llamar("PATCH", `/projects/${id}`, esRenombre, { cuerpo: { name } })),
    deleteProject: (id) => conId(id, () => llamar<null>("DELETE", `/projects/${id}`, null)),
    rotateToken: (id) => conId(id, () => llamar("POST", `/projects/${id}/token`, esRotacion)),
    logout: () => llamar<null>("POST", "/auth/logout", null),
  };
  // La entrada de demo existe solo en desarrollo: en producción este bloque desaparece del bundle.
  if (import.meta.env.DEV && import.meta.env.MODE !== "production") {
    cliente.devLogin = () => llamar<null>("POST", "/auth/dev-login", null, { cuerpo: { github_id: 1, login: "ana-dev" } });
  }
  return cliente;
}
