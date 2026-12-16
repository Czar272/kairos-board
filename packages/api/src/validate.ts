// Validación de kairos.snapshot/v1 con el validador precompilado (diseño h1-api.md §4.5 pasos 10–11, §4.8, §4.9).
import { validate, type AjvError } from "./generated/validate-snapshot.js";
import type { ErrorDetail } from "./errors.js";
import { MAX_DETAIL_CHARS } from "./limits.js";

export const SNAPSHOT_SCHEMA = "kairos.snapshot/v1";

/** Lo que la API lee del snapshot ya validado; el resto se guarda tal cual, sin interpretarlo. */
export interface SnapshotV1 {
  schema: typeof SNAPSHOT_SCHEMA;
  today: string;
  project: { percent: number | null; weight_done: number; weight_total: number; [k: string]: unknown };
  [k: string]: unknown;
}

export type ValidationResult =
  | { ok: true; snapshot: SnapshotV1 }
  | { ok: false; code: "invalid_snapshot" | "unsupported_schema"; message: string; details: ErrorDetail[] };

const TIPOS: Record<string, string> = {
  string: "texto",
  number: "número",
  integer: "entero",
  boolean: "booleano",
  object: "objeto",
  array: "lista",
  null: "null",
};

const recortar = (s: string) => s.slice(0, MAX_DETAIL_CHARS);
const puntero = (prop: string) => "/" + prop.replace(/~/g, "~0").replace(/\//g, "~1");

function mensaje(e: AjvError): { path: string; message: string } {
  const p = e.params;
  switch (e.keyword) {
    case "additionalProperties": {
      const prop = String(p["additionalProperty"]);
      return { path: e.instancePath + puntero(prop), message: `campo no permitido «${recortar(prop)}»` };
    }
    case "required": {
      const prop = String(p["missingProperty"]);
      return { path: e.instancePath + puntero(prop), message: `falta «${recortar(prop)}»` };
    }
    case "type": {
      const t = p["type"];
      const lista = Array.isArray(t) ? t.map(String) : String(t).split(",");
      return { path: e.instancePath, message: `debe ser ${lista.map((x) => TIPOS[x] ?? x).join(" o ")}` };
    }
    case "maxLength":
      return { path: e.instancePath, message: `supera ${String(p["limit"])} caracteres` };
    case "minLength":
      return { path: e.instancePath, message: `debe tener al menos ${String(p["limit"])} caracteres` };
    case "maxItems":
      return { path: e.instancePath, message: `admite como máximo ${String(p["limit"])} elementos` };
    case "minItems":
      return { path: e.instancePath, message: `necesita al menos ${String(p["limit"])} elementos` };
    case "minimum":
    case "maximum":
      return { path: e.instancePath, message: "fuera de rango" };
    case "const":
    case "enum":
      return { path: e.instancePath, message: "valor no permitido" };
    case "pattern":
    case "format":
      return { path: e.instancePath, message: "formato no válido" };
    case "false schema":
      return { path: e.instancePath, message: "no se permite con detail «summary»" };
    default:
      return { path: e.instancePath, message: `no cumple el schema (${e.keyword})` };
  }
}

export function validateSnapshot(value: unknown): ValidationResult {
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const schema = (value as Record<string, unknown>)["schema"];
    if (typeof schema === "string" && schema !== SNAPSHOT_SCHEMA) {
      return {
        ok: false,
        code: "unsupported_schema",
        message: `Este servidor acepta ${SNAPSHOT_SCHEMA}; recibió «${schema.slice(0, 50)}». Actualiza el CLI.`,
        details: [],
      };
    }
  }
  if (validate(value)) return { ok: true, snapshot: value as SnapshotV1 };
  const primero = validate.errors?.[0];
  const d = primero ? mensaje(primero) : { path: "", message: "no cumple el schema" };
  return {
    ok: false,
    code: "invalid_snapshot",
    message: `El snapshot no cumple ${SNAPSHOT_SCHEMA}.`,
    details: [{ path: recortar(d.path), message: d.message }],
  };
}
