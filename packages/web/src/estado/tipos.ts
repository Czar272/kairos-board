// Forma del estado de la app y de sus acciones (h1-web.md §4.3). Sin React: lo usan el reductor y la lógica pura.
import type { ApiError } from "../api/cliente";
import type { Board, HistoryDay, Proyecto } from "../api/tipos";

/** «vencida»: 401 con sesión; «salio»: Salir; «borrado»: borrar los datos del dispositivo sin red (la cookie puede seguir viva). */
export type MotivoSalida = "vencida" | "salio" | "borrado";

export type EstadoHistoria = { estado: "cargando" } | { estado: "lista"; days: HistoryDay[] } | { estado: "error" };

export interface EstadoApp {
  sesion: "comprobando" | "anon" | "dentro" | "sin_red" | "error";
  board: Board | null;
  /** ISO; solo en sin_red. */
  copiaGuardadaEn: string | null;
  historias: Record<string, EstadoHistoria>;
  error: ApiError | null;
  /** Avisos breves (403, 404, 429). */
  aviso: string | null;
  /** Por qué se llegó a anon, para el aviso de la entrada. Única fuente del motivo de salida. */
  salida?: MotivoSalida;
}

export type Accion =
  | { t: "board_ok"; board: Board }
  | { t: "board_error"; error: ApiError }
  | { t: "sin_red"; board: Board; guardadaEn: string }
  | { t: "historia_cargando"; id: string }
  | { t: "historia_ok"; id: string; days: HistoryDay[] }
  | { t: "historia_error"; id: string }
  | { t: "no_autorizado" }
  | { t: "salio"; motivo?: "borrado" }
  | { t: "proyecto_creado"; project: Proyecto }
  | { t: "proyecto_renombrado"; project: Proyecto }
  | { t: "proyecto_borrado"; id: string }
  | { t: "token_rotado"; id: string; token_hint: string; token_created_at: string }
  | { t: "aviso"; texto: string | null }
  /** Solo para la entrada de demo en desarrollo: vuelve a comprobar la sesión. */
  | { t: "reiniciar" };
