// L18–L21: colores de proyecto (h1-web.md §5.9, W16, B9).
// Los vectores del diseño los recalculé a mano con el algoritmo descrito (FNV-1a 32 bits + fmix32 de Murmur3,
// sondeo lineal mod 8) en un script aparte: coinciden con la tabla de §5.9.
import { describe, expect, it } from "vitest";
import { coloresAlAzar, coloresPorDefecto, hashId, PALETA, resolverColores, varColor } from "../../src/logica/colores";

const CUATRO = ["p_abcdefghijklmnop", "p_qrstuvwxyz234567", "p_mnbvcxzlkjhgfdsa", "p_poiuytrewq765432"];
const OCHO = "abcdefgh".split("").map((c) => "p_" + c.repeat(16));
const NUEVE = [...OCHO, "p_" + "i".repeat(16)];

/** Generador determinista (mulberry32) para los casos «al azar con semilla». */
function semilla(s: number): () => number {
  let a = s >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function idAlAzar(r: () => number): string {
  const abc = "abcdefghijklmnopqrstuvwxyz234567";
  let s = "p_";
  for (let i = 0; i < 16; i++) s += abc[Math.floor(r() * 32)];
  return s;
}

describe("PALETA", () => {
  it("8 colores en el orden de UX §11.2", () => {
    expect([...PALETA]).toEqual(["Cobalto", "Ciruela", "Petróleo", "Violeta", "Cobre", "Pizarra", "Frambuesa", "Océano"]);
  });
});

describe("L18 hashId y coloresPorDefecto (vectores de §5.9)", () => {
  it("hashId de los 4 ids de ejemplo", () => {
    // Valores calculados con el algoritmo de §5.9 (h ^= c; h = imul(h, 0x01000193); luego fmix32).
    expect(CUATRO.map(hashId)).toEqual([4054121731, 1025897522, 1852693885, 3487378016]);
  });

  it("hashId es un entero sin signo de 32 bits", () => {
    for (const id of [...CUATRO, ...OCHO, "", "ñandú", "😀"]) {
      const h = hashId(id);
      expect(Number.isInteger(h)).toBe(true);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(h).toBeLessThan(2 ** 32);
    }
  });

  it("4 ids → 4, 3, 6, 1", () => {
    // 4054121731 % 8 = 3 → 4; 1025897522 % 8 = 2 → 3; 1852693885 % 8 = 5 → 6; 3487378016 % 8 = 0 → 1
    const c = coloresPorDefecto(CUATRO);
    expect(CUATRO.map((id) => c[id])).toEqual([4, 3, 6, 1]);
  });

  it("8 ids a–h → 1, 2, 6, 7, 8, 3, 4, 5 (sin repetir)", () => {
    const c = coloresPorDefecto(OCHO);
    expect(OCHO.map((id) => c[id])).toEqual([1, 2, 6, 7, 8, 3, 4, 5]);
  });

  it("el 9.º empieza un ciclo nuevo → 4", () => {
    const c = coloresPorDefecto(NUEVE);
    expect(NUEVE.map((id) => c[id])).toEqual([1, 2, 6, 7, 8, 3, 4, 5, 4]);
  });

  it("es determinista", () => {
    expect(coloresPorDefecto(CUATRO)).toEqual(coloresPorDefecto([...CUATRO]));
  });
});

describe("L19 coloresPorDefecto sin repetir con ≤ 8 ids", () => {
  it("100 conjuntos al azar (semilla fija) de 1 a 8 ids", () => {
    const r = semilla(20261216);
    for (let caso = 0; caso < 100; caso++) {
      const n = 1 + Math.floor(r() * 8);
      const ids = new Set<string>();
      while (ids.size < n) ids.add(idAlAzar(r));
      const lista = [...ids];
      const c = coloresPorDefecto(lista);
      const valores = lista.map((id) => c[id]);
      expect(new Set(valores).size).toBe(n);
      for (const v of valores) expect(v).toBeGreaterThanOrEqual(1);
      for (const v of valores) expect(v).toBeLessThanOrEqual(8);
    }
  });
});

describe("L20 resolverColores (B9)", () => {
  const defecto = coloresPorDefecto(CUATRO);

  it("sin elegidos → los de por defecto", () => {
    expect(resolverColores(CUATRO, undefined)).toEqual(defecto);
  });

  it("elegidos válidos se respetan, y pueden repetirse", () => {
    const r = resolverColores(CUATRO, { [CUATRO[0]!]: 5, [CUATRO[1]!]: 5 });
    expect(r[CUATRO[0]!]).toBe(5);
    expect(r[CUATRO[1]!]).toBe(5);
    expect(r[CUATRO[2]!]).toBe(defecto[CUATRO[2]!]);
    expect(r[CUATRO[3]!]).toBe(defecto[CUATRO[3]!]);
  });

  it.each([
    ["0", 0],
    ["9", 9],
    ["2.5", 2.5],
    ["el texto \"3\"", "3"],
    ["el texto \"1); background: red\"", "1); background: red"],
    ["null", null],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["−1", -1],
    ["un objeto", { valueOf: (): number => 3 }],
  ])("elegido inválido (%s) → el de por defecto", (_n, valor) => {
    const elegidos = { [CUATRO[0]!]: valor } as unknown as Record<string, 1>;
    const r = resolverColores(CUATRO, elegidos);
    expect(r[CUATRO[0]!]).toBe(defecto[CUATRO[0]!]);
  });

  it("el por defecto se calcula sobre todos los ids aunque haya elegidos", () => {
    const r = resolverColores(CUATRO, { [CUATRO[0]!]: 8 });
    expect(r[CUATRO[1]!]).toBe(defecto[CUATRO[1]!]);
  });

  it("varColor de cualquier resultado es var(--p1..8) o var(--old)", () => {
    const sucios = { [CUATRO[0]!]: "1); background: red", [CUATRO[1]!]: 9, [CUATRO[2]!]: 7 } as unknown as Record<string, 1>;
    const r = resolverColores(CUATRO, sucios);
    for (const id of CUATRO) expect(varColor(r[id]!)).toMatch(/^var\(--(p[1-8]|old)\)$/);
  });

  it("varColor(4) → var(--p4)", () => {
    expect(varColor(4)).toBe("var(--p4)");
    expect(varColor(1)).toBe("var(--p1)");
    expect(varColor(8)).toBe("var(--p8)");
  });
});

describe("L21 coloresAlAzar", () => {
  it("con un aleatorio fijo es determinista", () => {
    expect(coloresAlAzar(CUATRO, semilla(7))).toEqual(coloresAlAzar(CUATRO, semilla(7)));
  });

  it("sin repetir con ≤ 8 ids y valores 1..8", () => {
    for (const n of [1, 4, 8]) {
      const ids = OCHO.slice(0, n);
      const c = coloresAlAzar(ids, semilla(n));
      const v = ids.map((id) => c[id]!);
      expect(new Set(v).size).toBe(n);
      for (const x of v) expect(x >= 1 && x <= 8 && Number.isInteger(x)).toBe(true);
    }
  });

  it("con los 8 ids asigna una permutación de 1..8", () => {
    const c = coloresAlAzar(OCHO, semilla(3));
    expect(OCHO.map((id) => c[id]).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it("con más de 8 asigna en ciclo (el 9.º repite el color del 1.º)", () => {
    const c = coloresAlAzar(NUEVE, semilla(11));
    expect(c[NUEVE[8]!]).toBe(c[NUEVE[0]!]);
  });

  it("con aleatorio siempre 0 todavía devuelve una permutación válida", () => {
    const c = coloresAlAzar(OCHO, () => 0);
    expect(OCHO.map((id) => c[id]).sort()).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });
});
