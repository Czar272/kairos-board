// Gráfico de escalones del historial (h1-web.md §5.11, W14). Los tramos SVG se arman solo con números.
import type { HistoryDay } from "../api/tipos";
import { numeroDia, partes } from "./fechas";
import { fechaCorta, MESES_CORTOS } from "./formato";

export type GraficoHistorial =
  | { k: "vacio" }
  | { k: "grafico"; tramos: string[]; marcas: { x: number; etiqueta: string }[]; alt: string };

const num = (n: number) => String(Math.round(n * 100) / 100);

export function graficoHistorial(days: HistoryDay[], ancho: number, alto: number): GraficoHistorial {
  if (days.length < 2) return { k: "vacio" };
  const t0 = numeroDia(days[0]!.day);
  const span = Math.max(1, numeroDia(days.at(-1)!.day) - t0);
  const X = (d: string) => ((numeroDia(d) - t0) / span) * ancho;
  const Y = (p: number) => alto - (Math.min(100, Math.max(0, p)) / 100) * alto;

  const tramos: string[] = [];
  let actual = "";
  for (const d of days) {
    if (d.percent === null) {
      if (actual !== "") {
        tramos.push(`${actual} H ${num(X(d.day))}`);
        actual = "";
      }
      continue;
    }
    actual = actual === "" ? `M ${num(X(d.day))} ${num(Y(d.percent))}` : `${actual} H ${num(X(d.day))} V ${num(Y(d.percent))}`;
  }
  if (actual !== "") tramos.push(actual);

  const marcas: { x: number; etiqueta: string }[] = [];
  let [a, m] = partes(days[0]!.day);
  for (;;) {
    m += 1;
    if (m > 12) {
      m = 1;
      a += 1;
    }
    const iso = `${a}-${String(m).padStart(2, "0")}-01`;
    if (numeroDia(iso) > t0 + span) break;
    marcas.push({ x: X(iso), etiqueta: MESES_CORTOS[m - 1]! });
  }

  const conValor = days.filter((d) => d.percent !== null);
  const primero = conValor[0];
  const ultimo = conValor.at(-1);
  const alt =
    primero === undefined || ultimo === undefined
      ? "El historial no tiene porcentajes todavía."
      : `Del ${fechaCorta(primero.day)} al ${fechaCorta(ultimo.day)}: de ${primero.percent} % a ${ultimo.percent} %.`;
  return { k: "grafico", tramos, marcas, alt };
}

export interface ExtrasHistorial {
  /** Días con avance (i ≥ 1, weight_done subió y hay %): posición del punto. */
  puntos: { x: number; y: number }[];
  /** Tramos sin casillas: del primer día nulo al siguiente día con %, o al último día. */
  huecos: { desde: string; hasta: string; x1: number; x2: number }[];
  /** weight_total creció algún día: la línea puede bajar sin que se deshiciera nada. */
  alcanceCrecio: boolean;
  /** x de «hoy» si cae dentro del eje; si no, null. */
  xHoy: number | null;
}

/** Lo que acompaña al gráfico: mismas escalas que graficoHistorial, solo números. */
export function extrasHistorial(days: HistoryDay[], ancho: number, alto: number, hoy: string): ExtrasHistorial {
  if (days.length < 2) return { puntos: [], huecos: [], alcanceCrecio: false, xHoy: null };
  const t0 = numeroDia(days[0]!.day);
  const span = Math.max(1, numeroDia(days.at(-1)!.day) - t0);
  const X = (d: string) => Math.round(((numeroDia(d) - t0) / span) * ancho * 100) / 100;
  const Y = (p: number) => Math.round((alto - (Math.min(100, Math.max(0, p)) / 100) * alto) * 100) / 100;

  const puntos: { x: number; y: number }[] = [];
  const huecos: ExtrasHistorial["huecos"] = [];
  let abierto: string | null = null;
  let alcanceCrecio = false;
  days.forEach((d, i) => {
    const previo = days[i - 1];
    if (previo !== undefined && d.weight_total > previo.weight_total && previo.weight_total > 0) alcanceCrecio = true;
    if (d.percent === null) {
      if (abierto === null) abierto = d.day;
      return;
    }
    if (abierto !== null) {
      huecos.push({ desde: abierto, hasta: d.day, x1: X(abierto), x2: X(d.day) });
      abierto = null;
    }
    if (previo !== undefined && d.weight_done > previo.weight_done) puntos.push({ x: X(d.day), y: Y(d.percent) });
  });
  if (abierto !== null) {
    const ultimo = days.at(-1)!.day;
    huecos.push({ desde: abierto, hasta: ultimo, x1: X(abierto), x2: X(ultimo) });
  }
  const h = numeroDia(hoy) - t0;
  const xHoy = h >= 0 && h <= span ? X(hoy) : null;
  return { puntos, huecos, alcanceCrecio, xHoy };
}
