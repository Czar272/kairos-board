// L27 y L28: gráfico de escalones del historial (h1-web.md §5.11, W14). Lógica pura de E2, se prueba ya.
import { describe, expect, it } from "vitest";
import { graficoHistorial } from "../../src/logica/historial";

const d = (day: string, percent: number | null, weight_done = 1) => ({ day, percent, weight_done, weight_total: 10 });
const SOLO_NUMEROS = /^[MLHVZmlhvz0-9.,\s-]+$/;

describe("L27 graficoHistorial", () => {
  it("0 días → vacio", () => {
    expect(graficoHistorial([], 600, 200)).toEqual({ k: "vacio" });
  });

  it("1 día → vacio", () => {
    expect(graficoHistorial([d("2026-12-16", 40)], 600, 200)).toEqual({ k: "vacio" });
  });

  it("2 días → un tramo hecho solo de números y comandos SVG", () => {
    const g = graficoHistorial([d("2026-11-01", 10), d("2026-12-16", 55)], 600, 200);
    expect(g.k).toBe("grafico");
    if (g.k !== "grafico") return;
    expect(g.tramos).toHaveLength(1);
    for (const t of g.tramos) expect(t).toMatch(SOLO_NUMEROS);
  });

  it("un día con percent null en medio corta el tramo → 2 tramos (hueco, nunca 0)", () => {
    const g = graficoHistorial(
      [d("2026-11-01", 10), d("2026-11-10", 20), d("2026-11-20", null), d("2026-12-01", 40), d("2026-12-16", 55)],
      600,
      200,
    );
    expect(g.k).toBe("grafico");
    if (g.k !== "grafico") return;
    expect(g.tramos).toHaveLength(2);
    for (const t of g.tramos) expect(t).toMatch(SOLO_NUMEROS);
  });

  it("todos null → alt «El historial no tiene porcentajes todavía.» y sin tramos", () => {
    const g = graficoHistorial([d("2026-11-01", null), d("2026-12-16", null)], 600, 200);
    expect(g.k).toBe("grafico");
    if (g.k !== "grafico") return;
    expect(g.alt).toBe("El historial no tiene porcentajes todavía.");
    expect(g.tramos).toEqual([]);
  });

  it("eje x proporcional al calendario: el día del medio cae a la mitad del ancho", () => {
    // 11-01 → 12-01 → 12-31: 30 y 30 días; el escalón del 12-01 debe estar en x = 300 con ancho 600
    const g = graficoHistorial([d("2026-11-01", 10), d("2026-12-01", 30), d("2026-12-31", 50)], 600, 200);
    if (g.k !== "grafico") throw new Error("se esperaba gráfico");
    const numeros = g.tramos.join(" ").match(/-?\d+(\.\d+)?/g)!.map(Number);
    expect(numeros.some((n) => Math.abs(n - 300) < 0.01)).toBe(true);
  });
});

describe("L28 alt del historial", () => {
  it("Del 1 nov al 16 dic: de 10 % a 55 %.", () => {
    const g = graficoHistorial([d("2026-11-01", 10), d("2026-11-20", 30), d("2026-12-16", 55)], 600, 200);
    if (g.k !== "grafico") throw new Error("se esperaba gráfico");
    expect(g.alt.replace(/[  ]/g, " ")).toBe("Del 1 nov al 16 dic: de 10 % a 55 %.");
  });

  it("usa el primer y el último percent no nulos", () => {
    const g = graficoHistorial([d("2026-11-01", null), d("2026-11-05", 10), d("2026-12-16", 55), d("2026-12-17", null)], 600, 200);
    if (g.k !== "grafico") throw new Error("se esperaba gráfico");
    expect(g.alt.replace(/[  ]/g, " ")).toContain("de 10 % a 55 %");
  });
});
