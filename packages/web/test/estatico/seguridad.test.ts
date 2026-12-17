// E1, E2 y E13: búsquedas de seguridad en src/ (h1-web.md §7.2, W20, B8, B9).
import { describe, expect, it } from "vitest";
import { expresionEntreLlaves, fuentesTs, fuentesTsx, leer, partirComas, rel, separar } from "./fuente";

// §7.2: únicos archivos que pueden usar la prop style.
const ESTILO_PERMITIDO = [
  /^componentes\/gantt\/[^/]+\.tsx$/,
  /^componentes\/tablero\/Tarjeta\.tsx$/,
  /^componentes\/tablero\/NotaQuietud\.tsx$/,
  /^componentes\/tablero\/ParaHoy\.tsx$/,
  /^componentes\/config\/ColoresProyecto\.tsx$/,
  /^componentes\/detalle\/Historial\.tsx$/,
];

const LITERAL = /^(?:"[^"]*"|'[^']*'|`[^`$]*`)$/;
const SEGURO = /^(?:safeHref|urlEntrar)\(/;

describe("src/ existe", () => {
  it("hay fuentes TypeScript que revisar (si no, las búsquedas pasarían en vacío)", () => {
    expect(fuentesTs().length).toBeGreaterThan(0);
    expect(fuentesTsx().length).toBeGreaterThan(0);
  });
});

describe("E1 sin inyección de HTML ni evaluación de código (W20)", () => {
  it.each(["dangerouslySetInnerHTML", "innerHTML", "outerHTML", "insertAdjacentHTML", "document.write", "eval(", "new Function"])(
    "0 apariciones de %s",
    (patron) => {
      const archivos = fuentesTs();
      expect(archivos.length).toBeGreaterThan(0);
      const hallazgos = archivos.filter((a) => separar(leer(a)).sinComentarios.includes(patron)).map(rel);
      expect(hallazgos).toEqual([]);
    },
  );
});

describe("E2 sumideros de navegación (W20, B8)", () => {
  it("srcDoc, formAction y window.open no aparecen", () => {
    const archivos = fuentesTs();
    expect(archivos.length).toBeGreaterThan(0);
    const hallazgos: string[] = [];
    for (const a of archivos) {
      const { sinComentarios } = separar(leer(a));
      for (const p of ["srcDoc", "formAction", "window.open"]) if (sinComentarios.includes(p)) hallazgos.push(`${rel(a)}: ${p}`);
    }
    expect(hallazgos).toEqual([]);
  });

  it("href, xlinkHref, action y src solo reciben un literal, safeHref(…) o urlEntrar(…)", () => {
    const archivos = fuentesTs();
    expect(archivos.length).toBeGreaterThan(0);
    const malos: string[] = [];
    for (const a of archivos) {
      const { sinComentarios: t } = separar(leer(a));
      for (const m of t.matchAll(/(?<![\w.-])(href|xlinkHref|action|src)\s*=\s*([{"'])/g)) {
        if (m[2] !== "{") continue; // literal de atributo
        const expr = expresionEntreLlaves(t, m.index! + m[0].length - 1).trim();
        if (!LITERAL.test(expr) && !SEGURO.test(expr)) malos.push(`${rel(a)}: ${m[1]}={${expr}}`);
      }
    }
    expect(malos).toEqual([]);
  });

  it("location.assign, location.replace y location.href = solo con literal, safeHref(…) o urlEntrar(…)", () => {
    const archivos = fuentesTs();
    expect(archivos.length).toBeGreaterThan(0);
    const malos: string[] = [];
    for (const a of archivos) {
      const { sinComentarios: t } = separar(leer(a));
      for (const m of t.matchAll(/location\.(assign|replace)\s*\(([^)]*)\)/g)) {
        const arg = m[2]!.trim();
        if (!LITERAL.test(arg) && !SEGURO.test(arg)) malos.push(`${rel(a)}: ${m[0]}`);
      }
      for (const m of t.matchAll(/location\.href\s*=(?!=)\s*([^;\n]+)/g)) {
        const rhs = m[1]!.trim();
        if (!LITERAL.test(rhs) && !SEGURO.test(rhs)) malos.push(`${rel(a)}: ${m[0]}`);
      }
    }
    expect(malos).toEqual([]);
  });
});

describe("E13 la prop style solo en ESTILO_PERMITIDO y con valores seguros (B9)", () => {
  const VALOR_OK = [
    /^varColor\(/,
    /^pctCss\(/,
    /^`\$\{[^`]+\}(%|px)`$/, // número de logica/gantt con unidad
    /^"[^"]*"$/,
    /^'[^']*'$/,
    /^-?\d+(\.\d+)?$/,
  ];

  it("style={ solo aparece en los archivos permitidos", () => {
    const archivos = fuentesTsx();
    expect(archivos.length).toBeGreaterThan(0);
    const fuera = archivos
      .filter((a) => /\bstyle\s*=\s*\{/.test(separar(leer(a)).sinComentarios))
      .map(rel)
      .filter((r) => !ESTILO_PERMITIDO.some((re) => re.test(r)));
    expect(fuera).toEqual([]);
  });

  it("cada valor es varColor(…), pctCss(…), un número con %/px o un literal", () => {
    const archivos = fuentesTsx();
    expect(archivos.length).toBeGreaterThan(0);
    const malos: string[] = [];
    for (const a of archivos) {
      const { sinComentarios: t } = separar(leer(a));
      for (const m of t.matchAll(/\bstyle\s*=\s*\{/g)) {
        const expr = expresionEntreLlaves(t, m.index! + m[0].length - 1).trim();
        if (!expr.startsWith("{")) {
          malos.push(`${rel(a)}: style={${expr}} (debe ser un objeto literal)`);
          continue;
        }
        for (const par of partirComas(expr.slice(1, -1))) {
          const dosPuntos = par.indexOf(":");
          if (dosPuntos === -1) {
            malos.push(`${rel(a)}: ${par} (sin clave: valor)`);
            continue;
          }
          const valor = par.slice(dosPuntos + 1).trim();
          if (!VALOR_OK.some((re) => re.test(valor))) malos.push(`${rel(a)}: ${par}`);
        }
      }
    }
    expect(malos).toEqual([]);
  });
});
