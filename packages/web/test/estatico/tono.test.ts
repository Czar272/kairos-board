// E9 (W23) y la búsqueda de «Hoy toca» / «For today» (W9) en src/: sin «!», sin «¡» y sin frases de deuda.
import { describe, expect, it } from "vitest";
import { fuentesTs, fuentesTsx, leer, rel, separar, textosJsx } from "./fuente";

const PROHIBIDAS = [/te falta/i, /vas atrasado/i, /deber[ií]as/i, /hoy toca/i, /for today/i];

/** Junta todas las cadenas que salen de textos.ts: valores, objetos, arreglos y funciones con argumentos de ejemplo. */
function recolectar(valor: unknown, out: string[], visto = new Set<unknown>()) {
  if (typeof valor === "string") {
    out.push(valor);
    return;
  }
  if (valor === null || (typeof valor !== "object" && typeof valor !== "function") || visto.has(valor)) return;
  visto.add(valor);
  if (typeof valor === "function") {
    const ejemplos: unknown[][] = [
      [],
      [2],
      [1],
      [0],
      ["Proyecto de ejemplo"],
      [2, "Proyecto de ejemplo"],
      ["Proyecto de ejemplo", 2],
      [{ k: "overdue", hito: "H1", dias: 11 }, false],
      [{ k: "upcoming", hito: "H0", pista: "Pagos", firme: true, dleft: 14 }, true],
      [{ k: "at_risk", hito: "H2", dleft: 4 }, false],
      [{ k: "sin_fechas" }, false],
      [{ k: "en_pausa" }, false],
      [{ k: "terminado" }, false],
      [{ kind: "network" }],
      [{ kind: "http", status: 429, code: "rate_limited", message: null, retryAfterSeconds: 120 }],
      [{ kind: "http", status: 500, code: "internal", message: null, retryAfterSeconds: null }],
    ];
    for (const args of ejemplos) {
      try {
        recolectar((valor as (...a: unknown[]) => unknown)(...args), out, visto);
      } catch {
        // argumentos que no encajan: se ignoran
      }
    }
    return;
  }
  for (const v of Object.values(valor as Record<string, unknown>)) recolectar(v, out, visto);
}

describe("E9 tono de los textos (W23)", () => {
  it("hay textos que revisar", () => {
    expect(fuentesTs().length).toBeGreaterThan(0);
  });

  it("textos.ts: ningún «!» ni «¡» ni frases prohibidas", async () => {
    const textos = (await import("../../src/textos")) as Record<string, unknown>;
    const cadenas: string[] = [];
    recolectar(textos, cadenas);
    expect(cadenas.length).toBeGreaterThan(10);
    const malas = cadenas.filter((c) => /[!¡]/.test(c) || PROHIBIDAS.some((re) => re.test(c)));
    expect(malas).toEqual([]);
  });

  it("cadenas literales de src/**/*.{ts,tsx}: ningún «!» ni «¡» ni frases prohibidas", () => {
    const archivos = fuentesTs();
    expect(archivos.length).toBeGreaterThan(0);
    const malas: string[] = [];
    for (const a of archivos) {
      for (const c of separar(leer(a)).cadenas) {
        if (/[¡]/.test(c) || /\p{L}[^\n]*!|![^=\n]*\p{L}/u.test(c) || PROHIBIDAS.some((re) => re.test(c))) malas.push(`${rel(a)}: ${c}`);
      }
    }
    expect(malas).toEqual([]);
  });

  it("textos de JSX en src/**/*.tsx: ningún «!» ni «¡» ni frases prohibidas", () => {
    const archivos = fuentesTsx();
    expect(archivos.length).toBeGreaterThan(0);
    const malas: string[] = [];
    for (const a of archivos) {
      for (const t of textosJsx(separar(leer(a)).codigo)) {
        if (/[!¡]/.test(t) || PROHIBIDAS.some((re) => re.test(t))) malas.push(`${rel(a)}: ${t}`);
      }
    }
    expect(malas).toEqual([]);
  });
});

describe("W9 «Hoy toca» y «For today» no están en ninguna cadena de src/", () => {
  it.each([/Hoy toca/i, /For today/i])("%s", (re) => {
    const archivos = fuentesTs();
    expect(archivos.length).toBeGreaterThan(0);
    const hallazgos: string[] = [];
    for (const a of archivos) {
      const { cadenas, codigo } = separar(leer(a));
      for (const c of [...cadenas, ...textosJsx(codigo)]) if (re.test(c)) hallazgos.push(`${rel(a)}: ${c}`);
    }
    expect(hallazgos).toEqual([]);
  });
});
