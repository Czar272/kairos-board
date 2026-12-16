// Pruebas de snapshot.ts: buildSnapshot (diseño cli-h0 §1.3, §1.8, §2, §3.2, casos S1–S14 y S20–S22 de §5.4;
// cli-h0-seguridad.md §7: aviso cuando el nombre sale de la carpeta).
import { READER_NAME, READER_VERSION, parseRoadmap } from "@kairos-board/roadmap";
import type { Snapshot } from "@kairos-board/roadmap";
import { describe, expect, it } from "vitest";
import { buildSnapshot, type BuildInput, type BuildResult } from "../src/snapshot.js";
import { roadmapTemplate } from "../src/template.js";
import { AHORA, DESFASE, EJEMPLO_ROADMAP, GENERADO_ESPERADO, leerEjemplo, validarConSchema } from "./ayuda.js";

function construir(cambios: Partial<BuildInput> = {}): BuildResult {
  return buildSnapshot({
    tracks: [{ file: "ROADMAP.md", text: EJEMPLO_ROADMAP }],
    rootName: "mi-proyecto",
    detail: "summary",
    now: AHORA,
    offsetMinutes: DESFASE,
    ...cambios,
  });
}

function exito(r: BuildResult): { snapshot: Snapshot; notes: string[] } {
  if (!r.ok) throw new Error(`se esperaba ok y llegó ${JSON.stringify(r.error)}`);
  return { snapshot: r.snapshot, notes: r.notes };
}

const AVISO_CARPETA = (n: string) =>
  `el proyecto se llama «${n}» por el nombre de la carpeta; ponle «proyecto:» en el ROADMAP si prefieres otro nombre en el tablero.`;

async function ejemploConVersionDelLector(nombre: "snapshot-summary.json" | "snapshot-full.json") {
  const e = await leerEjemplo(nombre);
  // Los ejemplos dicen 0.1.0; el contrato es que reader.version = versión del paquete del lector.
  e.reader.version = READER_VERSION;
  return e;
}

describe("buildSnapshot con el ejemplo del spec", () => {
  it("S1: summary es igual a spec/ejemplos/snapshot-summary.json", async () => {
    const { snapshot, notes } = exito(construir({ commit: "a1b2c3d" }));
    // now = 16:00Z y offset -360 → generated_at 10:00-06:00, igual que el ejemplo.
    expect(snapshot).toEqual(await ejemploConVersionDelLector("snapshot-summary.json"));
    expect(notes).toEqual([]);
  });

  it("S2: full es igual a spec/ejemplos/snapshot-full.json", async () => {
    const { snapshot } = exito(construir({ commit: "a1b2c3d", detail: "full" }));
    expect(snapshot).toEqual(await ejemploConVersionDelLector("snapshot-full.json"));
  });

  it("el snapshot valida con el schema real en summary y full", async () => {
    for (const detail of ["summary", "full"] as const) {
      const { snapshot } = exito(construir({ detail, commit: "a1b2c3d" }));
      const v = await validarConSchema(snapshot);
      expect(v.errores).toBeNull();
      expect(v.ok).toBe(true);
    }
  });

  it("reader usa las constantes del lector", () => {
    const { snapshot } = exito(construir());
    expect(snapshot.reader).toEqual({ name: READER_NAME, version: READER_VERSION, format: "roadmap/v1" });
    expect(snapshot.schema).toBe("kairos.snapshot/v1");
    expect(snapshot.generated_at).toBe(GENERADO_ESPERADO);
    expect(snapshot.today).toBe("2026-12-16");
  });

  it("orden de claves de §1.8, con commit", () => {
    const { snapshot } = exito(construir({ commit: "a1b2c3d" }));
    expect(Object.keys(snapshot)).toEqual([
      "schema", "generated_at", "today", "detail", "reader", "commit", "project", "tracks", "warnings",
    ]);
  });

  it("S3: sin commit no existe la clave commit (no es null)", () => {
    const { snapshot } = exito(construir());
    expect("commit" in snapshot).toBe(false);
    expect(JSON.stringify(snapshot)).not.toContain('"commit"');
    expect(Object.keys(snapshot)).toEqual([
      "schema", "generated_at", "today", "detail", "reader", "project", "tracks", "warnings",
    ]);
  });

  it("warnings siempre está presente, aunque esté vacío", () => {
    const { snapshot } = exito(construir());
    expect(snapshot.warnings).toEqual([]);
  });

  it("--today cambia today y los estados, no generated_at", () => {
    const { snapshot } = exito(construir({ today: "2026-01-01" }));
    expect(snapshot.today).toBe("2026-01-01");
    expect(snapshot.generated_at).toBe(GENERADO_ESPERADO);
  });

  it("S20: today 2027-02-01 → H0 vencido y H1 en riesgo por la cascada", () => {
    // H0 vence el 2027-01-31 y está incompleto → overdue; H1 (2027-03-15) tiene un hito anterior vencido → at_risk.
    const { snapshot } = exito(construir({ today: "2027-02-01" }));
    expect(snapshot.tracks[0]!.milestones.map((m) => m.deadline?.status)).toEqual(["overdue", "at_risk"]);
  });

  it("el día límite exacto cuenta como a tiempo", () => {
    const { snapshot } = exito(construir({ today: "2027-01-31" }));
    expect(snapshot.tracks[0]!.milestones.map((m) => m.deadline?.status)).toEqual(["on_time", "on_time"]);
  });

  it("today se calcula con el desfase: 03:00Z con -360 es el día anterior", () => {
    const { snapshot } = exito(construir({ now: new Date("2026-12-16T03:00:00Z") }));
    expect(snapshot.today).toBe("2026-12-15");
    expect(snapshot.generated_at).toBe("2026-12-15T21:00:00-06:00");
  });

  it("S21: con summary ningún hito tiene la clave tasks", () => {
    const { snapshot } = exito(construir());
    for (const m of snapshot.tracks[0]!.milestones) expect("tasks" in m).toBe(false);
  });

  it("S22: CRLF y BOM dan el mismo snapshot que LF sin BOM", () => {
    const lf = exito(construir()).snapshot;
    const crlf = exito(construir({ tracks: [{ file: "ROADMAP.md", text: "\uFEFF" + EJEMPLO_ROADMAP.replace(/\n/g, "\r\n") }] })).snapshot;
    expect(crlf).toEqual(lf);
  });
});

describe("buildSnapshot: nombre del proyecto (§1.3, D9, spec §2.1)", () => {
  it("S4: la plantilla de init: 0 avisos y los valores de §1.6", async () => {
    const { snapshot, notes } = exito(
      construir({ tracks: [{ file: "ROADMAP.md", text: roadmapTemplate("Mi proyecto", "2026-12-16") }] }),
    );
    expect(snapshot.warnings).toEqual([]);
    expect(notes).toEqual([]);
    expect(snapshot.project).toEqual({ name: "Mi proyecto", scope: "draft", percent: 0, weight_done: 0, weight_total: 5 });
    const t = snapshot.tracks[0]!;
    expect(t.status).toBe("active");
    expect(t.scope).toBe("draft");
    expect(t.updated).toBe("2026-12-16");
    expect(t.goal).toBe("describe qué significa terminar este proyecto.");
    expect(t.milestones.map((m) => [m.name, m.done, m.total, m.weight_done, m.weight_total, m.deadline])).toEqual([
      ["H0 — Primer hito", 0, 3, 0, 4, null],
      ["H1 — Segundo hito", 0, 1, 0, 1, null],
    ]);
    expect(t.next).toEqual({ milestone: "H0 — Primer hito", task: "Primera tarea", waiting_on: [], meanwhile: null });
    expect(t.external_pending).toEqual(["Algo que depende de otra persona"]);
    expect(t.radar).toEqual([]);
    expect((await validarConSchema(snapshot)).ok).toBe(true);
  });

  it("S5: archivo vacío → avance nulo, sin hitos, nombre de la raíz y nota de «no tiene hitos»", async () => {
    const { snapshot, notes } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: "" }] }));
    expect(snapshot.project.name).toBe("mi-proyecto");
    expect(snapshot.project.percent).toBeNull();
    expect(snapshot.tracks[0]!.percent).toBeNull();
    expect(snapshot.tracks[0]!.milestones).toEqual([]);
    expect(snapshot.tracks[0]!.next).toEqual({ milestone: null, task: null, waiting_on: [], meanwhile: null });
    expect(notes).toContainEqual(
      expect.stringContaining("ROADMAP.md no tiene hitos (líneas «## H0 …»), así que su avance queda vacío."),
    );
    expect((await validarConSchema(snapshot)).ok).toBe(true);
  });

  it("S6: pista sin proyecto: → nombre de la raíz, con el aviso de seguridad §7", () => {
    const { snapshot, notes } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: "## H0 — Base\n- [ ] t\n" }] }));
    expect(snapshot.project.name).toBe("mi-proyecto");
    expect(notes).toContainEqual(expect.stringContaining(AVISO_CARPETA("mi-proyecto")));
  });

  it("con proyecto: no se avisa del nombre de la carpeta", () => {
    const { notes } = exito(construir());
    expect(notes.join("\n")).not.toContain("por el nombre de la carpeta");
  });

  it("frontmatter sin cerrar → no hay proyecto: y se usa la raíz (spec §2.1)", () => {
    const { snapshot } = exito(
      construir({ tracks: [{ file: "ROADMAP.md", text: "---\nproyecto: Otro\n\n## H0 — Base\n- [x] t\n" }] }),
    );
    expect(snapshot.project.name).toBe("mi-proyecto");
    expect(snapshot.project.percent).toBe(100);
  });

  it("nombre de la raíz con Unicode", () => {
    const { snapshot } = exito(construir({ rootName: "Año ñandú — 2027", tracks: [{ file: "ROADMAP.md", text: "" }] }));
    expect(snapshot.project.name).toBe("Año ñandú — 2027");
  });

  it("S7: dos pistas del mismo proyecto → suma de pesos y orden de entrada", () => {
    // web: 1 de 4 (peso 1 de 4); api: 2 de 2 con peso 3 hecho → total 4/7 = 57,14 → 57.
    const web = "---\nproyecto: A\npista: web\nalcance: definido\n---\n## H0 — W\n- [x] a\n- [ ] b\n- [ ] c\n- [ ] d\n";
    const api = "---\nproyecto: A\npista: api\nalcance: definido\n---\n## H0 — P\n- [x] e (peso 2)\n- [x] f\n";
    const { snapshot, notes } = exito(
      construir({ tracks: [{ file: "web/ROADMAP.md", text: web }, { file: "api/ROADMAP.md", text: api }] }),
    );
    expect(snapshot.tracks.map((t) => t.file)).toEqual(["web/ROADMAP.md", "api/ROADMAP.md"]);
    expect(snapshot.project).toEqual({ name: "A", scope: "defined", percent: 57, weight_done: 4, weight_total: 7 });
    expect(notes.join("\n")).not.toContain("pistas no tienen");
  });

  it("alcance del proyecto: borrador si alguna pista es borrador", () => {
    const a = "---\nproyecto: A\npista: uno\nalcance: definido\n---\n## H0 — x\n- [ ] t\n";
    const b = "---\nproyecto: A\npista: dos\n---\n## H0 — y\n- [ ] t\n";
    const { snapshot } = exito(construir({ tracks: [{ file: "a.md", text: a }, { file: "b.md", text: b }] }));
    expect(snapshot.project.scope).toBe("draft");
  });

  it("S8: proyecto A y proyecto a → project-mismatch (distingue mayúsculas)", () => {
    const r = construir({
      tracks: [
        { file: "a/ROADMAP.md", text: "---\nproyecto: A\n---\n" },
        { file: "b/ROADMAP.md", text: "---\nproyecto: a\n---\n" },
      ],
    });
    expect(r).toEqual({
      ok: false,
      error: {
        kind: "project-mismatch",
        tracks: [
          { file: "a/ROADMAP.md", name: "A", fromFolder: false },
          { file: "b/ROADMAP.md", name: "a", fromFolder: false },
        ],
      },
    });
  });

  it("S9: proyecto A y otra sin proyecto:, raíz A → coinciden", () => {
    const r = construir({
      rootName: "A",
      tracks: [
        { file: "ROADMAP.md", text: "---\nproyecto: A\n---\n## H0 — x\n- [ ] t\n" },
        { file: "api/ROADMAP.md", text: "## H0 — y\n- [ ] t\n" },
      ],
    });
    expect(exito(r).snapshot.project.name).toBe("A");
  });

  it("S10: proyecto A y otra sin proyecto:, raíz mi-proyecto → mismatch con fromFolder", () => {
    const r = construir({
      tracks: [
        { file: "ROADMAP.md", text: "---\nproyecto: A\n---\n" },
        { file: "api/ROADMAP.md", text: "" },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error.tracks).toEqual([
      { file: "ROADMAP.md", name: "A", fromFolder: false },
      { file: "api/ROADMAP.md", name: "mi-proyecto", fromFolder: true },
    ]);
  });

  it("el nombre de la carpeta es el de la raíz, no el de la carpeta del archivo (D9)", () => {
    const { snapshot } = exito(construir({ tracks: [{ file: "docs/ROADMAP.md", text: "" }] }));
    expect(snapshot.project.name).toBe("mi-proyecto");
  });

  it("proyecto: con espacios a los lados y comentario # se compara ya limpio (spec §2.1)", () => {
    const r = construir({
      tracks: [
        { file: "a.md", text: "---\nproyecto:   A   # principal\npista: uno\n---\n" },
        { file: "b.md", text: "---\nproyecto: A\npista: dos\n---\n" },
      ],
    });
    expect(exito(r).snapshot.project.name).toBe("A");
  });

  it("S11: dos pistas sin pista: → ok, con la nota de pistas sin nombre", () => {
    const { notes } = exito(
      construir({
        tracks: [
          { file: "a/ROADMAP.md", text: "---\nproyecto: A\n---\n## H0 — x\n- [ ] t\n" },
          { file: "b/ROADMAP.md", text: "---\nproyecto: A\n---\n## H0 — y\n- [ ] t\n" },
        ],
      }),
    );
    expect(notes).toContainEqual(
      expect.stringContaining("2 pistas no tienen «pista:» en su frontmatter; el tablero solo las distinguirá por archivo."),
    );
  });

  it("una sola pista sin pista: no genera esa nota", () => {
    const { notes } = exito(construir());
    expect(notes.join("\n")).not.toContain("pistas no tienen");
  });
});

describe("buildSnapshot: avisos del lector (§1.9, D15)", () => {
  it("S12: avisos en orden de pista (orden de entrada) y luego de línea, con el file de cada pista", () => {
    // Línea 1: fecha imposible; línea 3: mes 13. En b, línea 1: etiqueta repetida.
    const a = "## H0 — Uno [límite 2027-02-30]\n- [ ] t\n## H1 — Dos [límite 2027-13-01]\n- [ ] t\n";
    const b = "## H0 — Tres [límite 2027-01-01] [límite 2027-02-01]\n- [ ] t\n";
    const { snapshot } = exito(construir({ tracks: [{ file: "b/ROADMAP.md", text: b }, { file: "a/ROADMAP.md", text: a }] }));
    expect(snapshot.warnings.map((w) => [w.file, w.line])).toEqual([
      ["b/ROADMAP.md", 1],
      ["a/ROADMAP.md", 1],
      ["a/ROADMAP.md", 3],
    ]);
    for (const w of snapshot.warnings) expect(Object.keys(w)).toEqual(["file", "line", "message"]);
  });

  it("los avisos de frontmatter también llegan, con su línea", () => {
    // Línea 2: estado fuera de la tabla.
    const { snapshot } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: "---\nestado: raro\n---\n## H0 — x\n- [ ] t\n" }] }));
    expect(snapshot.warnings).toHaveLength(1);
    expect(snapshot.warnings[0]).toMatchObject({ file: "ROADMAP.md", line: 2 });
  });

  const conAvisos = (n: number) =>
    Array.from({ length: n }, (_, i) => `## H${i} — Hito ${i} [límite 2027-02-30]`).join("\n") + "\n";

  it("exactamente 100 avisos: todos entran y no hay nota de avisos de más", () => {
    const { snapshot, notes } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: conAvisos(100) }] }));
    expect(snapshot.warnings).toHaveLength(100);
    expect(notes.join("\n")).not.toContain("avisos más");
  });

  it("S13: 150 avisos → 100 en el snapshot (los primeros) y nota «hay 50 avisos más»", () => {
    const { snapshot, notes } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: conAvisos(150) }] }));
    expect(snapshot.warnings).toHaveLength(100);
    expect(snapshot.warnings[0]!.line).toBe(1);
    expect(snapshot.warnings[99]!.line).toBe(100);
    expect(notes).toContainEqual(
      expect.stringContaining("hay 50 avisos más que no se incluyen en el snapshot (máximo 100)."),
    );
  });

  it("S14: un aviso de más de 500 caracteres se recorta a 499 + «…»", () => {
    const texto = `---\nestado: pausadx${"x".repeat(593)}\n---\n`;
    // Precondición: el lector repite el valor en su mensaje y pasa de 500.
    const crudo = parseRoadmap(texto).warnings[0]!.message;
    expect(crudo.length).toBeGreaterThan(500);
    const { snapshot } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: texto }] }));
    const m = snapshot.warnings[0]!.message;
    expect([...m]).toHaveLength(500);
    expect(m.endsWith("…")).toBe(true);
    expect(m.slice(0, 499)).toBe(crudo.slice(0, 499));
  });

  it("un aviso corto no se toca", () => {
    const texto = "## H0 — x [límite 2027-02-30]\n";
    const crudo = parseRoadmap(texto).warnings[0]!.message;
    const { snapshot } = exito(construir({ tracks: [{ file: "ROADMAP.md", text: texto }] }));
    expect(snapshot.warnings[0]!.message).toBe(crudo);
  });
});
