import type { Detail, Milestone, Next, ParsedMilestone, ParsedRoadmap, ProjectSummary, Track } from "./types.js";

/** Redondeo a entero, al par cuando la parte decimal es exactamente 0,5 (§3). Igual que round() de Python. */
export function roundHalfEven(x: number): number {
  const floor = Math.floor(x);
  const diff = x - floor;
  if (diff > 0.5) return floor + 1;
  if (diff < 0.5) return floor;
  return floor % 2 === 0 ? floor : floor + 1;
}

const percentOf = (done: number, total: number) => (total === 0 ? null : roundHalfEven((100 * done) / total));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);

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
  const weight_total = sum(all.map((t) => t.weight));
  const weight_done = sum(all.filter((t) => t.done).map((t) => t.weight));

  return {
    name: parsed.frontmatter.track,
    file: opts.file,
    status: parsed.frontmatter.status,
    scope: parsed.frontmatter.scope,
    updated: parsed.frontmatter.updated,
    goal: parsed.goal,
    percent: percentOf(weight_done, weight_total),
    weight_done,
    weight_total,
    milestones: milestonesWithDeadlines(parsed.milestones, opts),
    next: nextOf(parsed.milestones),
    external_pending: all.filter((t) => t.external && !t.done).map((t) => t.text),
    radar: parsed.radar.map((r) => ({ ...r })),
  };
}

function milestonesWithDeadlines(ms: ParsedMilestone[], opts: SummarizeOptions): Milestone[] {
  let risk = false; // algún hito anterior vencido, o en riesgo sin completar (§5)
  return ms.map((m) => {
    const weight_total = sum(m.tasks.map((t) => t.weight));
    const weight_done = sum(m.tasks.filter((t) => t.done).map((t) => t.weight));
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
      percent: percentOf(weight_done, weight_total),
      done: m.tasks.filter((t) => t.done).length,
      total: m.tasks.length,
      weight_done,
      weight_total,
      complete,
      deadline,
    };
    if (opts.detail === "full") out.tasks = m.tasks.map((t) => ({ ...t }));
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
  const weight_total = sum(tracks.map((t) => t.weight_total));
  const weight_done = sum(tracks.map((t) => t.weight_done));
  return {
    name,
    scope: tracks.every((t) => t.scope === "defined") ? "defined" : "draft",
    percent: percentOf(weight_done, weight_total),
    weight_done,
    weight_total,
  };
}
