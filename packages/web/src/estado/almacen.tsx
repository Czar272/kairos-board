// Reductor puro del estado de la app (h1-web.md §4.3). «anon» es pegajoso (M1): solo cambia con «aviso»
// (y con «reiniciar», que usa únicamente la entrada de demo en desarrollo).
import type { Accion, EstadoApp, MotivoSalida } from "./tipos";

export type { Accion, EstadoApp, EstadoHistoria, MotivoSalida } from "./tipos";

export const ESTADO_INICIAL: EstadoApp = {
  sesion: "comprobando",
  board: null,
  copiaGuardadaEn: null,
  historias: {},
  error: null,
  aviso: null,
};

const ANON = (salida: MotivoSalida | null, aviso: string | null): EstadoApp => ({
  sesion: "anon",
  board: null,
  copiaGuardadaEn: null,
  historias: {},
  error: null,
  aviso,
  ...(salida === null ? {} : { salida }),
});

export function reducir(e: EstadoApp, a: Accion): EstadoApp {
  if (a.t === "aviso") return { ...e, aviso: a.texto };
  if (a.t === "reiniciar") return ESTADO_INICIAL;
  if (e.sesion === "anon") return e;

  switch (a.t) {
    case "board_ok": {
      const ids = new Set(a.board.projects.map((p) => p.id));
      const historias = Object.fromEntries(Object.entries(e.historias).filter(([id]) => ids.has(id)));
      return { ...e, sesion: "dentro", board: a.board, copiaGuardadaEn: null, historias, error: null };
    }
    case "board_error":
      return e.board !== null ? { ...e, error: a.error } : { ...e, sesion: "error", error: a.error };
    case "sin_red":
      return { ...e, sesion: "sin_red", board: a.board, copiaGuardadaEn: a.guardadaEn, error: null };
    case "historia_cargando":
      return { ...e, historias: { ...e.historias, [a.id]: { estado: "cargando" } } };
    case "historia_ok":
      return { ...e, historias: { ...e.historias, [a.id]: { estado: "lista", days: a.days } } };
    case "historia_error":
      return { ...e, historias: { ...e.historias, [a.id]: { estado: "error" } } };
    case "no_autorizado":
      // «Tu sesión terminó» solo si había una sesión con datos; un 401 al arrancar es una entrada normal.
      return ANON(e.board !== null ? "vencida" : null, null);
    case "salio":
      return ANON(a.motivo ?? "salio", null);
    case "proyecto_creado": {
      if (e.board === null) return e;
      // Solo `project`: el token nunca entra al almacén (W4).
      return { ...e, board: { ...e.board, projects: [...e.board.projects, a.project] } };
    }
    case "proyecto_renombrado": {
      if (e.board === null) return e;
      const projects = e.board.projects.map((p) => (p.id === a.project.id ? { ...p, ...a.project, snapshot: a.project.snapshot ?? p.snapshot } : p));
      return { ...e, board: { ...e.board, projects } };
    }
    case "proyecto_borrado": {
      if (e.board === null) return e;
      const historias = { ...e.historias };
      delete historias[a.id];
      return { ...e, board: { ...e.board, projects: e.board.projects.filter((p) => p.id !== a.id) }, historias };
    }
    case "token_rotado": {
      if (e.board === null) return e;
      const projects = e.board.projects.map((p) =>
        p.id === a.id ? { ...p, token_hint: a.token_hint, token_created_at: a.token_created_at } : p,
      );
      return { ...e, board: { ...e.board, projects } };
    }
  }
}
