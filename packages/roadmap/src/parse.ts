import { atLeastPowerOfTen, decimalToNumber, parseDecimal, significantDigits, type Decimal } from "./decimal.js";
import { setExactWeight } from "./exact.js";
import type { ParsedMilestone, ParsedRoadmap, Scope, Status, Warning } from "./types.js";

// Expresiones de spec/roadmap-v1.md. La bandera `s` hace que `.` sea cualquier carácter (§1.1): como las
// líneas ya no tienen LF ni CR, solo afecta a U+2028 y U+2029, que son espacio en blanco y no cortan línea.
const TASK = /^\s*[-*]\s+\[( |x|X)\]\s+(.*)$/s;
const WEIGHT = /\(peso\s+(\d+(?:[.,]\d+)?)\)/i;
const EXTERNAL = /\[externo\]/i;
/** Etiquetas de peso y `[externo]` juntas, para quitarlas en una sola pasada sobre el texto original (§2.4). */
const TAGS_ALL = /\(peso\s+\d+(?:[.,]\d+)?\)|\[externo\]/gi;
const MILESTONE = /^##\s+(H\d+\b.*)$/s;
const SECTION = /^##\s+(.*)$/s;
const GOAL = /^>\s*\*\*Meta[^*]*\*\*\s*(.*)$/s;
const RADAR_ITEM = /^\s*[-*]\s+\*\*(.+?):?\*\*:?\s*(.*)$/s;
const DEADLINE_ALL = /\[l[ií]mite\s+(\d{4}-\d{2}-\d{2})(\s+firme)?\s*\]/giu;
const DEADLINE_INSIDE = /\[l[ií]mite\s+\d{4}-\d{2}-\d{2}(?:\s+firme)?\s*\]/iu;
/** Parece una etiqueta de límite (tiene un dígito) pero puede no cumplir la sintaxis (§2.5). */
const DEADLINE_LIKE = /\[l[ií]mite(?!\p{L})[^\]]*\d[^\]]*\]/giu;

/** Claves del frontmatter (§2.1). */
const KNOWN_KEYS = ["proyecto", "pista", "estado", "alcance", "actualizado"];
/** Un peso con más dígitos significativos, o ≥ 10^15, está fuera de rango (§2.4). */
const MAX_WEIGHT_DIGITS = 15;
const MAX_WEIGHT_EXP = 15;

// Map y no objetos literales: un valor como «toString» no debe encontrar nada heredado de Object.prototype.
const STATUS: ReadonlyMap<string, Status> = new Map([["activo", "active"], ["pausado", "paused"], ["terminado", "done"]]);
const SCOPE: ReadonlyMap<string, Scope> = new Map([["borrador", "draft"], ["definido", "defined"]]);

const squash = (s: string) => s.replace(/\s+/g, " ").trim();

/** true si `s` es AAAA-MM-DD con año 0001–9999 y existe en el calendario gregoriano proléptico. */
export function isValidDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number) as [number, number, number];
  if (y < 1) return false;
  // setUTCFullYear y no Date.UTC: Date.UTC convierte los años 0 a 99 en 1900 a 1999.
  const date = new Date(0);
  date.setUTCFullYear(y, m - 1, d);
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

/** Lee un ROADMAP.md según roadmap/v1. No calcula avances: ver summarizeTrack. */
export function parseRoadmap(text: string): ParsedRoadmap {
  // §1.1: el BOM inicial no es parte del texto; una línea termina en LF, CRLF o CR suelto.
  const all = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
  const warnings: Warning[] = [];

  // Frontmatter (§2.1): solo si la primera línea es --- y se cierra.
  const raw = new Map<string, { value: string; line: number }>();
  let bodyStart = 0;
  if (all[0]?.trim() === "---") {
    const end = all.findIndex((l, i) => i > 0 && l.trim() === "---");
    if (end > 0) {
      const seen = new Set<string>();
      for (let i = 1; i < end; i++) {
        const l = all[i]!;
        const colon = l.indexOf(":");
        if (colon < 0) continue;
        const key = l.slice(0, colon).trim();
        const line = i + 1;
        if (KNOWN_KEYS.includes(key)) {
          if (seen.has(key)) warnings.push({ line, message: `La clave «${key}» está repetida; vale la última.` });
          seen.add(key);
        } else if (KNOWN_KEYS.includes(key.toLowerCase())) {
          warnings.push({ line, message: `La clave «${key}» se ignora: las claves van en minúsculas («${key.toLowerCase()}»).` });
        }
        raw.set(key, { value: l.slice(colon + 1).split("#", 1)[0]!.trim(), line });
      }
      bodyStart = end + 1;
    }
  }

  const pick = <T>(key: string, map: ReadonlyMap<string, T>, fallback: T): T => {
    const entry = raw.get(key);
    if (!entry) return fallback;
    const value = map.get(entry.value);
    if (value === undefined) {
      warnings.push({ line: entry.line, message: `Valor desconocido para «${key}»: «${entry.value}». Se usa el valor por defecto.` });
      return fallback;
    }
    return value;
  };

  let updated: string | null = null;
  const upd = raw.get("actualizado");
  if (upd) {
    if (isValidDate(upd.value)) updated = upd.value;
    else warnings.push({ line: upd.line, message: `Fecha inválida en «actualizado»: «${upd.value}».` });
  }

  const frontmatter = {
    project: raw.get("proyecto")?.value || null,
    track: raw.get("pista")?.value || null,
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
        const text = squash(body.replace(TAGS_ALL, ""));
        if (text === "") warnings.push({ line: lineNo, message: "Casilla sin texto: cuenta para el avance, pero no dice qué hacer." });
        const weight = readWeight(WEIGHT.exec(body)?.[1], lineNo, warnings);
        const task = { text, done: t[1] !== " ", weight: decimalToNumber(weight), external: EXTERNAL.test(body) };
        setExactWeight(task, weight);
        section.m.tasks.push(task);
      }
    } else if (section?.kind === "radar") {
      const r = RADAR_ITEM.exec(line);
      if (r) {
        const key = r[1]!.replace(/[\s:]+$/, "").trim();
        if (key === "") warnings.push({ line: lineNo, message: "Tema de radar sin nombre; se ignora." });
        else radar.push({ key, value: r[2]!.trim() });
      }
    }
  }

  warnings.sort((a, b) => a.line - b.line);
  return { frontmatter, goal, milestones, radar, warnings };
}

const ONE = parseDecimal("1");

/**
 * Peso exacto de una casilla a partir del N de su primera etiqueta (§2.4). Sin etiqueta, 1. Fuera de rango
 * (más de 15 dígitos significativos, o ≥ 10^15), 1 con aviso.
 */
function readWeight(n: string | undefined, lineNo: number, warnings: Warning[]): Decimal {
  if (n === undefined) return ONE;
  const d = parseDecimal(n);
  if (significantDigits(d) > MAX_WEIGHT_DIGITS || atLeastPowerOfTen(d, MAX_WEIGHT_EXP)) {
    warnings.push({ line: lineNo, message: `Peso fuera de rango: «${n}»; se usa 1.` });
    return ONE;
  }
  return d;
}

function readMilestone(heading: string, lineNo: number, warnings: Warning[]): ParsedMilestone {
  for (const m of heading.matchAll(DEADLINE_LIKE)) {
    // §2.5: una coincidencia que es o contiene una etiqueta con la sintaxis válida no avisa.
    if (!DEADLINE_INSIDE.test(m[0])) {
      warnings.push({
        line: lineNo,
        message: `Etiqueta de límite mal escrita: «${m[0]}». Usa [límite AAAA-MM-DD]; queda como parte del nombre.`,
      });
    }
  }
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
