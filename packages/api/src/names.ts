// Nombre de proyecto (diseño h1-api.md §4.3, h1-decisiones.md #1 y h1-revision.md, decisión 1).

const PROHIBIDOS = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/;
// Con la bandera «u» un par de sustitutos es un solo punto de código: esto solo encuentra sustitutos sueltos.
const SUSTITUTO_SUELTO = /[\uD800-\uDFFF]/u;

/**
 * Recorta y valida: Unicode bien formado, 1 a 100 puntos de código, sin controles ni marcas bidi.
 * El nombre se guarda tal cual (sin NFC); la clave de unicidad es el nombre en NFC y en minúsculas.
 */
export function normalizeProjectName(raw: unknown): { ok: true; name: string; key: string } | { ok: false } {
  if (typeof raw !== "string") return { ok: false };
  const name = raw.trim();
  if (SUSTITUTO_SUELTO.test(name)) return { ok: false };
  const puntos = [...name].length;
  if (puntos < 1 || puntos > 100 || PROHIBIDOS.test(name)) return { ok: false };
  return { ok: true, name, key: name.normalize("NFC").toLowerCase() };
}
