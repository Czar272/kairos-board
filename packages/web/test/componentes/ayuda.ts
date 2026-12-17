// Ayudas para las pruebas de componentes: servidor falso (fetch), reloj fijo y entorno del navegador.
// Las pruebas de la app completa usan los globales del navegador (fetch, Date, localStorage, caches,
// BroadcastChannel, history), porque el diseño no fija cómo se inyectan en <App>.
import { vi } from "vitest";
import { AHORA } from "../datos/fabricas";
import { CacheStorageFalso, CanalFalso } from "../datos/falsos";

export interface Llamada {
  method: string;
  path: string;
  url: string;
  init: RequestInit;
}

type Responder = (l: Llamada) => Response | Promise<Response>;

export function json(cuerpo: unknown, status = 200, cabeceras: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(cuerpo), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store", ...cabeceras },
  });
}

export const vacio204 = () => new Response(null, { status: 204 });
export const no401 = () => json({ error: { code: "no_session", message: "Sin sesión." } }, 401);

/** Promesa que se resuelve desde fuera. */
export function diferida<T>() {
  let resolver!: (v: T) => void;
  let rechazar!: (e: unknown) => void;
  const promesa = new Promise<T>((res, rej) => {
    resolver = res;
    rechazar = rej;
  });
  return { promesa, resolver, rechazar };
}

/**
 * Servidor falso. Cada ruta es "MÉTODO /ruta" (la ruta de history acepta cualquier id).
 * Los valores pueden ser una función o una cola de funciones (se consumen en orden y la última se repite).
 */
export function servidorFalso(rutas: Record<string, Responder | Responder[]>) {
  const llamadas: Llamada[] = [];
  const colas = new Map<string, Responder[]>();
  for (const [k, v] of Object.entries(rutas)) colas.set(k, Array.isArray(v) ? [...v] : [v]);

  const fetch = vi.fn(async (entrada: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof entrada === "string" ? entrada : entrada instanceof URL ? entrada.href : entrada.url;
    const abs = new URL(url, window.location.origin);
    const method = (init.method ?? (entrada instanceof Request ? entrada.method : "GET")).toUpperCase();
    const l: Llamada = { method, path: abs.pathname, url: abs.href, init };
    llamadas.push(l);
    const clave = `${method} ${abs.pathname.replace(/\/projects\/p_[a-z2-7]{16}\/history$/, "/projects/:id/history")}`;
    const cola = colas.get(clave);
    if (!cola || cola.length === 0) {
      if (clave === "GET /api/v1/projects/:id/history") {
        const id = abs.pathname.split("/")[4];
        return json({ project_id: id, days: [] });
      }
      return json({ error: { code: "not_found", message: "No existe." } }, 404);
    }
    const r = cola.length > 1 ? cola.shift()! : cola[0]!;
    // Respeta el signal: si la app aborta, la promesa se rechaza como en el navegador.
    const signal = init.signal;
    if (signal?.aborted) throw new DOMException("Abortado", "AbortError");
    return await new Promise<Response>((res, rej) => {
      signal?.addEventListener("abort", () => rej(new DOMException("Abortado", "AbortError")));
      Promise.resolve(r(l)).then(res, rej);
    });
  });

  return {
    fetch,
    llamadas,
    de: (method: string, path: string) => llamadas.filter((l) => l.method === method && l.path === path),
  };
}

/** Instala el entorno: reloj fijo (solo Date), fetch, caches y BroadcastChannel falsos. */
export function instalarEntorno(fetch: ReturnType<typeof servidorFalso>["fetch"], opciones: { ahora?: Date; timers?: boolean } = {}) {
  if (opciones.timers) {
    vi.useFakeTimers({ now: opciones.ahora ?? AHORA, toFake: ["Date", "setTimeout", "clearTimeout", "setInterval", "clearInterval"] });
  } else {
    vi.useFakeTimers({ now: opciones.ahora ?? AHORA, toFake: ["Date"] });
  }
  vi.stubGlobal("fetch", fetch);
  const caches = new CacheStorageFalso();
  vi.stubGlobal("caches", caches);
  vi.stubGlobal("BroadcastChannel", CanalFalso);
  return { caches };
}

export const PREFS = "kairos.prefs.v1";
export const COPIA = "kairos.copia.v1";
