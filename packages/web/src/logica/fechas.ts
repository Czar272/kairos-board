// Fechas como texto AAAA-MM-DD (h1-web.md §5.1). Es el único módulo que convierte un Date o un instante ISO
// a fecha local; el resto de la lógica recibe «hoy» como texto.
const DIA_MS = 86_400_000;

const dos = (n: number) => String(n).padStart(2, "0");

/** Fecha local (zona del navegador) de un instante. */
export function hoyLocal(now: Date): string {
  return `${now.getFullYear()}-${dos(now.getMonth() + 1)}-${dos(now.getDate())}`;
}

/** Día local de un instante ISO: "2026-12-16T05:00:00.000Z" en UTC−6 → "2026-12-15". */
export function diaLocalDeInstante(iso: string): string {
  return hoyLocal(new Date(iso));
}

/** Año, mes (1–12) y día de una fecha AAAA-MM-DD. */
export function partes(iso: string): [number, number, number] {
  const [a, m, d] = iso.slice(0, 10).split("-").map(Number);
  return [a ?? 1970, m ?? 1, d ?? 1];
}

/** Días desde 1970-01-01 (UTC). */
export function numeroDia(iso: string): number {
  const [a, m, d] = partes(iso);
  return Math.round(Date.UTC(a, m - 1, d) / DIA_MS);
}

/** b − a, en días. */
export function diasEntre(a: string, b: string): number {
  return numeroDia(b) - numeroDia(a);
}

export function sumarDias(iso: string, n: number): string {
  return new Date((numeroDia(iso) + n) * DIA_MS).toISOString().slice(0, 10);
}

/** 0 = domingo … 6 = sábado. */
export function diaSemana(iso: string): number {
  return new Date(numeroDia(iso) * DIA_MS).getUTCDay();
}
