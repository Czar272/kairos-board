// Mini resumen de hechos del encabezado (h1-web.md §5.8, W8). Sin órdenes, sin «!» y sin quietud.
import type { EstadoHistoria } from "../estado/tipos";
import { sumarDias } from "./fechas";
import type { Plan } from "./urgencia";

export interface Resumen {
  activos: number;
  /** Solo los proyectos en pausa: los terminados no cuentan como «en pausa». */
  inactivos: number;
  /** Nombres de los proyectos con fechas vencidas (orden de urgencia) y Σ enRiesgo de esos. */
  vencidas: { proyectos: string[]; arrastrados: number };
  /** Cuántas fechas vencidas hay en total (no cuántos proyectos). */
  fechasVencidas: number;
  proximaFirme: { fecha: string; proyecto: string } | null;
  /** null mientras falten historias de los activos. */
  avanceSemana: string[] | null;
}

export function resumir(p: Plan, historias: Record<string, EstadoHistoria>, hoy: string): Resumen {
  const conVencidas = p.activos.filter((f) => f.vencidas.length > 0);

  let proximaFirme: Resumen["proximaFirme"] = null;
  let mejor = Number.POSITIVE_INFINITY;
  for (const f of p.activos) {
    for (const a of f.abiertas) {
      if (a.dleft >= 0 && a.milestone.deadline?.firm && a.dleft < mejor) {
        mejor = a.dleft;
        proximaFirme = { fecha: a.milestone.deadline.date, proyecto: f.proyecto.name };
      }
    }
  }

  let avanceSemana: string[] | null = [];
  const desde = sumarDias(hoy, -6);
  for (const f of p.activos) {
    const h = historias[f.proyecto.id];
    if (h === undefined || h.estado === "cargando") {
      avanceSemana = null;
      break;
    }
    if (h.estado !== "lista") continue;
    const d = h.days;
    const hubo = d.some((x, i) => i >= 1 && x.weight_done > d[i - 1]!.weight_done && x.day >= desde && x.day <= hoy);
    if (hubo) avanceSemana.push(f.proyecto.name);
  }

  return {
    activos: p.activos.length,
    inactivos: p.inactivos.filter((f) => f.motivo.k === "en_pausa").length,
    vencidas: { proyectos: conVencidas.map((f) => f.proyecto.name), arrastrados: conVencidas.reduce((n, f) => n + f.enRiesgo.length, 0) },
    fechasVencidas: conVencidas.reduce((n, f) => n + f.vencidas.length, 0),
    proximaFirme,
    avanceSemana,
  };
}
