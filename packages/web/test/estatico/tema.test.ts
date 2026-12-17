// Tema Cuaderno y CSS (W12, W21): E5, E6, E7, E8 y E12 de h1-web.md §11.3.
// E6 porta .claude/disenos/proto/contraste.py: mismos pares (H1_PARES = D2_PARES + 6 de las pantallas de H1)
// y la misma fórmula WCAG 2.1, leyendo los dos valores de cada light-dark(claro, oscuro).
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { hojasCss, leer, rel, SRC } from "./fuente";

const ESTILOS = join(SRC, "estilos");
const CUADERNO = join(ESTILOS, "temas", "cuaderno.css");
const TEXTO = 4.5;
const GRAFICO = 3.0;

type Par = [string, string, number, string];

const D2_PARES: Par[] = [
  ...["ink", "ink-2", "late", "risk", "ok", "met", "old", "today"].flatMap((fg) =>
    ["bg", "surface", "band"].map((bg): Par => [fg, bg, TEXTO, `texto ${fg} sobre ${bg}`]),
  ),
  ["surface", "ink", TEXTO, "tooltip y tema elegido (texto claro sobre tinta)"],
  ["today", "band", GRAFICO, "línea de hoy sobre la franja de un proyecto"],
  ...[1, 2, 3, 4, 5, 6, 7, 8].flatMap((i) => ["surface", "band"].map((bg): Par => [`p${i}`, bg, GRAFICO, `color p${i} sobre ${bg}`])),
  ...[1, 2, 3, 4, 5, 6, 7, 8].map((i): Par => ["on-p", `p${i}`, TEXTO, `monograma y ✓ sobre p${i}`]),
  ["on-p", "old", TEXTO, "monograma de proyecto en pausa"],
  ["old", "surface", GRAFICO, "barra e ícono de dato viejo"],
  ["late", "band", GRAFICO, "franja de días de retraso"],
  ["ink", "surface", GRAFICO, "anillo del color elegido en el selector"],
];
const H1_PARES: Par[] = [
  ...D2_PARES,
  ["ink-2", "surface", GRAFICO, "borde de campos y de la línea de comando"],
  ["ink-2", "band", GRAFICO, "borde de la línea de comando sobre su fondo"],
  ["ink-2", "bg", GRAFICO, "borde de campos sobre el papel"],
  ["late", "surface", GRAFICO, "borde del campo con error y del botón «Borrar»"],
  ["ink", "band", TEXTO, "token y comandos sobre la franja"],
  ["ink", "surface", GRAFICO, "borde del token y del botón principal"],
];

function luminancia(hex: string): number {
  const h = hex.replace("#", "");
  const [r, g, b] = [0, 2, 4].map((i) => Number.parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number];
  const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}
function razon(a: string, b: string): number {
  const [x, y] = [luminancia(a), luminancia(b)].sort((p, q) => q - p) as [number, number];
  return (x + 0.05) / (y + 0.05);
}

function partirArgs(s: string): string[] {
  let prof = 0;
  const out: string[] = [];
  let actual = "";
  for (const c of s) {
    if (c === "(") prof++;
    if (c === ")") prof--;
    if (c === "," && prof === 0) {
      out.push(actual.trim());
      actual = "";
    } else actual += c;
  }
  out.push(actual.trim());
  return out;
}

function hex6(v: string): string | null {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(v.trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? [...m[1]!].map((c) => c + c).join("") : m[1]!;
  return "#" + h.toUpperCase();
}

/** Lee los tokens del bloque :root[data-tema="cuaderno"] y los resuelve para un modo. */
function tokens(css: string, modo: 0 | 1): Record<string, string> {
  const bloque = /:root\[data-tema="cuaderno"\]\s*\{([^}]*)\}/.exec(css)?.[1] ?? "";
  const crudos: Record<string, string> = {};
  for (const m of bloque.matchAll(/--([\w-]+)\s*:\s*([^;]+);/g)) crudos[m[1]!] = m[2]!.trim();
  const resolver = (v: string, prof = 0): string | null => {
    if (prof > 10) return null;
    const h = hex6(v);
    if (h) return h;
    const ld = /^light-dark\((.*)\)$/s.exec(v);
    if (ld) {
      const args = partirArgs(ld[1]!);
      return resolver(args[modo] ?? "", prof + 1);
    }
    const vr = /^var\(--([\w-]+)\)$/.exec(v);
    if (vr) return crudos[vr[1]!] === undefined ? null : resolver(crudos[vr[1]!]!, prof + 1);
    return null;
  };
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(crudos)) {
    const r = resolver(v);
    if (r) out[k] = r;
  }
  return out;
}

describe("E6 contraste de Cuaderno claro y oscuro (W12)", () => {
  it("existe temas/cuaderno.css con el bloque :root[data-tema=\"cuaderno\"] y color-scheme: light dark", () => {
    expect(existsSync(CUADERNO)).toBe(true);
    const css = leer(CUADERNO);
    expect(css).toMatch(/:root\[data-tema="cuaderno"\]/);
    expect(css).toMatch(/color-scheme:\s*light dark/);
  });

  it("el port mide 60 pares (54 de D2 + 6 de H1)", () => {
    expect(D2_PARES).toHaveLength(54);
    expect(H1_PARES).toHaveLength(60);
  });

  it.each([
    ["claro", 0 as const],
    ["oscuro", 1 as const],
  ])("Cuaderno %s: todos los pares cumplen", (_nombre, modo) => {
    expect(existsSync(CUADERNO)).toBe(true);
    const t = tokens(leer(CUADERNO), modo);
    const faltan = [...new Set(H1_PARES.flatMap(([a, b]) => [a, b]))].filter((k) => !t[k]);
    expect(faltan).toEqual([]);
    const fallas = H1_PARES.filter(([fg, bg, min]) => razon(t[fg]!, t[bg]!) < min).map(
      ([fg, bg, min, que]) => `${fg}/${bg} ${razon(t[fg]!, t[bg]!).toFixed(2)} < ${min} (${que})`,
    );
    expect(fallas).toEqual([]);
  });

  it("valores de ux-tablero.md §11.3 para Cuaderno (bg, surface, band, ink, old, p7, p8)", () => {
    expect(existsSync(CUADERNO)).toBe(true);
    const claro = tokens(leer(CUADERNO), 0);
    const oscuro = tokens(leer(CUADERNO), 1);
    expect([claro.bg, oscuro.bg]).toEqual(["#FBFCFE", "#1E2A25"]);
    expect([claro.surface, oscuro.surface]).toEqual(["#FFFFFF", "#24332C"]);
    expect([claro.band, oscuro.band]).toEqual(["#F2F5FA", "#2A3B33"]);
    expect([claro.ink, oscuro.ink]).toEqual(["#1B2D5B", "#EEF2EA"]);
    expect([claro.old, oscuro.old]).toEqual(["#5E6672", "#9AA5A0"]);
    expect([claro.p7, oscuro.p7]).toEqual(["#9B2C64", "#F4A3C8"]);
    expect([claro.p8, oscuro.p8]).toEqual(["#0B6487", "#8ED3F0"]);
    // --today = tinta en Cuaderno
    expect([claro.today, oscuro.today]).toEqual([claro.ink, oscuro.ink]);
  });
});

describe("E5 sin colores literales fuera de temas/ (W12)", () => {
  it("escala.css y estilos/componentes/*.css solo usan var(--…)", () => {
    const hojas = hojasCss().filter((h) => /estilos\/(escala\.css|componentes\/)/.test(rel(h)));
    expect(hojas.length).toBeGreaterThan(1);
    const malas: string[] = [];
    for (const h of hojas) {
      const css = leer(h).replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(/#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(/g)) malas.push(`${rel(h)}: ${m[0]}`);
    }
    expect(malas).toEqual([]);
  });
});

describe("E7 movimiento solo en movimiento.css y con prefers-reduced-motion (W21)", () => {
  it("transition, animation y scroll-behavior: smooth no aparecen fuera de movimiento.css", () => {
    const hojas = hojasCss();
    expect(hojas.length).toBeGreaterThan(0);
    const malas: string[] = [];
    for (const h of hojas) {
      if (rel(h) === "estilos/movimiento.css") continue;
      const css = leer(h).replace(/\/\*[\s\S]*?\*\//g, "");
      for (const m of css.matchAll(/(?<![\w-])(transition|animation)(-[\w-]+)?\s*:|scroll-behavior\s*:\s*smooth|@keyframes/g)) malas.push(`${rel(h)}: ${m[0]}`);
    }
    expect(malas).toEqual([]);
  });

  it("movimiento.css envuelve todo en @media (prefers-reduced-motion: no-preference)", () => {
    const ruta = join(ESTILOS, "movimiento.css");
    expect(existsSync(ruta)).toBe(true);
    const css = leer(ruta).replace(/\/\*[\s\S]*?\*\//g, "").trim();
    expect(css).toMatch(/^@media\s*\(\s*prefers-reduced-motion:\s*no-preference\s*\)/);
  });
});

describe("E8 foco visible de 3 px (W21)", () => {
  it("existe :focus-visible con outline de 3px", () => {
    const todo = hojasCss().map(leer).join("\n");
    expect(todo).toMatch(/:focus-visible[^{]*\{[^}]*outline:\s*3px\s+solid/);
  });
});

describe("E12 sin url(data:) en el CSS (CSP img-src)", () => {
  it("0 apariciones", () => {
    const hojas = hojasCss();
    expect(hojas.length).toBeGreaterThan(0);
    const malas = hojas.filter((h) => /url\(\s*["']?data:/i.test(leer(h))).map(rel);
    expect(malas).toEqual([]);
  });
});
