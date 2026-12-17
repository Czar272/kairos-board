// Fábricas de datos de ejemplo para las pruebas de la web.
// Todo es ficticio: logins como «ana-dev», ids p_… inventados y proyectos de ejemplo.
// Las formas siguen spec/snapshot-v1.schema.json y packages/api/src/contract.ts.
import type { DeadlineStatus, Milestone, Snapshot, Track } from "@kairos-board/roadmap";
import type { BoardResponse, HistoryDay, ProjectDto } from "@kairos-board/api/contract";

export const HOY = "2026-12-16";
/** 15:00 en America/Guatemala (UTC−6) = 21:00 UTC. */
export const AHORA = new Date("2026-12-16T21:00:00.000Z");
/** Token de ejemplo con la forma real: kbt_ + 43 caracteres. No es un token real. */
export const TOKEN_EJEMPLO = "kbt_EjemploDeTokenFicticio0123456789_abcdefghij";
export const REGEX_TOKEN = /kbt_[A-Za-z0-9_-]{43}/;

/** Id de proyecto válido (/^p_[a-z2-7]{16}$/) a partir de una letra o de un texto corto. */
export function idDe(semilla: string): string {
  const limpio = semilla.toLowerCase().replace(/[^a-z2-7]/g, "");
  return ("p_" + (limpio + "a".repeat(16)).slice(0, 16));
}

interface OpcionesHito {
  id?: string;
  name?: string;
  percent?: number | null;
  complete?: boolean;
  fecha?: string | null;
  firm?: boolean;
  status?: DeadlineStatus;
  done?: number;
  total?: number;
  weight_done?: number;
  weight_total?: number;
}

export function hito(o: OpcionesHito = {}): Milestone {
  const complete = o.complete ?? false;
  const percent = o.percent === undefined ? (complete ? 100 : 0) : o.percent;
  // spec §2.5: `name` es el encabezado completo sin la etiqueta de límite, así que empieza por el id
  // («H1 Sensores»). Si la prueba pasa solo el título, se antepone el id como lo haría el lector.
  const id = o.id ?? "H0";
  const titulo = o.name ?? "Base";
  const name = titulo === id || titulo.startsWith(id + " ") ? titulo : `${id} ${titulo}`;
  return {
    id,
    name,
    percent,
    done: o.done ?? (complete ? 2 : 0),
    total: o.total ?? 2,
    weight_done: o.weight_done ?? (complete ? 2 : 0),
    weight_total: o.weight_total ?? 2,
    complete,
    deadline:
      o.fecha === undefined || o.fecha === null
        ? null
        : { date: o.fecha, firm: o.firm ?? false, status: o.status ?? (complete ? "met" : "on_time") },
  };
}

interface OpcionesPista {
  name?: string | null;
  file?: string;
  status?: Track["status"];
  percent?: number | null;
  milestones?: Milestone[];
  task?: string | null;
  nextMilestone?: string | null;
  waiting_on?: string[];
  meanwhile?: { milestone: string; task: string } | null;
}

export function pista(o: OpcionesPista = {}): Track {
  const milestones = o.milestones ?? [hito()];
  const primeraAbierta = milestones.find((m) => !m.complete) ?? null;
  const nextMilestone = o.nextMilestone !== undefined ? o.nextMilestone : (primeraAbierta?.name ?? null);
  return {
    name: o.name === undefined ? null : o.name,
    file: o.file ?? "ROADMAP.md",
    status: o.status ?? "active",
    scope: "defined",
    updated: null,
    goal: null,
    percent: o.percent === undefined ? 50 : o.percent,
    weight_done: 1,
    weight_total: 2,
    milestones,
    next: {
      milestone: nextMilestone,
      task: o.task !== undefined ? o.task : nextMilestone === null ? null : "Tarea de ejemplo",
      waiting_on: o.waiting_on ?? [],
      meanwhile: o.meanwhile ?? null,
    },
    external_pending: [],
    radar: [],
  };
}

interface OpcionesSnapshot {
  name?: string;
  percent?: number | null;
  weight_done?: number;
  weight_total?: number;
  tracks?: Track[];
  today?: string;
  detail?: Snapshot["detail"];
  commit?: string;
}

export function snapshot(o: OpcionesSnapshot = {}): Snapshot {
  const s: Snapshot = {
    schema: "kairos.snapshot/v1",
    generated_at: "2026-12-15T10:00:00-06:00",
    today: o.today ?? "2026-12-15",
    detail: o.detail ?? "summary",
    reader: { name: "@kairos-board/roadmap", version: "0.1.0", format: "roadmap/v1" },
    project: {
      name: o.name ?? "Proyecto de ejemplo",
      scope: "defined",
      percent: o.percent === undefined ? 50 : o.percent,
      weight_done: o.weight_done ?? 1,
      weight_total: o.weight_total ?? 2,
    },
    tracks: o.tracks ?? [pista()],
    warnings: [],
  };
  if (o.commit !== undefined) s.commit = o.commit;
  return s;
}

interface OpcionesProyecto {
  id?: string;
  name?: string;
  snapshot?: Snapshot | null;
  last_seen_at?: string | null;
  created_at?: string;
}

export function proyecto(o: OpcionesProyecto = {}): ProjectDto<Snapshot> {
  const snap = o.snapshot === undefined ? snapshot({ name: o.name ?? "Proyecto de ejemplo" }) : o.snapshot;
  const visto = o.last_seen_at !== undefined ? o.last_seen_at : snap === null ? null : "2026-12-15T16:00:00.000Z";
  return {
    id: o.id ?? idDe("ejemplo"),
    name: o.name ?? "Proyecto de ejemplo",
    created_at: o.created_at ?? "2026-11-01T15:00:00.000Z",
    token_hint: "kbt_Qm7x",
    token_created_at: "2026-11-01T15:00:00.000Z",
    latest_received_at: visto,
    last_seen_at: visto,
    snapshot: snap,
  };
}

export function board(projects: ProjectDto<Snapshot>[], login = "ana-dev"): BoardResponse<Snapshot> {
  return { user: { login, avatar_url: null }, server_time: "2026-12-16T21:00:00.000Z", projects };
}

export function dia(day: string, weight_done: number, percent: number | null = null, weight_total = 10): HistoryDay {
  return { day, percent: percent ?? Math.round((100 * weight_done) / weight_total), weight_done, weight_total };
}

/** `last_seen_at` cuyo día local (UTC−6) está `n` días antes de HOY, a las 12:00 locales. */
export function vistoHace(n: number): string {
  const d = new Date(Date.UTC(2026, 11, 16, 18, 0, 0) - n * 86_400_000);
  return d.toISOString();
}

/** Congela un objeto en profundidad (para comprobar que nada lo muta). */
export function congelar<T>(x: T): T {
  if (x !== null && typeof x === "object") {
    for (const v of Object.values(x as Record<string, unknown>)) congelar(v);
    Object.freeze(x);
  }
  return x;
}
