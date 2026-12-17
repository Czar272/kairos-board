// Colores de proyecto (h1-web.md §5.9, W16, B9). El color es identidad, nunca estado.
export const PALETA = ["Cobalto", "Ciruela", "Petróleo", "Violeta", "Cobre", "Pizarra", "Frambuesa", "Océano"] as const;

export type ColorIndice = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

/** FNV-1a de 32 bits sobre las unidades UTF-16, seguido de fmix32 de Murmur3. */
export function hashId(id: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

export function esColorIndice(v: unknown): v is ColorIndice {
  return typeof v === "number" && Number.isInteger(v) && v >= 1 && v <= 8;
}

/** Determinista desde el id y sin repetir mientras haya ≤ 8 (sondeo lineal en el orden del board). */
export function coloresPorDefecto(idsEnOrdenBoard: string[]): Record<string, ColorIndice> {
  const out: Record<string, ColorIndice> = {};
  const usados = new Set<number>();
  for (const id of idsEnOrdenBoard) {
    if (usados.size === 8) usados.clear();
    let i = hashId(id) % 8;
    while (usados.has(i)) i = (i + 1) % 8;
    usados.add(i);
    out[id] = (i + 1) as ColorIndice;
  }
  return out;
}

/** El elegido si es un ColorIndice válido; si no, el de por defecto (calculado sobre todos los ids). */
export function resolverColores(ids: string[], elegidos: Record<string, ColorIndice> | undefined): Record<string, ColorIndice> {
  const defecto = coloresPorDefecto(ids);
  const out: Record<string, ColorIndice> = {};
  for (const id of ids) {
    const v: unknown = elegidos !== undefined && Object.hasOwn(elegidos, id) ? elegidos[id] : undefined;
    out[id] = esColorIndice(v) ? v : defecto[id]!;
  }
  return out;
}

/** Baraja 1..8 (Fisher-Yates) y asigna en ciclo. */
export function coloresAlAzar(ids: string[], aleatorio: () => number): Record<string, ColorIndice> {
  const perm: ColorIndice[] = [1, 2, 3, 4, 5, 6, 7, 8];
  for (let i = perm.length - 1; i > 0; i--) {
    const j = Math.min(i, Math.max(0, Math.floor(aleatorio() * (i + 1))));
    [perm[i], perm[j]] = [perm[j]!, perm[i]!];
  }
  const out: Record<string, ColorIndice> = {};
  ids.forEach((id, k) => {
    out[id] = perm[k % 8]!;
  });
  return out;
}

/** Valor CSS para --pc: siempre "var(--pN)" o "var(--old)" (B9: nunca un texto sin validar). */
export function varColor(i: ColorIndice, inactivo = false): string {
  if (inactivo) return "var(--old)";
  return esColorIndice(i) ? `var(--p${i})` : "var(--p1)";
}
