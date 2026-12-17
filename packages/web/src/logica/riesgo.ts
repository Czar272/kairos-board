// «En riesgo» anticipado (h1-web.md §5.6, W18). Es una estimación: nunca toca el chip, el % ni el orden.
import type { Milestone } from "../api/tipos";
import { diasEntre } from "./fechas";
import type { FechaAbierta, Fila } from "./urgencia";

export const RIESGO_DIAS = 14;
export const RIESGO_PCT = 50;

export function esRiesgoAnticipado(m: Milestone, hoy: string): boolean {
  const d = m.deadline;
  if (d === null || !d.firm || m.complete) return false;
  if (d.status !== "on_time" && d.status !== "at_risk") return false;
  const dleft = diasEntre(hoy, d.date);
  if (dleft < 0 || dleft > RIESGO_DIAS) return false;
  return m.percent !== null && m.percent < RIESGO_PCT;
}

/** La de menor dleft entre las abiertas que cumplen; null si el proyecto está inactivo. */
export function riesgoDeFila(f: Fila, hoy: string): FechaAbierta | null {
  if (f.inactivo) return null;
  return f.abiertas.find((a) => esRiesgoAnticipado(a.milestone, hoy)) ?? null;
}

export function riesgoTexto(a: FechaAbierta, multiPista: boolean): string {
  const pista = multiPista && a.track.name ? ` de ${a.track.name}` : "";
  const hito = `${a.milestone.id}${pista} (firme)`;
  const lleva = `lleva ${a.milestone.percent ?? 0} %.`;
  if (a.dleft <= 0) return `${hito} vence hoy y ${lleva}`;
  if (a.dleft === 1) return `Falta 1 día para ${hito} y ${lleva}`;
  return `Faltan ${a.dleft} días para ${hito} y ${lleva}`;
}
