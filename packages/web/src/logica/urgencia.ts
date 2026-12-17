// Orden por urgencia C13 (h1-web.md §5.3; ux-tablero.md §2). Nunca calcula porcentajes: el estado de cada
// fecha es deadline.status del snapshot tal cual; solo los días restantes usan el «hoy» del navegador.
import type { Milestone, Proyecto, ProyectoConSnapshot, Track } from "../api/tipos";
import { diaLocalDeInstante, diasEntre } from "./fechas";
import { edadDias, frescura, type Frescura } from "./frescura";

export type Grupo = 0 | 1 | 2 | 3 | 4;
export type Salud = "late" | "risk" | "ok" | "none" | "done" | "paused";

export interface FechaAbierta {
  track: Track;
  trackIndex: number;
  milestone: Milestone;
  milestoneIndex: number;
  dleft: number;
}

/**
 * Solo cuando la fecha ya pasó pero el snapshot (viejo) todavía la marca on_time o at_risk: la fecha límite y el
 * día local de los datos, para decir «H1 vencía el ‹fecha› (datos del ‹fecha›)» sin afirmar un estado nuevo.
 */
export interface DatoViejo {
  fecha: string;
  datos: string;
}

export type Motivo =
  | { k: "overdue"; hito: string; dias: number }
  | { k: "at_risk"; hito: string; dleft: number; viejo?: DatoViejo }
  | { k: "upcoming"; hito: string; pista: string | null; firme: boolean; dleft: number; viejo?: DatoViejo }
  | { k: "sin_fechas" }
  | { k: "en_pausa" }
  | { k: "terminado" };

export interface Fila {
  proyecto: ProyectoConSnapshot;
  ordenBoard: number;
  inactivo: boolean;
  grupo: Grupo;
  motivo: Motivo;
  salud: Salud;
  abiertas: FechaAbierta[];
  vencidas: FechaAbierta[];
  enRiesgo: FechaAbierta[];
  primera: FechaAbierta | null;
  edad: number;
  frescura: Frescura;
}

export interface Plan {
  activos: Fila[];
  inactivos: Fila[];
  sinEnvio: Proyecto[];
}

function conSnapshot(p: Proyecto): p is ProyectoConSnapshot {
  return p.snapshot !== null;
}

function fila(p: ProyectoConSnapshot, ordenBoard: number, hoy: string): Fila {
  const tracks = p.snapshot.tracks;
  const activas = tracks.filter((t) => t.status === "active");
  const inactivo = activas.length === 0;

  const abiertas: FechaAbierta[] = [];
  tracks.forEach((track, trackIndex) => {
    if (!inactivo && track.status !== "active") return;
    track.milestones.forEach((milestone, milestoneIndex) => {
      if (milestone.deadline === null || milestone.complete) return;
      abiertas.push({ track, trackIndex, milestone, milestoneIndex, dleft: diasEntre(hoy, milestone.deadline.date) });
    });
  });
  abiertas.sort((a, b) => a.dleft - b.dleft || a.trackIndex - b.trackIndex || a.milestoneIndex - b.milestoneIndex);

  const vencidas = abiertas.filter((a) => a.milestone.deadline?.status === "overdue");
  const enRiesgo = abiertas.filter((a) => a.milestone.deadline?.status === "at_risk");
  const primera = abiertas[0] ?? null;
  const todasTerminadas = tracks.every((t) => t.status === "done");

  const viejo = (a: FechaAbierta): { viejo?: DatoViejo } =>
    a.dleft < 0 && a.milestone.deadline !== null
      ? { viejo: { fecha: a.milestone.deadline.date, datos: diaLocalDeInstante(p.snapshot.generated_at) } }
      : {};

  let grupo: Grupo;
  let motivo: Motivo;
  if (inactivo && todasTerminadas) {
    grupo = 4;
    motivo = { k: "terminado" };
  } else if (inactivo) {
    grupo = 4;
    motivo = { k: "en_pausa" };
  } else if (vencidas.length > 0) {
    const v = vencidas[0]!;
    grupo = 0;
    motivo = { k: "overdue", hito: v.milestone.id, dias: -v.dleft };
  } else if (primera !== null && primera.milestone.deadline?.status === "at_risk") {
    grupo = 1;
    motivo = { k: "at_risk", hito: primera.milestone.id, dleft: primera.dleft, ...viejo(primera) };
  } else if (primera !== null) {
    grupo = 2;
    motivo = {
      k: "upcoming",
      hito: primera.milestone.id,
      pista: tracks.length > 1 ? primera.track.name : null,
      firme: primera.milestone.deadline?.firm ?? false,
      dleft: primera.dleft,
      ...viejo(primera),
    };
  } else {
    grupo = 3;
    motivo = { k: "sin_fechas" };
  }

  const todoCompleto = tracks.every((t) => t.milestones.every((m) => m.complete));
  let salud: Salud;
  if (inactivo) salud = todasTerminadas ? "done" : "paused";
  else if (vencidas.length > 0) salud = "late";
  else if (enRiesgo.length > 0) salud = "risk";
  else if (todoCompleto) salud = "done";
  else if (abiertas.length > 0) salud = "ok";
  else salud = "none";

  const edad = edadDias(p.last_seen_at ?? p.latest_received_at ?? p.created_at, hoy);
  return { proyecto: p, ordenBoard, inactivo, grupo, motivo, salud, abiertas, vencidas, enRiesgo, primera, edad, frescura: frescura(edad, inactivo) };
}

export function planificar(proyectos: Proyecto[], hoy: string): Plan {
  const filas: Fila[] = [];
  const sinEnvio: Proyecto[] = [];
  proyectos.forEach((p, i) => {
    if (conSnapshot(p)) filas.push(fila(p, i, hoy));
    else sinEnvio.push(p);
  });
  const clave = (f: Fila) => (f.grupo <= 2 && f.primera !== null ? f.primera.dleft : Number.POSITIVE_INFINITY);
  filas.sort((a, b) => a.grupo - b.grupo || clave(a) - clave(b) || a.ordenBoard - b.ordenBoard);
  return { activos: filas.filter((f) => !f.inactivo), inactivos: filas.filter((f) => f.inactivo), sinEnvio };
}
