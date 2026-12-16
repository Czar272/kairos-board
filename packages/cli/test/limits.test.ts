// Pruebas de limits.ts: checkSnapshot (diseño cli-h0 §1.9 «Snapshot fuera de límites», §3.2 y casos S15–S19 de §5.4).
// Los límites salen de spec/snapshot-v1.schema.json: shortText 1–200, text ≤ 500, path, date, commit y maxItems.
import { parseRoadmap } from "@kairos-board/roadmap";
import type { Snapshot } from "@kairos-board/roadmap";
import { describe, expect, it } from "vitest";
import { checkSnapshot } from "../src/limits.js";
import { buildSnapshot } from "../src/snapshot.js";
import { AHORA, DESFASE, leerEjemplo, validarConSchema } from "./ayuda.js";

function snapshotDe(texto: string, detail: "summary" | "full" = "summary"): Snapshot {
  const r = buildSnapshot({
    tracks: [{ file: "ROADMAP.md", text: texto }],
    rootName: "mi-proyecto",
    detail,
    now: AHORA,
    offsetMinutes: DESFASE,
  });
  if (!r.ok) throw new Error("se esperaba ok");
  return r.snapshot;
}

const largo = (n: number) => "a".repeat(n);

describe("checkSnapshot: los ejemplos del spec no tienen problemas", () => {
  it.each(["snapshot-summary.json", "snapshot-full.json"] as const)("%s", async (nombre) => {
    expect(checkSnapshot(await leerEjemplo(nombre))).toEqual([]);
  });
});

describe("checkSnapshot con snapshots construidos desde un ROADMAP", () => {
  it("S15 (summary): tarea de 501 caracteres → problema en next.task", () => {
    const s = snapshotDe(`## H0 — x\n- [ ] ${largo(501)}\n`);
    expect(checkSnapshot(s)).toEqual([
      { path: "tracks[0].next.task", file: "ROADMAP.md", message: "tiene 501 caracteres; el máximo es 500." },
    ]);
  });

  it("S15 (full): tarea de 501 caracteres → problema en tasks[0].text", () => {
    const s = snapshotDe(`## H0 — x\n- [ ] ${largo(501)}\n`, "full");
    expect(checkSnapshot(s)).toContainEqual({
      path: "tracks[0].milestones[0].tasks[0].text",
      file: "ROADMAP.md",
      message: "tiene 501 caracteres; el máximo es 500.",
    });
  });

  it("S15: externa de 501 caracteres → problema en external_pending y en waiting_on", () => {
    const s = snapshotDe(`## H0 — x\n- [ ] ${largo(501)} [externo]\n`);
    const problemas = checkSnapshot(s);
    expect(problemas).toContainEqual({
      path: "tracks[0].external_pending[0]",
      file: "ROADMAP.md",
      message: "tiene 501 caracteres; el máximo es 500.",
    });
    expect(problemas).toContainEqual({
      path: "tracks[0].next.waiting_on[0]",
      file: "ROADMAP.md",
      message: "tiene 501 caracteres; el máximo es 500.",
    });
  });

  it("S16: tarea de exactamente 500 caracteres → sin problemas (summary y full)", () => {
    for (const d of ["summary", "full"] as const) {
      expect(checkSnapshot(snapshotDe(`## H0 — x\n- [ ] ${largo(500)}\n`, d))).toEqual([]);
    }
  });

  it("el largo se cuenta en puntos de código como el schema: 500 emojis caben, 501 no", async () => {
    const ok = snapshotDe(`## H0 — x\n- [ ] ${"😀".repeat(500)}\n`, "full");
    expect(checkSnapshot(ok)).toEqual([]);
    expect((await validarConSchema(ok)).ok).toBe(true);
    const mal = snapshotDe(`## H0 — x\n- [ ] ${"😀".repeat(501)}\n`, "full");
    expect(checkSnapshot(mal)).toContainEqual({
      path: "tracks[0].milestones[0].tasks[0].text",
      file: "ROADMAP.md",
      message: "tiene 501 caracteres; el máximo es 500.",
    });
  });

  it("S17: radar «- **:** algo» → no es tema y emite un aviso", () => {
    // spec-v1-aclaraciones.md §8 (y §8.2): una clave vacía (`**:**`) no es tema y el lector emite un aviso.
    const texto = "## Radar\n- **:** algo\n";
    const p = parseRoadmap(texto);
    expect(p.radar).toEqual([]);
    expect(p.warnings.map((w) => w.line)).toEqual([2]);
    expect(checkSnapshot(snapshotDe(texto))).toEqual([]);
  });

  it("S18: 101 hitos → maxItems en tracks[0].milestones", () => {
    const texto = Array.from({ length: 101 }, (_, i) => `## H${i} — m`).join("\n") + "\n";
    expect(checkSnapshot(snapshotDe(texto))).toContainEqual({
      path: "tracks[0].milestones",
      file: "ROADMAP.md",
      message: "tiene 101 elementos; el máximo es 100.",
    });
  });

  it("100 hitos → sin problemas", () => {
    const texto = Array.from({ length: 100 }, (_, i) => `## H${i} — m`).join("\n") + "\n";
    expect(checkSnapshot(snapshotDe(texto))).toEqual([]);
  });

  it("S19: proyecto: de 201 caracteres → problema en project.name", () => {
    const problemas = checkSnapshot(snapshotDe(`---\nproyecto: ${largo(201)}\n---\n## H0 — x\n- [ ] t\n`));
    expect(problemas).toHaveLength(1);
    expect(problemas[0]).toMatchObject({ path: "project.name", message: "tiene 201 caracteres; el máximo es 200." });
  });

  it("nombre de hito de 201 caracteres → problema en el nombre del hito y en next.milestone", () => {
    const problemas = checkSnapshot(snapshotDe(`## H0 ${largo(198)}\n- [ ] t\n`)); // «H0 » + 198 = 201
    expect(problemas).toContainEqual({
      path: "tracks[0].milestones[0].name",
      file: "ROADMAP.md",
      message: "tiene 201 caracteres; el máximo es 200.",
    });
    expect(problemas).toContainEqual({
      path: "tracks[0].next.milestone",
      file: "ROADMAP.md",
      message: "tiene 201 caracteres; el máximo es 200.",
    });
  });

  it("meta de 501 caracteres → problema en goal", () => {
    expect(checkSnapshot(snapshotDe(`> **Meta:** ${largo(501)}\n`))).toEqual([
      { path: "tracks[0].goal", file: "ROADMAP.md", message: "tiene 501 caracteres; el máximo es 500." },
    ]);
  });

  it("pista: de 201 caracteres → problema en tracks[0].name", () => {
    expect(checkSnapshot(snapshotDe(`---\npista: ${largo(201)}\n---\n`))).toContainEqual({
      path: "tracks[0].name",
      file: "ROADMAP.md",
      message: "tiene 201 caracteres; el máximo es 200.",
    });
  });

  it("valor del radar de 501 caracteres → problema en radar[0].value", () => {
    expect(checkSnapshot(snapshotDe(`## Radar\n- **Clave:** ${largo(501)}\n`))).toEqual([
      { path: "tracks[0].radar[0].value", file: "ROADMAP.md", message: "tiene 501 caracteres; el máximo es 500." },
    ]);
  });

  it("51 temas de radar → maxItems de radar", () => {
    const texto = "## Radar\n" + Array.from({ length: 51 }, (_, i) => `- **k${i}:** v`).join("\n") + "\n";
    expect(checkSnapshot(snapshotDe(texto))).toContainEqual({
      path: "tracks[0].radar",
      file: "ROADMAP.md",
      message: "tiene 51 elementos; el máximo es 50.",
    });
  });

  it("201 externas pendientes → maxItems de external_pending (y de waiting_on)", () => {
    const texto = "## H0 — x\n" + Array.from({ length: 201 }, (_, i) => `- [ ] e${i} [externo]`).join("\n") + "\n";
    const problemas = checkSnapshot(snapshotDe(texto));
    expect(problemas).toContainEqual({
      path: "tracks[0].external_pending",
      file: "ROADMAP.md",
      message: "tiene 201 elementos; el máximo es 200.",
    });
    expect(problemas).toContainEqual({
      path: "tracks[0].next.waiting_on",
      file: "ROADMAP.md",
      message: "tiene 201 elementos; el máximo es 200.",
    });
  });

  it("1001 tareas en un hito con full → maxItems de tasks", () => {
    const texto = "## H0 — x\n" + Array.from({ length: 1001 }, (_, i) => `- [x] t${i}`).join("\n") + "\n";
    expect(checkSnapshot(snapshotDe(texto, "full"))).toContainEqual({
      path: "tracks[0].milestones[0].tasks",
      file: "ROADMAP.md",
      message: "tiene 1001 elementos; el máximo es 1000.",
    });
  });

  it("cuando checkSnapshot no ve problemas, el schema real tampoco (ROADMAP con bordes)", async () => {
    const texto = [
      "\uFEFF---",
      "proyecto: Año ñandú",
      "pista: núcleo",
      "estado: terminado",
      "alcance: definido",
      "actualizado: 2024-02-29",
      "---",
      "> **Meta:** terminar",
      "## H0 — Uno [límite 2027-02-28 firme]",
      "\t- [X] hecho (peso 0,5)",
      "### Subtema",
      "  * [ ] cero (peso 0)",
      "- [ ] externo [EXTERNO]",
      "## H1 — Dos",
      "## Radar",
      "- **Tecnologías:** Node",
    ].join("\r\n");
    for (const d of ["summary", "full"] as const) {
      const s = snapshotDe(texto, d);
      expect(checkSnapshot(s)).toEqual([]);
      const v = await validarConSchema(s);
      expect(v.errores).toBeNull();
    }
  });
});

describe("checkSnapshot con snapshots modificados a mano", () => {
  it("commit que no es SHA", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.commit = "XYZ";
    expect(checkSnapshot(s)).toEqual([{ path: "commit", message: "no es un SHA de commit válido." }]);
  });

  it("ruta de pista con .. y aviso con ruta absoluta", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].file = "../x.md";
    s.warnings = [{ file: "/abs.md", line: 1, message: "m" }];
    const p = checkSnapshot(s);
    expect(p).toContainEqual(expect.objectContaining({ path: "tracks[0].file", message: "no es una ruta válida." }));
    expect(p).toContainEqual(expect.objectContaining({ path: "warnings[0].file", message: "no es una ruta válida." }));
  });

  it("today con formato inválido → un problema en today", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.today = "2026-2-1";
    const p = checkSnapshot(s);
    expect(p).toHaveLength(1);
    expect(p[0]!.path).toBe("today");
  });

  it("21 pistas → maxItems de tracks", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks = Array.from({ length: 21 }, (_, i) => ({ ...s.tracks[0], file: `p${i}/ROADMAP.md` }));
    expect(checkSnapshot(s)).toContainEqual(
      expect.objectContaining({ path: "tracks", message: "tiene 21 elementos; el máximo es 20." }),
    );
  });

  it("101 avisos → maxItems de warnings", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.warnings = Array.from({ length: 101 }, (_, i) => ({ file: "ROADMAP.md", line: i + 1, message: "m" }));
    expect(checkSnapshot(s)).toContainEqual(
      expect.objectContaining({ path: "warnings", message: "tiene 101 elementos; el máximo es 100." }),
    );
  });

  it("nombre de hito vacío → no puede estar vacío", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].milestones[0].name = "";
    expect(checkSnapshot(s)).toContainEqual({
      path: "tracks[0].milestones[0].name",
      file: "ROADMAP.md",
      message: "no puede estar vacío.",
    });
  });

  it("orden de recorrido: primero la tarea del hito 1, luego el radar (ejemplo de §1.9)", async () => {
    const s = await leerEjemplo("snapshot-full.json");
    s.tracks[0].milestones[1].tasks = [
      { text: "a", done: false, weight: 1, external: false },
      { text: "b", done: false, weight: 1, external: false },
      { text: "c", done: false, weight: 1, external: false },
      { text: largo(612), done: false, weight: 1, external: false },
    ];
    s.tracks[0].radar[0].key = "";
    expect(checkSnapshot(s)).toEqual([
      { path: "tracks[0].milestones[1].tasks[3].text", file: "ROADMAP.md", message: "tiene 612 caracteres; el máximo es 500." },
      { path: "tracks[0].radar[0].key", file: "ROADMAP.md", message: "no puede estar vacío." },
    ]);
  });
});
