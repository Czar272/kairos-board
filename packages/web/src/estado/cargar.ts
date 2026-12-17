// Carga del board y de los historiales (h1-web.md §4.2, W22, M1). Nunca escribe en localStorage.
// Peticiones por apertura: 1 + nº de proyectos con snapshot (≤ 21).
import type { ApiError, ClienteApi } from "../api/cliente";
import type { Accion } from "./tipos";

export async function cargarTodo(api: ClienteApi, despachar: (a: Accion) => void, signal: AbortSignal): Promise<ApiError | null> {
  const r = await api.board({ signal });
  if (signal.aborted) return null;
  if (!r.ok) {
    if (r.error.kind === "abortado") return null;
    despachar({ t: "board_error", error: r.error });
    return r.error;
  }
  despachar({ t: "board_ok", board: r.value });

  const ids = r.value.projects.filter((p) => p.snapshot !== null).map((p) => p.id);
  await Promise.allSettled(
    ids.map(async (id) => {
      let h: Awaited<ReturnType<ClienteApi["history"]>> | null = null;
      try {
        h = await api.history(id, { signal });
      } catch {
        h = null;
      }
      if (signal.aborted) return;
      if (h !== null && h.ok) despachar({ t: "historia_ok", id, days: h.value.days });
      else if (h !== null && h.error.kind === "abortado") return;
      else despachar({ t: "historia_error", id });
    }),
  );
  return null;
}
