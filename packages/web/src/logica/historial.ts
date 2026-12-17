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
