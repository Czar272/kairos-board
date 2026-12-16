import type { ParsedMilestone, ParsedRoadmap, Scope, Status, Warning } from "./types.js";

// Expresiones de spec/roadmap-v1.md (idénticas a las de tablero.py).
const TASK = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/;
const WEIGHT = /\(peso\s+(\d+(?:[.,]\d+)?)\)/i;
const WEIGHT_ALL = /\(peso\s+(\d+(?:[.,]\d+)?)\)/gi;
const EXTERNAL = /\[externo\]/i;
const EXTERNAL_ALL = /\[externo\]/gi;
const MILESTONE = /^##\s+(H\d+\b.*)$/;
const SECTION = /^##\s+(.*)$/;
const GOAL = /^>\s*\*\*Meta[^*]*\*\*\s*(.*)$/;
const RADAR_ITEM = /^\s*[-*]\s+\*\*(.+?):?\*\*:?\s*(.*)$/;
const DEADLINE_ALL = /\[l[ií]mite\s+(\d{4}-\d{2}-\d{2})(\s+firme)?\s*\]/giu;

const STATUS: Record<string, Status> = { activo: "active", pausado: "paused", terminado: "done" };
const SCOPE: Record<string, Scope> = { borrador: "draft", definido: "defined" };

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** true si `s` es AAAA-MM-DD y existe en el calendario. */
export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Lee un ROADMAP.md según roadmap/v1. No calcula avances: ver summarizeTrack. */
export function parseRoadmap(text: string): ParsedRoadmap {
  const all = text.split(/\r?\n/);
  const warnings: Warning[] = [];

  // Frontmatter (§2.1): solo si la primera línea es --- y se cierra.
  const raw: Record<string, { value: string; line: number }> = {};
  let bodyStart = 0;
  if (all[0]?.trim() === "---") {
    const end = all.findIndex((l, i) => i > 0 && l.trim() === "---");
    if (end > 0) {
      for (let i = 1; i < end; i++) {
        const l = all[i]!;
        const colon = l.indexOf(":");
        if (colon < 0) continue;
        raw[l.slice(0, colon).trim()] = { value: l.slice(colon + 1).split("#", 1)[0]!.trim(), line: i + 1 };
      }
      bodyStart = end + 1;
    }
  }

  const pick = <T>(key: string, map: Record<string, T>, fallback: T): T => {
    const entry = raw[key];
    if (!entry) return fallback;
    const value = map[entry.value];
    if (value === undefined) {
      warnings.push({ line: entry.line, message: `Valor desconocido para «${key}»: «${entry.value}». Se usa el valor por defecto.` });
      return fallback;
    }
    return value;
  };

  let updated: string | null = null;
  const upd = raw["actualizado"];
  if (upd) {
    if (isValidDate(upd.value)) updated = upd.value;
    else warnings.push({ line: upd.line, message: `Fecha inválida en «actualizado»: «${upd.value}».` });
  }

  const frontmatter = {
    project: raw["proyecto"]?.value || null,
    track: raw["pista"]?.value || null,
    status: pick("estado", STATUS, "active" as Status),
    scope: pick("alcance", SCOPE, "draft" as Scope),
    updated,
  };

  // Cuerpo (§2.2–2.6), línea por línea.
  let goal: string | null = null;
  const milestones: ParsedMilestone[] = [];
  const radar: { key: string; value: string }[] = [];
  let section: { kind: "milestone"; m: ParsedMilestone } | { kind: "radar" | "other" } | null = null;

  for (let i = bodyStart; i < all.length; i++) {
    const line = all[i]!;
    const lineNo = i + 1;

    const g = GOAL.exec(line);
    if (g && goal === null) {
      goal = g[1]!.trim();
      continue;
    }

    const mh = MILESTONE.exec(line);
    if (mh) {
      const m = readMilestone(mh[1]!, lineNo, warnings);
      milestones.push(m);
      section = { kind: "milestone", m };
      continue;
    }

    const ms = SECTION.exec(line);
    if (ms) {
      section = { kind: ms[1]!.trim().toLowerCase().startsWith("radar") ? "radar" : "other" };
      continue;
    }

    if (section?.kind === "milestone") {
      const t = TASK.exec(line);
      if (t) {
        const body = t[2]!;
        const w = WEIGHT.exec(body);
        section.m.tasks.push({
          text: squash(body.replace(WEIGHT_ALL, "").replace(EXTERNAL_ALL, "")),
          done: t[1] !== " ",
          weight: w ? Number(w[1]!.replace(",", ".")) : 1,
          external: EXTERNAL.test(body),
        });
      }
    } else if (section?.kind === "radar") {
      const r = RADAR_ITEM.exec(line);
      if (r) radar.push({ key: r[1]!.trim().replace(/:$/, ""), value: r[2]!.trim() });
    }
  }

  warnings.sort((a, b) => a.line - b.line);
  return { frontmatter, goal, milestones, radar, warnings };
}

function readMilestone(heading: string, lineNo: number, warnings: Warning[]): ParsedMilestone {
  const tags = [...heading.matchAll(DEADLINE_ALL)];
  let deadline: ParsedMilestone["deadline"] = null;
  const first = tags[0];
  if (first) {
    if (isValidDate(first[1]!)) deadline = { date: first[1]!, firm: first[2] !== undefined };
    else warnings.push({ line: lineNo, message: `Fecha límite inválida: «${first[1]}». Se ignora.` });
    if (tags.length > 1) warnings.push({ line: lineNo, message: "El hito tiene varias etiquetas de límite; vale la primera." });
  }
  return {
    id: /^H\d+/.exec(heading)![0],
    name: squash(heading.replace(DEADLINE_ALL, "")),
    deadline,
    tasks: [],
  };
}
