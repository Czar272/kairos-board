import { describe, expect, it } from "vitest";
import * as lector from "../src/index.js";
import { parseRoadmap, summarizeProject, summarizeTrack } from "../src/index.js";
import type { Track } from "../src/index.js";

/**
 * Seguimiento del lector (.claude/disenos/seguimiento-lector.md): H3, H4, H5 y H9.
 * Los esperados salen de spec/roadmap-v1.md (§2.4, §2.5, §3 y §6), no del código.
 */

const lines = (...l: string[]) => l.join("\n");
const pista = (text: string, file = "ROADMAP.md", today = "2027-03-01") =>
  summarizeTrack(parseRoadmap(text), { file, today, detail: "full" });
const lineasAviso = (text: string) => [...new Set(parseRoadmap(text).warnings.map((w) => w.line))].sort((a, b) => a - b);

/** Las tres formas de copiar una pista que menciona H3: spread, JSON y structuredClone. */
const copias: [string, (t: Track) => Track][] = [
  ["spread", (t) => ({ ...t })],
  ["JSON", (t) => JSON.parse(JSON.stringify(t)) as Track],
  ["structuredClone", (t) => structuredClone(t)],
];

// --- H4: etiqueta mal escrita con «[» dentro (§2.5) ---
// Regla: se busca \[l[ií]mite(?!\p{L})[^\]]*\d[^\]]*\] sobre el encabezado original ([^\]] admite «[»).
// Una coincidencia que contiene una etiqueta con la sintaxis válida no avisa.

describe("H4: etiqueta de límite mal escrita con «[» dentro (§2.5)", () => {
  it("## H0 — A [límite [límite 2027-03-05] no da ningún aviso falso", () => {
    // Coincidencia: «[límite [límite 2027-03-05]». Contiene la válida «[límite 2027-03-05]»: no avisa.
    const texto = lines("## H0 — A [límite [límite 2027-03-05]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([]);
  });

  it("en ese encabezado la fecha es 2027-03-05 y el nombre queda «H0 — A [límite»", () => {
    // Nombre: el encabezado sin la etiqueta válida, espacios reducidos y sin espacios a los lados.
    const p = parseRoadmap(lines("## H0 — A [límite [límite 2027-03-05]", "- [ ] t"));
    expect(p.milestones[0]!.deadline).toEqual({ date: "2027-03-05", firm: false });
    expect(p.milestones[0]!.name).toBe("H0 — A [límite");
    // Hoy 2027-03-01 ≤ 2027-03-05 y no hay hitos anteriores: a tiempo.
    expect(pista(lines("## H0 — A [límite [límite 2027-03-05]", "- [ ] t")).milestones[0]!.deadline).toEqual({
      date: "2027-03-05",
      firm: false,
      status: "on_time",
    });
  });

  it("la interna válida en mayúsculas y firme tampoco avisa y fija una fecha firme", () => {
    // Coincidencia: «[límite [LIMITE 2027-03-05 FIRME]»; la interna cumple la sintaxis sin distinguir mayúsculas.
    const texto = lines("## H0 — A [límite [LIMITE 2027-03-05 FIRME]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toEqual({ date: "2027-03-05", firm: true });
    expect(m.name).toBe("H0 — A [límite");
  });

  it("## H0 — A [límite [2027-03-05]] avisa, no fija fecha y queda entero en el nombre", () => {
    // Coincidencia: «[límite [2027-03-05]» (tiene dígitos, se corta en el primer «]»). No contiene etiqueta válida.
    const texto = lines("## H0 — A [límite [2027-03-05]]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([1]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toBeNull();
    expect(m.name).toBe("H0 — A [límite [2027-03-05]]");
  });

  it("## H0 — A [límite 2027-03-05 [firme]] avisa, no fija fecha y queda entero en el nombre", () => {
    // Coincidencia: «[límite 2027-03-05 [firme]». Tras la fecha viene « [», no «]» ni « firme]»: no hay etiqueta válida.
    const texto = lines("## H0 — A [límite 2027-03-05 [firme]]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([1]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toBeNull();
    expect(m.name).toBe("H0 — A [límite 2027-03-05 [firme]]");
  });

  it("[límite [nota 3] tras una etiqueta válida avisa, pero la fecha sigue siendo la válida", () => {
    // Primera coincidencia: «[límite 2027-03-05]», que es la propia etiqueta válida (no es mal escrita).
    // Siguiente: «[límite [nota 3]», con el dígito 3 y sin etiqueta válida dentro → aviso en la línea 1.
    const texto = lines("## H1 — B [límite 2027-03-05] [límite [nota 3]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([1]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toEqual({ date: "2027-03-05", firm: false });
    expect(m.name).toBe("H1 — B [límite [nota 3]");
  });

  it("[límite [límite 2027-3-5] sí avisa, por la interna mal escrita, y no fija fecha", () => {
    // Coincidencia: «[límite [límite 2027-3-5]»; la fecha de un dígito no cumple \d{2}: sin etiqueta válida → aviso.
    const texto = lines("## H0 — A [límite [límite 2027-3-5]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([1]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toBeNull();
    expect(m.name).toBe("H0 — A [límite [límite 2027-3-5]");
  });

  it("un «[límite 2027-3-5» sin cerrar antes de una etiqueta válida no avisa y vale la válida", () => {
    // Coincidencia: «[límite 2027-3-5 [límite 2027-03-05]», que contiene la válida «[límite 2027-03-05]»: no avisa.
    const texto = lines("## H0 — [límite 2027-3-5 [límite 2027-03-05]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toEqual({ date: "2027-03-05", firm: false });
    expect(m.name).toBe("H0 — [límite 2027-3-5");
  });

  it("una interna con sintaxis correcta y fecha imposible es etiqueta inválida: avisa, sin fecha, y se quita", () => {
    // Coincidencia: «[límite [límite 2027-02-30]». Contiene una etiqueta con la sintaxis (no es mal escrita),
    // pero la fecha no existe: aviso por fecha inválida en la línea 1, sin fecha, y se quita del nombre.
    const texto = lines("## H0 — A [límite [límite 2027-02-30]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([1]);
    const m = parseRoadmap(texto).milestones[0]!;
    expect(m.deadline).toBeNull();
    expect(m.name).toBe("H0 — A [límite");
  });

  it("los casos mal escritos del spec siguen avisando", () => {
    for (const etiqueta of ["[límite 2027-3-5]", "[límite: 2027-03-05]", "[límite 2027-03-05 frme]", "[límite [2027-03-05]]"]) {
      expect(lineasAviso(lines(`## H0 — A ${etiqueta}`, "- [ ] t")), etiqueta).toEqual([1]);
    }
  });
});

// --- H5: pruebas que faltaban ---

describe("H5: peso fuera de rango seguido de otra etiqueta (§2.4)", () => {
  it("Tarea (peso 1000000000000000) (peso 2) pesa 1, con texto «Tarea» y un aviso en su línea", () => {
    // La primera etiqueta es inválida (≥ 10¹⁵): pesa 1 y ninguna posterior fija el peso.
    // El texto limpio quita todas las etiquetas de peso: «Tarea».
    const p = parseRoadmap(lines("## H0", "- [ ] Tarea (peso 1000000000000000) (peso 2)"));
    const t = p.milestones[0]!.tasks[0]!;
    expect(t.weight).toBe(1);
    expect(t.text).toBe("Tarea");
    expect([...new Set(p.warnings.map((w) => w.line))]).toEqual([2]);
  });
});

describe("H5: ida y vuelta exacta de pesos publicados (§3, schema weight)", () => {
  it.each([
    ["0,000000000000001", 1e-15, "1e-15"],
    ["12345678901234,5", 12345678901234.5, "12345678901234.5"],
  ])("(peso %s) se publica como %d y sobrevive a JSON sin cambiar", (n, valor, json) => {
    const t = pista(lines("## H0", `- [x] Medir (peso ${n})`));
    expect(t.weight_done).toBe(valor);
    expect(t.weight_total).toBe(valor);
    expect(t.milestones[0]!.tasks![0]!.weight).toBe(valor);
    const texto = JSON.stringify(t);
    expect(texto).toContain(`"weight":${json}`);
    expect(texto).toContain(`"weight_total":${json}`);
    expect(JSON.parse(texto)).toEqual(t);
  });

  it("el proyecto publica los mismos valores para una sola pista", () => {
    const a = pista(lines("## H0", "- [x] a (peso 0,000000000000001)"));
    const b = pista(lines("## H0", "- [ ] b (peso 12345678901234,5)"));
    expect(summarizeProject("Ejemplo", [a]).weight_total).toBe(1e-15);
    expect(summarizeProject("Ejemplo", [b]).weight_total).toBe(12345678901234.5);
  });
});

// --- H3 y H5: pistas copiadas ---

describe("H3/H5: summarizeProject con pistas copiadas (no salidas de summarizeTrack)", () => {
  // Pistas cuyos pesos tienen como mucho 15 dígitos significativos: el double publicado identifica
  // el decimal exacto, así que la aproximación de las copias coincide con el cálculo exacto.
  const a = pista(lines("## H0", "- [x] a (peso 0,000000000000005)"), "a.md");
  const b = pista(lines("## H0", "- [ ] b (peso 0,000000000000003)"), "b.md");
  const c = pista(lines("## H0", "- [x] c (peso 0,1)", "- [x] d (peso 0,2)", "- [ ] e (peso 0,18)"), "c.md");

  it("referencia exacta (§6): 5 de 8 billonésimas → 62,5 → 62 por redondeo al par", () => {
    // Σhecho = 0,000000000000005; Σtotal = 0,000000000000008; 100 × 5/8 = 62,5 → 62.
    expect(summarizeProject("Ejemplo", [a, b])).toEqual({
      name: "Ejemplo",
      scope: "draft",
      percent: 62,
      weight_done: 5e-15,
      weight_total: 8e-15,
    });
  });

  it("referencia exacta (§6): 0,1 + 0,2 de 0,48 → 62,5 → 62", () => {
    // Σhecho = 0,3; Σtotal = 0,48; 100 × 0,3 / 0,48 = 62,5 → 62. En doble: 0,1 + 0,2 = 0,30000000000000004.
    expect(summarizeProject("Ejemplo", [c])).toMatchObject({ percent: 62, weight_done: 0.3, weight_total: 0.48 });
  });

  it.each(copias)("con copias por %s el resultado es el mismo que con las originales", (_, copiar) => {
    expect(summarizeProject("Ejemplo", [a, b].map(copiar))).toEqual(summarizeProject("Ejemplo", [a, b]));
    expect(summarizeProject("Ejemplo", [c].map(copiar))).toEqual(summarizeProject("Ejemplo", [c]));
  });

  it.each(copias)("con copias por %s de pistas de 1e-15 y 12345678901234.5 tampoco cambia nada", (_, copiar) => {
    const x = pista(lines("## H0", "- [x] a (peso 0,000000000000001)", "- [ ] b (peso 0,000000000000001)"), "x.md");
    const y = pista(lines("## H0", "- [x] a (peso 12345678901234,5)", "- [ ] b (peso 12345678901234,5)"), "y.md");
    // Σhecho = 12345678901234,500000000000001; Σtotal = el doble exacto → exactamente 50 %.
    const original = summarizeProject("Ejemplo", [x, y]);
    expect(original.percent).toBe(50);
    expect(summarizeProject("Ejemplo", [x, y].map(copiar))).toEqual(original);
  });

  it("mezclar una original con una copia tampoco cambia el resultado", () => {
    expect(summarizeProject("Ejemplo", [a, structuredClone(b)])).toEqual(summarizeProject("Ejemplo", [a, b]));
  });

  it("con pesos de más de 15 dígitos en la suma, la copia da un porcentaje válido (aproximado, nunca NaN)", () => {
    // Σtotal = 999999999999999,1 (16 dígitos): el double publicado no es exacto. El resultado de la copia es
    // aproximado (JSDoc), pero debe seguir siendo un entero de 0 a 100 o null, y los pesos números finitos.
    const g = pista(lines("## H0", "- [x] a (peso 999999999999999)", "- [ ] b (peso 0,1)"), "g.md");
    for (const [, copiar] of copias) {
      const r = summarizeProject("Ejemplo", [copiar(g)]);
      expect(Number.isInteger(r.percent)).toBe(true);
      expect(r.percent!).toBeGreaterThanOrEqual(0);
      expect(r.percent!).toBeLessThanOrEqual(100);
      expect(Number.isFinite(r.weight_total)).toBe(true);
    }
  });
});

// --- H9: roundHalfEven no se exporta mientras el lector siga en 0.x ---

describe("H9: API pública del lector", () => {
  it("roundHalfEven no se exporta", () => {
    expect(Object.keys(lector)).not.toContain("roundHalfEven");
    expect("roundHalfEven" in lector).toBe(false);
  });

  it("siguen exportándose parseRoadmap, isValidDate, summarizeTrack y summarizeProject", () => {
    for (const n of ["parseRoadmap", "isValidDate", "summarizeTrack", "summarizeProject"]) {
      expect(typeof (lector as Record<string, unknown>)[n], n).toBe("function");
    }
  });
});
