import { describe, expect, it } from "vitest";
import { isValidDate, parseRoadmap, summarizeProject, summarizeTrack } from "../src/index.js";

/**
 * Aclaraciones compatibles de roadmap/v1 (frente B): .claude/disenos/spec-v1-aclaraciones.md
 * y la sección «Frente B» de cli-h0-auditoria-decisiones.md. Lo que cabe en un caso público
 * está en spec/casos/19 a 31; aquí va lo que no cabe o necesita mirar detalles internos.
 */

const lines = (...l: string[]) => l.join("\n");
const track = (text: string, detail: "summary" | "full" = "summary", today = "2027-03-15") =>
  summarizeTrack(parseRoadmap(text), { file: "ROADMAP.md", today, detail });
const lineasAviso = (text: string) => [...new Set(parseRoadmap(text).warnings.map((w) => w.line))].sort((a, b) => a - b);

describe("fechas válidas: años 0001 a 9999, gregoriano proléptico", () => {
  it.each([
    ["0001-01-01", true], // Date.UTC convierte el año 1 en 1901: hay que usar setUTCFullYear
    ["0099-12-31", true], // años 0 a 99: mismo problema de Date.UTC
    ["0004-02-29", true], // 4 es bisiesto (divisible entre 4, no entre 100)
    ["0100-02-29", false], // 100 no es bisiesto (divisible entre 100, no entre 400)
    ["0400-02-29", true], // 400 sí es bisiesto
    ["1900-02-29", false],
    ["2000-02-29", true],
    ["2028-02-29", true],
    ["2027-02-29", false],
    ["9999-12-31", true],
    ["0000-01-01", false], // el año 0000 está fuera de rango
    ["0000-02-29", false],
    ["2027-02-30", false],
    ["2027-04-31", false],
    ["2027-13-01", false],
    ["2027-00-10", false],
    ["2027-01-00", false],
  ])("isValidDate(%s) es %s", (fecha, esperado) => {
    expect(isValidDate(fecha)).toBe(esperado);
  });

  it("una fecha límite en el año 0001 se lee sin aviso y queda vencida", () => {
    const texto = lines("## H0 — Origen [límite 0001-01-01]", "- [ ] t");
    expect(lineasAviso(texto)).toEqual([]);
    expect(track(texto).milestones[0]!.deadline).toEqual({ date: "0001-01-01", firm: false, status: "overdue" });
  });

  it("el día límite exacto en 9999-12-31 cuenta como a tiempo", () => {
    const texto = lines("## H0 — Fin [límite 9999-12-31]", "- [ ] t");
    expect(track(texto, "summary", "9999-12-31").milestones[0]!.deadline?.status).toBe("on_time");
  });
});

describe("aritmética decimal exacta de los pesos (§3)", () => {
  it("0,1 + 0,2 hechas publica 0.3 y no 0.30000000000000004", () => {
    const t = track(lines("## H0", "- [x] a (peso 0,1)", "- [x] b (peso 0,2)"));
    expect(t.weight_done).toBe(0.3);
    expect(t.weight_total).toBe(0.3);
    expect(t.milestones[0]!.weight_done).toBe(0.3);
    expect(JSON.stringify(t)).not.toContain("0.30000000000000004");
  });

  it("0,5 / 0,8 = 62,5 → 62 (en double daría 63)", () => {
    // hechas 0,1 + 0,4 = 0,5; total 0,5 + 0,2 + 0,1 = 0,8 (double: 0.7999999999999999)
    const t = track(lines("## H0", "- [x] a (peso 0,1)", "- [x] b (peso 0,4)", "- [ ] c (peso 0,2)", "- [ ] d (peso 0,1)"));
    expect(t.percent).toBe(62);
    expect(t.weight_total).toBe(0.8);
  });

  it("0,9 / 2,4 = 37,5 → 38 (en double daría 37)", () => {
    // hechas 0,1 + 0,8 = 0,9; pendientes 0,7 + 0,8 = 1,5; total 2,4
    const t = track(lines("## H0", "- [x] a (peso 0,1)", "- [x] b (peso 0,8)", "- [ ] c (peso 0,7)", "- [ ] d (peso 0,8)"));
    expect(t.percent).toBe(38);
    expect(t.weight_done).toBe(0.9);
    expect(t.weight_total).toBe(2.4);
  });

  it("los pesos enteros siguen redondeando igual: 1 de 8 = 12,5 → 12", () => {
    const t = track(lines("## H0", ...Array.from({ length: 8 }, (_, i) => `- [${i < 1 ? "x" : " "}] t${i}`)));
    expect(t.percent).toBe(12);
  });

  it("(peso 0,10) vale 0.1 y (peso 007) vale 7", () => {
    const t = track(lines("## H0", "- [ ] a (peso 0,10)", "- [ ] b (peso 007)"), "full");
    expect(t.milestones[0]!.tasks!.map((x) => x.weight)).toEqual([0.1, 7]);
    expect(t.weight_total).toBe(7.1);
  });

  it("acepta punto y coma como separador decimal con el mismo valor", () => {
    const t = track(lines("## H0", "- [x] a (peso 0.1)", "- [x] b (peso 0,2)"));
    expect(t.weight_done).toBe(0.3);
  });

  it("con detalle full, ninguna casilla lleva propiedades internas como weightExact", () => {
    const t = track(lines("## H0", "- [x] a (peso 0,1)", "- [ ] b"), "full");
    for (const tarea of t.milestones[0]!.tasks!) {
      expect(Object.keys(tarea).sort()).toEqual(["done", "external", "text", "weight"]);
    }
  });

  it("el proyecto suma las pistas con aritmética exacta: 0,1 + 0,2 → 0.3", () => {
    const a = track(lines("## H0", "- [x] a (peso 0,1)"));
    const b = track(lines("## H0", "- [x] b (peso 0,2)"));
    const p = summarizeProject("Huerto", [a, b]);
    expect(p.weight_done).toBe(0.3);
    expect(p.weight_total).toBe(0.3);
    expect(p.percent).toBe(100);
  });

  it("el proyecto redondea al par con la suma exacta: 0,5 / 0,8 → 62", () => {
    // pista a: hecha 0,1 + 0,4; pista b: pendientes 0,2 + 0,1
    const a = track(lines("## H0", "- [x] a (peso 0,1)", "- [x] b (peso 0,4)"));
    const b = track(lines("## H0", "- [ ] c (peso 0,2)", "- [ ] d (peso 0,1)"));
    expect(summarizeProject("Huerto", [a, b]).percent).toBe(62);
  });
});

describe("pesos fuera de rango (frente B)", () => {
  it.each([
    ["1000000000000000", "≥ 1e15"],
    ["99999999999999999999", "20 dígitos"],
    ["0,1234567890123456", "16 dígitos significativos"],
    ["123456789012345,6", "16 dígitos significativos"],
  ])("(peso %s) es inválido (%s): pesa 1, se quita del texto y avisa", (n) => {
    const p = parseRoadmap(lines("## H0", `- [ ] Medir (peso ${n}) ya`));
    const tarea = p.milestones[0]!.tasks[0]!;
    expect(tarea.weight).toBe(1);
    expect(tarea.text).toBe("Medir ya");
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
    expect(p.warnings[0]!.message).toMatch(/fuera de rango/i);
  });

  it.each([
    ["999999999999999", 999999999999999], // 15 dígitos y < 1e15
    ["0,000000000000001", 1e-15], // 1 dígito significativo: los ceros a la izquierda no cuentan
    ["12345678901234,5", 12345678901234.5], // 15 dígitos significativos
  ])("(peso %s) es válido, sin aviso", (n, esperado) => {
    const p = parseRoadmap(lines("## H0", `- [ ] Medir (peso ${n})`));
    expect(p.milestones[0]!.tasks[0]!.weight).toBe(esperado);
    expect(p.warnings).toEqual([]);
  });

  it("el porcentaje nunca es null ni NaN si hay peso total > 0, aun con pesos enormes", () => {
    const filas = Array.from({ length: 50 }, (_, i) => `- [${i % 2 ? "x" : " "}] t${i} (peso 999999999999999)`);
    const t = track(lines("## H0", ...filas));
    expect(t.percent).toBe(50); // 25 de 50 con el mismo peso
    expect(Number.isFinite(t.weight_total)).toBe(true);
  });
});

describe("BOM y fines de línea (§1.1)", () => {
  it("BOM seguido de ## H0 en la línea 1 da un hito (R5)", () => {
    const p = parseRoadmap("\uFEFF## H0 — A\n- [ ] t");
    expect(p.milestones.map((m) => m.name)).toEqual(["H0 — A"]);
    expect(p.milestones[0]!.tasks).toHaveLength(1);
  });

  it("BOM seguido de la meta en la línea 1 da la meta", () => {
    expect(parseRoadmap("\uFEFF> **Meta:** Terminar\n").goal).toBe("Terminar");
  });

  it("BOM seguido de frontmatter sigue funcionando y no altera la numeración", () => {
    const p = parseRoadmap("\uFEFF---\nestado: xyz\n---\n## H0\n- [ ] t");
    expect(p.frontmatter.status).toBe("active");
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
  });

  it("un CR suelto termina la línea", () => {
    const p = parseRoadmap("## H0\r- [x] A\r- [ ] B\r");
    expect(p.milestones.map((m) => m.tasks.map((t) => t.text))).toEqual([["A", "B"]]);
  });

  it("los avisos cuentan las líneas terminadas en CR suelto", () => {
    // línea 1 H0 (CR), 2 casilla (CRLF), 3 H1 con fecha imposible (LF)
    expect(lineasAviso("## H0\r- [ ] a\r\n## H1 [límite 2027-02-30]\n- [ ] b")).toEqual([3]);
  });

  it("«abc\\r\\r\\n» son dos líneas: la segunda vacía", () => {
    // líneas: 1 «abc» (CR suelto), 2 «» (CRLF), 3 el hito; si \r\r\n fuera un solo salto, sería la 2
    expect(lineasAviso("abc\r\r\n## H0 [límite 2027-02-30]")).toEqual([3]);
  });

  it("U+2028 y U+2029 no cortan la línea: son espacio en blanco y se reducen", () => {
    const p = parseRoadmap("## H0\n- [ ] A\u2028B\n- [ ] C\u2029 D");
    expect(p.milestones[0]!.tasks.map((t) => t.text)).toEqual(["A B", "C D"]);
  });

  it("U+0085 no es espacio en blanco: antes de la casilla, no es casilla", () => {
    const p = parseRoadmap("## H0\n\u0085- [ ] A\n- [ ] B");
    expect(p.milestones[0]!.tasks.map((t) => t.text)).toEqual(["B"]);
  });
});

describe("espacios, dígitos y \\b (§1.1, §2.3)", () => {
  it("## seguido de tabulación abre sección; ##H0 y ### H0 no", () => {
    const p = parseRoadmap(lines("##\tH0 — A", "- [ ] a", "##H1 — B", "- [ ] b", "### H2 — C", "- [ ] c"));
    expect(p.milestones.map((m) => m.id)).toEqual(["H0"]);
    expect(p.milestones[0]!.tasks.map((t) => t.text)).toEqual(["a", "b", "c"]);
  });

  it("«## » sin título cierra el hito anterior: es otra sección", () => {
    const p = parseRoadmap(lines("## H0", "- [ ] a", "## ", "- [ ] b"));
    expect(p.milestones[0]!.tasks.map((t) => t.text)).toEqual(["a"]);
  });

  it("«##» solo no abre sección", () => {
    const p = parseRoadmap(lines("## H0", "- [ ] a", "##", "- [ ] b"));
    expect(p.milestones[0]!.tasks.map((t) => t.text)).toEqual(["a", "b"]);
  });

  it("## H2a no es hito y ## H2ñ sí", () => {
    const p = parseRoadmap(lines("## H2a", "- [ ] a", "## H2ñ — X", "- [ ] b"));
    expect(p.milestones.map((m) => [m.id, m.name])).toEqual([["H2", "H2ñ — X"]]);
  });
});

describe("etiqueta de límite mal escrita (§2.5)", () => {
  it.each([
    ["[límite 2027-3-5]", true],
    ["[límite: 2027-03-05]", true],
    ["[límite 2027-03-05 frme]", true],
    ["[LIMITE 2027/03/05]", true],
    ["[límite de cuota]", false], // sin dígito
    ["[límites 2 cuotas]", false], // «límite» seguido de letra
    ["[ límite 2027-04-01]", false], // espacio tras «[»
    ["[LIMITE  2027-05-01  FIRME ]", false], // válida
  ])("%s → aviso: %s", (etiqueta, avisa) => {
    const texto = lines("## H0 — A " + etiqueta, "- [ ] t");
    expect(lineasAviso(texto)).toEqual(avisa ? [1] : []);
  });

  it("la mal escrita queda en el nombre y no fija fecha", () => {
    const p = parseRoadmap(lines("## H0 — A [límite 2027-3-5]", "- [ ] t"));
    expect(p.milestones[0]!.name).toBe("H0 — A [límite 2027-3-5]");
    expect(p.milestones[0]!.deadline).toBeNull();
  });

  it("en una casilla es texto normal, sin aviso", () => {
    expect(lineasAviso(lines("## H0", "- [ ] Revisar [límite 2027-3-5]"))).toEqual([]);
  });
});

describe("casilla sin texto (§2.4)", () => {
  it("«- [ ]⇥» es casilla de texto vacío y avisa", () => {
    const p = parseRoadmap(lines("## H0", "- [ ]\t"));
    expect(p.milestones[0]!.tasks).toEqual([{ text: "", done: false, weight: 1, external: false }]);
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
  });

  it("«- [x] (peso 2)» es casilla hecha de peso 2 sin texto y avisa", () => {
    const p = parseRoadmap(lines("## H0", "- [x] (peso 2)"));
    expect(p.milestones[0]!.tasks[0]).toMatchObject({ text: "", done: true, weight: 2 });
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
  });

  it("«- [ ] [externo]» es externa sin texto: aparece «» en external_pending y avisa", () => {
    const texto = lines("## H0", "- [ ] [externo]");
    expect(track(texto).external_pending).toEqual([""]);
    expect(lineasAviso(texto)).toEqual([2]);
  });

  it("«- [ ] » fuera de un hito no cuenta ni avisa", () => {
    expect(lineasAviso(lines("# Título", "- [ ] ", "## H0", "- [ ] t"))).toEqual([]);
  });
});

describe("claves del frontmatter (§2.1)", () => {
  it("ESTADO en mayúsculas se ignora con aviso", () => {
    const p = parseRoadmap(lines("---", "ESTADO: pausado", "---"));
    expect(p.frontmatter.status).toBe("active");
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
  });

  it("estado: xyz / estado: activo → active; solo avisa la repetida", () => {
    const p = parseRoadmap(lines("---", "estado: xyz", "estado: activo", "---"));
    expect(p.frontmatter.status).toBe("active");
    expect([...new Set(p.warnings.map((w) => w.line))]).toEqual([3]);
  });

  it("estado: pausado / estado: xyz → valor por defecto, aviso en la segunda", () => {
    const p = parseRoadmap(lines("---", "estado: pausado", "estado: xyz", "---"));
    expect(p.frontmatter.status).toBe("active");
    expect([...new Set(p.warnings.map((w) => w.line))]).toEqual([3]);
  });

  it("pista: A / pista: → null (vale la última, vacía) con aviso de repetida", () => {
    const p = parseRoadmap(lines("---", "pista: A", "pista:", "---"));
    expect(p.frontmatter.track).toBeNull();
    expect(p.warnings.map((w) => w.line)).toEqual([3]);
  });

  it("una clave desconocida repetida no avisa", () => {
    expect(parseRoadmap(lines("---", "color: azul", "color: rojo", "---")).warnings).toEqual([]);
  });

  it("actualizado vacío → null con aviso", () => {
    const p = parseRoadmap(lines("---", "actualizado:", "---"));
    expect(p.frontmatter.updated).toBeNull();
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
  });
});

describe("claves del radar (§2.6)", () => {
  it.each([
    ["- **A: :** x", { key: "A", value: "x" }],
    ["- **A:** **B:** c", { key: "A", value: "**B:** c" }],
    ["- **Sin valor**", { key: "Sin valor", value: "" }],
    ["- **Valor**   con  espacios   ", { key: "Valor", value: "con  espacios" }], // los internos no se reducen
  ])("%s", (linea, tema) => {
    expect(parseRoadmap(lines("## Radar", linea)).radar).toEqual([tema]);
  });

  it("una clave vacía no es tema y avisa", () => {
    const p = parseRoadmap(lines("## Radar", "- **:** x", "- ** ** y"));
    expect(p.radar).toEqual([]);
    expect(p.warnings.map((w) => w.line)).toEqual([2, 3]);
  });
});
