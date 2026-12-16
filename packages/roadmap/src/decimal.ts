/**
 * Aritmética decimal exacta para los pesos (roadmap/v1 §3): `0,1 + 0,2` es exactamente `0,3`.
 * Sin dependencias: usa BigInt. Solo números no negativos, que es lo único que admite `(peso N)`.
 */

/** Decimal exacto no negativo: valor = units / 10^scale. */
export interface Decimal {
  readonly units: bigint;
  readonly scale: number;
}

export const ZERO: Decimal = { units: 0n, scale: 0 };

const DECIMAL_TEXT = /^(\d+)(?:[.,](\d+))?$/;

/** Lee el N de `(peso N)`: "3", "0,5", "2.5". Lanza si no cumple ^\d+(?:[.,]\d+)?$. */
export function parseDecimal(text: string): Decimal {
  const m = DECIMAL_TEXT.exec(text);
  if (!m) throw new Error(`No es un decimal válido: «${text}».`);
  const frac = m[2] ?? "";
  return normalize({ units: BigInt(m[1]! + frac), scale: frac.length });
}

/** Desde un number finito ≥ 0, vía String(n); acepta la forma exponencial ("1e-7", "1e+21"). */
export function decimalFromNumber(n: number): Decimal {
  if (!Number.isFinite(n) || n < 0) throw new Error(`No es un decimal no negativo finito: ${n}.`);
  const m = /^(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/.exec(String(n));
  if (!m) throw new Error(`No se pudo convertir ${n} a decimal.`);
  const frac = m[2] ?? "";
  const exp = Number(m[3] ?? "0");
  const units = BigInt(m[1]! + frac);
  const scale = frac.length - exp;
  return normalize(scale >= 0 ? { units, scale } : { units: units * 10n ** BigInt(-scale), scale: 0 });
}

export function addDecimal(a: Decimal, b: Decimal): Decimal {
  const [x, y, scale] = align(a, b);
  return normalize({ units: x + y, scale });
}

export function sumDecimal(xs: readonly Decimal[]): Decimal {
  return xs.reduce(addDecimal, ZERO);
}

/** Texto canónico sin ceros sobrantes: "0.3", "2", "0.125". */
export function decimalToString(d: Decimal): string {
  const { units, scale } = normalize(d);
  if (scale === 0) return units.toString();
  const digits = units.toString().padStart(scale + 1, "0");
  return `${digits.slice(0, -scale)}.${digits.slice(-scale)}`;
}

/** Number(decimalToString(d)): el double más cercano. Es lo que va al snapshot. */
export function decimalToNumber(d: Decimal): number {
  return Number(decimalToString(d));
}

/**
 * Dígitos significativos del decimal canónico: sin ceros a la izquierda ni ceros finales de la parte decimal.
 * `007` tiene 1, `1,500` tiene 2, `0,000000000000001` tiene 1 y `100` tiene 3.
 */
export function significantDigits(d: Decimal): number {
  const { units } = normalize(d);
  return units === 0n ? 1 : units.toString().length;
}

/** true si d ≥ 10^exp. */
export function atLeastPowerOfTen(d: Decimal, exp: number): boolean {
  const { units, scale } = normalize(d);
  return units >= 10n ** BigInt(exp + scale);
}

/** 100 × done / total, redondeado al par con BigInt (§3). null si total es 0. */
export function percentExact(done: Decimal, total: Decimal): number | null {
  const [d, t] = align(done, total);
  if (t === 0n) return null;
  const num = 100n * d;
  const q = num / t;
  const twiceR = 2n * (num % t);
  if (twiceR > t) return Number(q + 1n);
  if (twiceR < t) return Number(q);
  return Number(q % 2n === 0n ? q : q + 1n);
}

/** Lleva dos decimales a la misma escala: [unidades de a, unidades de b, escala común]. */
function align(a: Decimal, b: Decimal): [bigint, bigint, number] {
  const scale = Math.max(a.scale, b.scale);
  return [a.units * 10n ** BigInt(scale - a.scale), b.units * 10n ** BigInt(scale - b.scale), scale];
}

/** Quita los ceros finales de la parte decimal. */
function normalize(d: Decimal): Decimal {
  let { units, scale } = d;
  if (units === 0n) return ZERO;
  while (scale > 0 && units % 10n === 0n) {
    units /= 10n;
    scale--;
  }
  return units === d.units && scale === d.scale ? d : { units, scale };
}
