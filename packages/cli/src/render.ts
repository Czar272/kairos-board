// Textos de salida, puros (diseño §1.5 paso 7, §1.7, §1.8 y §1.9; seguridad §4; decisiones 1, 2 y 9).
import type { DeadlineStatus, Snapshot, Track } from "@kairos-board/roadmap";
import type { LimitProblem } from "./limits.js";
import type { ProjectMismatch } from "./snapshot.js";
import { sanitize as s } from "./text.js";

export interface InitReport {
  created: string[];
  registered: string[];
  snapshot: Snapshot;
}

const ESTADO_FECHA: Record<DeadlineStatus, string> = {
  met: "cumplido",
  overdue: "vencido",
  at_risk: "en riesgo",
  on_time: "a tiempo",
};

const pct = (p: number | null) => (p === null ? "sin casillas" : `${p} %`);
const iguales = (a: string[], b: string[]) => a.length === b.length && a.every((x, i) => x === b[i]);

function renderTrack(t: Track): string[] {
  const ls: string[] = [];
  let cabecera = t.name === null ? `${s(t.file)}: ${pct(t.percent)}` : `Pista ${s(t.name)} (${s(t.file)}): ${pct(t.percent)}`;
  if (t.status === "paused") cabecera += " · pausada";
  else if (t.status === "done") cabecera += " · terminada";
  ls.push(cabecera);

  for (const m of t.milestones) {
    let linea = `  ${s(m.name)}: ${pct(m.percent)} (${m.done} de ${m.total})`;
    if (m.deadline !== null) {
      linea += ` · límite ${s(m.deadline.date)}${m.deadline.firm ? " firme" : ""}, ${ESTADO_FECHA[m.deadline.status]}`;
    }
    ls.push(linea);
  }

  const { next } = t;
  let esperando: string[] = [];
  if (next.task !== null) {
    ls.push(`  Siguiente tarea: ${s(next.task)} (${s(next.milestone ?? "")})`);
  } else if (next.milestone !== null) {
    esperando = next.waiting_on;
    ls.push(`  Esperando a terceros: ${next.waiting_on.map(s).join("; ")}`);
    if (next.meanwhile !== null) ls.push(`  Mientras tanto: ${s(next.meanwhile.task)} (${s(next.meanwhile.milestone)})`);
  } else {
    ls.push("  Todo listo: no quedan tareas pendientes.");
  }

  if (t.external_pending.length > 0 && !iguales(t.external_pending, esperando)) {
    ls.push(`  Externas pendientes: ${t.external_pending.map(s).join("; ")}`);
  }
  return ls;
}

/** Resumen para humanos (§1.7). Todo texto del usuario se sanea; termina en `\n`. */
export function renderStatus(snap: Snapshot): string {
  const alcance = snap.project.scope === "defined" ? "alcance definido" : "alcance borrador";
  const ls = [`${s(snap.project.name)}: ${pct(snap.project.percent)} (${alcance})`];
  for (const t of snap.tracks) ls.push("", ...renderTrack(t));
  const commit = snap.commit === undefined ? "sin commit" : `commit ${s(snap.commit.slice(0, 7))}`;
  ls.push("", `Hoy ${s(snap.today)} · detalle ${snap.detail} · ${commit}`);
  ls.push("Para ver el JSON que se enviaría: kairos status --dry-run");
  return ls.join("\n") + "\n";
}

/** U+007F–U+009F y los de control bidireccional, que JSON.stringify deja crudos (decisión 2). */
const JSON_EXTRA = /[\u007F-\u009F\u202A-\u202E\u2066-\u2069]/gu;

/**
 * El JSON exacto que se enviará (§1.8): 2 espacios y salto final. Además de lo que escapa JSON.stringify,
 * escribe U+007F–U+009F, U+202A–U+202E y U+2066–U+2069 como `\uXXXX`; al parsearlo, el valor es idéntico.
 */
export function renderSnapshotJson(snap: Snapshot): string {
  const json = JSON.stringify(snap, null, 2).replace(
    JSON_EXTRA,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, "0")}`,
  );
  return json + "\n";
}

/** Bloque de error de pistas con distinto proyecto (§1.9), con el prefijo «Error: ». */
export function renderMismatch(e: ProjectMismatch): string {
  const ls = ["Error: las pistas no son del mismo proyecto:"];
  for (const t of e.tracks) {
    ls.push(`  ${s(t.file)} → «${s(t.name)}»${t.fromFolder ? " (nombre de la carpeta; falta «proyecto:»)" : ""}`);
  }
  ls.push("Usa el mismo «proyecto:» en el frontmatter de todas las pistas.");
  return ls.join("\n") + "\n";
}

/** Solo las líneas de problemas de límites (§1.9). */
export function renderProblems(problems: LimitProblem[]): string {
  return problems
    .map((p) => `  ${p.path}${p.file === undefined ? "" : ` (${s(p.file)})`}: ${p.message}`)
    .map((l) => l + "\n")
    .join("");
}

/** Salida de `kairos init` (§1.5 paso 7). Si no se creó la plantilla, se omite el paso 1 y se renumera. */
export function renderInitReport(r: InitReport): string {
  const ls: string[] = [];
  const registrados = new Set(r.registered);
  // Orden: las pistas (creadas o registradas) primero, en el orden del snapshot; luego kairos.json.
  for (const t of r.snapshot.tracks) {
    if (registrados.has(t.file)) ls.push(`Registrado: ${s(t.file)} (ya existía, no se modificó)`);
    else if (r.created.includes(t.file)) ls.push(`Creado: ${s(t.file)}`);
  }
  for (const c of r.created) if (!r.snapshot.tracks.some((t) => t.file === c)) ls.push(`Creado: ${s(c)}`);

  const hitos = r.snapshot.tracks.reduce((n, t) => n + t.milestones.length, 0);
  ls.push(
    "",
    `${s(r.snapshot.project.name)}: ${pct(r.snapshot.project.percent)} · ${hitos} ${hitos === 1 ? "hito" : "hitos"} · detalle ${r.snapshot.detail}`,
    "",
    "Siguientes pasos:",
  );

  const pasos: string[] = [];
  const plantilla = r.snapshot.tracks.find((t) => r.created.includes(t.file));
  if (plantilla !== undefined) pasos.push(`Edita ${s(plantilla.file)}: tu meta, tus hitos y tus tareas.`);
  pasos.push(
    "Revisa el avance con «kairos status».",
    "Mira exactamente lo que se enviaría con «kairos status --dry-run».",
    "Versiona kairos.json; no contiene secretos.",
  );
  pasos.forEach((p, i) => ls.push(`  ${i + 1}. ${p}`));
  return ls.join("\n") + "\n";
}
