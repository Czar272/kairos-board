// Nota de quietud (h1-web.md §5.7, W15; ux-tablero.md §11.5): una sola, amable y sin insistir.
import type { HistoryDay } from "../api/tipos";
import type { EstadoHistoria } from "../estado/tipos";
import { diasEntre } from "./fechas";
import { haceDias, unirLista } from "./formato";
import { siguienteDe } from "./siguiente";
import type { Fila } from "./urgencia";

export const QUIETUD_MIN = 10;

/** Último día (i ≥ 1) en que weight_done subió respecto del registro anterior; si no hay, el primero. */
export function ultimoAvance(days: HistoryDay[]): string | null {
  if (days.length === 0) return null;
  for (let i = days.length - 1; i >= 1; i--) {
    if (days[i]!.weight_done > days[i - 1]!.weight_done) return days[i]!.day;
  }
  return days[0]!.day;
}

export function diasQuieto(days: HistoryDay[], hoy: string): number | null {
  const u = ultimoAvance(days);
  return u === null ? null : diasEntre(u, hoy);
}

export function claveNota(id: string, ultimo: string): string {
  return `${id}:${ultimo}`;
}

export interface CandidatoQuietud {
  fila: Fila;
  dias: number;
  clave: string;
}

export function candidatoQuietud(
  activos: Fila[],
  historias: Record<string, EstadoHistoria>,
  hoy: string,
  idParaHoy: string | null,
): CandidatoQuietud | null {
  let mejor: CandidatoQuietud | null = null;
  for (const f of activos) {
    const id = f.proyecto.id;
    if (id === idParaHoy) continue;
    const h = historias[id];
    if (h?.estado !== "lista") continue;
    const ultimo = ultimoAvance(h.days);
    if (ultimo === null) continue;
    const dias = diasEntre(ultimo, hoy);
    if (mejor === null || dias > mejor.dias) mejor = { fila: f, dias, clave: claveNota(id, ultimo) };
  }
  return mejor !== null && mejor.dias >= QUIETUD_MIN ? mejor : null;
}

export function notaVisible(c: CandidatoQuietud | null, vistas: readonly string[]): boolean {
  return c !== null && !vistas.includes(c.clave);
}

/** Contexto de la nota, por prioridad: espera a terceros > dato viejo (> 7 días) > siguiente tarea. */
export function contextoNota(f: Fila): string | null {
  const s = siguienteDe(f);
  if (s.k === "mientras" || s.k === "esperando") {
    if (s.esperando.length > 0) return `Está esperando a terceros: ${unirLista(s.esperando)}.`;
  }
  if (f.edad > 7) return `El último dato llegó ${haceDias(f.edad)}.`;
  if (s.k === "tarea" || s.k === "mientras") return `Lo siguiente es «${s.tarea}».`;
  return null;
}
