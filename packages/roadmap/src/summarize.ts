import { decimalToNumber, percentExact, sumDecimal, type Decimal } from "./decimal.js";
import { exactSums, exactWeight, setExactSums } from "./exact.js";
import type { Detail, Milestone, Next, ParsedMilestone, ParsedRoadmap, ProjectSummary, Task, Track } from "./types.js";

/**
 * Redondeo a entero, al par cuando la parte decimal es exactamente 0,5 (§3). Igual que round() de Python.
 * El porcentaje ya no la usa (se calcula exacto con percentExact); se conserva por compatibilidad.
 */
export function roundHalfEven(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

/** Sumas exactas de peso hecho y total de unas casillas (§3). */
function weightSums(tasks: Task[]): { done: Decimal; total: Decimal } {
  return {
    done: sumDecimal(tasks.filter((t) => t.done).map(exactWeight)),
    total: sumDecimal(tasks.map(exactWeight)),
  };
}

export interface SummarizeOptions {
  /** Ruta del ROADMAP relativa a la raíz del proyecto, con `/`. */
  file: string;
  /** Fecha «hoy» AAAA-MM-DD para los estados de las fechas límite (§5). */
  today: string;
  detail: Detail;
}

/** Calcula una pista con la forma de `kairos.snapshot/v1`. */
export function summarizeTrack(parsed: ParsedRoadmap, opts: SummarizeOptions): Track {
  const all = parsed.milestones.flatMap((m) => m.tasks);
  const sums = weightSums(all);

  const track: Track = {
    name: parsed.frontmatter.track,
    file: opts.file,
    status: parsed.frontmatter.status,
    scope: parsed.frontmatter.scope,
    updated: parsed.frontmatter.updated,
    goal: parsed.goal,
    percent: percentExact(sums.done, sums.total),
    weight_done: decimalToNumber(sums.done),
    weight_total: decimalToNumber(sums.total),
    milestones: milestonesWithDeadlines(parsed.milestones, opts),
    next: nextOf(parsed.milestones),
    external_pending: all.filter((t) => t.external && !t.done).map((t) => t.text),
    radar: parsed.radar.map((r) => ({ ...r })),
  };
  setExactSums(track, sums);
  return track;
}

function milestonesWithDeadlines(ms: ParsedMilestone[], opts: SummarizeOptions): Milestone[] {
  let risk = false; // algún hito anterior vencido, o en riesgo sin completar (§5)
  return ms.map((m) => {
    const sums = weightSums(m.tasks);
    const complete = m.tasks.every((t) => t.done);

    let deadline: Milestone["deadline"] = null;
    if (m.deadline) {
      const status = complete ? "met" : opts.today > m.deadline.date ? "overdue" : risk ? "at_risk" : "on_time";
      if (status === "overdue" || status === "at_risk") risk = true;
      deadline = { ...m.deadline, status };
    }

    const out: Milestone = {
      id: m.id,
      name: m.name,
      percent: percentExact(sums.done, sums.total),
      done: m.tasks.filter((t) => t.done).length,
      total: m.tasks.length,
      weight_done: decimalToNumber(sums.done),
      weight_total: decimalToNumber(sums.total),
      complete,
      deadline,
    };
    // Campos explícitos: solo lo que define el snapshot.
    if (opts.detail === "full") out.tasks = m.tasks.map((t) => ({ text: t.text, done: t.done, weight: t.weight, external: t.external }));
    return out;
  });
}

function nextOf(ms: ParsedMilestone[]): Next {
  const next: Next = { milestone: null, task: null, waiting_on: [], meanwhile: null };
  for (const m of ms) {
    const pending = m.tasks.filter((t) => !t.done);
    if (pending.length === 0) continue;
    const own = pending.find((t) => !t.external);
    if (next.milestone === null) {
      next.milestone = m.name;
      if (own) {
        next.task = own.text;
        break;
      }
      next.waiting_on = pending.map((t) => t.text);
    } else if (own) {
      next.meanwhile = { milestone: m.name, task: own.text };
      break;
    }
  }
  return next;
}

/** Totales de un proyecto con una o más pistas (§6). */
export function summarizeProject(name: string, tracks: Track[]): ProjectSummary {
  const sums = tracks.map(exactSums);
  const done = sumDecimal(sums.map((s) => s.done));
  const total = sumDecimal(sums.map((s) => s.total));
  return {
    name,
    scope: tracks.every((t) => t.scope === "defined") ? "defined" : "draft",
    percent: percentExact(done, total),
    weight_done: decimalToNumber(done),
    weight_total: decimalToNumber(total),
  };
}
