import { describe, expect, it } from "vitest";
import { parseRoadmap } from "../src/index.js";

const lines = (...l: string[]) => l.join("\n");

describe("frontmatter (§2.1)", () => {
  it("lee claves, quita comentarios y espacios", () => {
    const r = parseRoadmap(
      lines("---", "proyecto:  Mi app  # nombre", "pista: api", "estado: pausado", "alcance: definido", "actualizado: 2026-12-10", "---", "# Título"),
    );
    expect(r.frontmatter).toEqual({ project: "Mi app", track: "api", status: "paused", scope: "defined", updated: "2026-12-10" });
  });

  it("usa valores por defecto sin frontmatter", () => {
    const r = parseRoadmap("# Solo título");
    expect(r.frontmatter).toEqual({ project: null, track: null, status: "active", scope: "draft", updated: null });
  });

  it("acepta espacios alrededor de los ---", () => {
    const r = parseRoadmap(lines("  ---  ", "proyecto: X", " --- "));
    expect(r.frontmatter.project).toBe("X");
  });

  it("si no se cierra, no hay frontmatter y todo es cuerpo", () => {
    const r = parseRoadmap(lines("---", "proyecto: X", "## H0 — Base", "- [x] hecha"));
    expect(r.frontmatter.project).toBeNull();
    expect(r.milestones).toHaveLength(1);
  });

  it("ignora claves desconocidas y líneas sin dos puntos", () => {
    const r = parseRoadmap(lines("---", "color: azul", "suelta", "proyecto: X", "---"));
    expect(r.frontmatter.project).toBe("X");
    expect(r.warnings).toEqual([]);
  });

  it("avisa y usa el valor por defecto si estado, alcance o fecha no son válidos", () => {
    const r = parseRoadmap(lines("---", "estado: listo", "alcance: casi", "actualizado: 2026-02-30", "---"));
    expect(r.frontmatter).toMatchObject({ status: "active", scope: "draft", updated: null });
    expect(r.warnings.map((w) => w.line)).toEqual([2, 3, 4]);
  });
});

describe("meta (§2.2)", () => {
  it("toma la primera línea de meta del cuerpo", () => {
    const r = parseRoadmap(lines("> **Meta (100 %):** terminar  ", "> **Meta:** otra"));
    expect(r.goal).toBe("terminar");
  });

  it("es null si no hay meta", () => {
    expect(parseRoadmap("# Nada").goal).toBeNull();
  });
});

describe("secciones y casillas (§2.3, §2.4)", () => {
  it("cuenta solo casillas dentro de hitos, incluidas las de ### y anidadas", () => {
    const r = parseRoadmap(
      lines(
        "- [x] antes de toda sección",
        "## H0 — Base",
        "- [x] una",
        "### Subtema",
        "  * [X] anidada",
        "## Fuera del alcance",
        "- [ ] no cuenta",
        "## H12 Lanzamiento",
        "- [ ] otra",
      ),
    );
    expect(r.milestones.map((m) => [m.id, m.name, m.tasks.map((t) => [t.text, t.done])])).toEqual([
      ["H0", "H0 — Base", [["una", true], ["anidada", true]]],
      ["H12", "H12 Lanzamiento", [["otra", false]]],
    ]);
  });

  it("no toma como hito un ## que no empieza por H y número", () => {
    const r = parseRoadmap(lines("## Hola", "- [ ] x", "## HX", "- [ ] y"));
    expect(r.milestones).toEqual([]);
  });

  it("lee peso, externo y limpia el texto", () => {
    const r = parseRoadmap(
      lines(
        "## H0",
        "- [ ] Tarea   (peso 3)  larga",
        "- [ ] Decimal (PESO 0,5)",
        "- [ ] Punto (peso 2.5) (peso 9)",
        "- [ ] Cero (peso 0)",
        "- [ ] Cliente [Externo]",
      ),
    );
    expect(r.milestones[0]?.tasks).toEqual([
      { text: "Tarea larga", done: false, weight: 3, external: false },
      { text: "Decimal", done: false, weight: 0.5, external: false },
      { text: "Punto", done: false, weight: 2.5, external: false },
      { text: "Cero", done: false, weight: 0, external: false },
      { text: "Cliente", done: false, weight: 1, external: true },
    ]);
  });
});

describe("fecha límite (§2.5)", () => {
  it("lee la fecha, firme y limpia el nombre", () => {
    const r = parseRoadmap(lines("## H1 — Entrega [límite 2027-03-15 firme]", "## H2 [LIMITE 2027-04-01]  Defensa"));
    expect(r.milestones.map((m) => [m.name, m.deadline])).toEqual([
      ["H1 — Entrega", { date: "2027-03-15", firm: true }],
      ["H2 Defensa", { date: "2027-04-01", firm: false }],
    ]);
    expect(r.warnings).toEqual([]);
  });

  it("ignora una fecha imposible con aviso y la quita del nombre", () => {
    const r = parseRoadmap(lines("## H0 Base [límite 2027-02-30]"));
    expect(r.milestones[0]).toMatchObject({ name: "H0 Base", deadline: null });
    expect(r.warnings).toHaveLength(1);
    expect(r.warnings[0]?.line).toBe(1);
  });

  it("con varias etiquetas vale la primera y avisa", () => {
    const r = parseRoadmap(lines("---", "---", "## H0 Base [límite 2027-01-31] [límite 2027-05-01]"));
    expect(r.milestones[0]).toMatchObject({ name: "H0 Base", deadline: { date: "2027-01-31", firm: false } });
    expect(r.warnings.map((w) => w.line)).toEqual([3]);
  });

  it("no interpreta la etiqueta fuera del encabezado de un hito", () => {
    const r = parseRoadmap(lines("## H0", "- [ ] Entregar [límite 2027-01-01]"));
    expect(r.milestones[0]?.tasks[0]?.text).toBe("Entregar [límite 2027-01-01]");
  });
});

describe("radar (§2.6)", () => {
  it("lee los temas de la sección de radar", () => {
    const r = parseRoadmap(
      lines("## Radar semanal", "- **Tecnologías:** React, Vite", "* **Competencia**: Foo", "texto suelto", "## Otra", "- **No:** cuenta"),
    );
    expect(r.radar).toEqual([
      { key: "Tecnologías", value: "React, Vite" },
      { key: "Competencia", value: "Foo" },
    ]);
  });
});
