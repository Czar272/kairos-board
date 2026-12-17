// Edad y frescura del dato (h1-web.md §5.5, W11).
import { diaLocalDeInstante, diasEntre } from "./fechas";

export type Frescura = "fresh" | "aging" | "old";

/** Días desde el último envío, contados en días locales; nunca negativo. */
export function edadDias(lastSeenAt: string, hoy: string): number {
  return Math.max(0, diasEntre(diaLocalDeInstante(lastSeenAt), hoy));
}

export function frescura(edad: number, inactivo: boolean): Frescura {
  if (inactivo) return "old";
  if (edad <= 7) return "fresh";
  if (edad <= 14) return "aging";
  return "old";
}
