import { describe, expect, it } from "vitest";
import { parseRoadmap, summarizeProject, summarizeTrack } from "../src/index.js";

const lines = (...l: string[]) => l.join("\n");
const track = (text: string, today = "2026-12-16", detail: "summary" | "full" = "summary") =>
  summarizeTrack(parseRoadmap(text), { file: "ROADMAP.md", today, detail });

describe("redondeo al par (§3)", () => {
  // H9: roundHalfEven ya no se exporta; el redondeo se comprueba a través de summarizeTrack.
  it.each([
    ["5 de 8", ["- [x] a (peso 5)", "- [ ] b (peso 3)"], 62], // 62,5 → 62
    ["63,5 de 100", ["- [x] a (peso 63,5)", "- [ ] b (peso 36,5)"], 64], // 63,5 → 64
    ["1 de 8", ["- [x] a", "- [ ] b (peso 7)"], 12], // 12,5 → 12
    ["0,5 de 100", ["- [x] a (peso 0,5)", "- [ ] b (peso 99,5)"], 0], // 0,5 → 0
    ["1 de 6", ["- [x] a", "- [ ] b (peso 5)"], 17], // 16,666… → 17
    ["99,4 de 100", ["- [x] a (peso 99,4)", "- [ ] b (peso 0,6)"], 99], // 99,4 → 99
  ])("%s → %d", (_, casillas, esperado) => {
    expect(track(lines("## H0", ...(casillas as string[]))).percent).toBe(esperado);
  });
});

describe("avance (§3)", () => {
  it("calcula pista e hitos con pesos", () => {
    const t = track(lines("## H0", "- [x] a", "- [ ] b (peso 3)", "## H1", "- [x] c (peso 0)", "## H2"));
    expect(t).toMatchObject({ percent: 25, weight_done: 1, weight_total: 4 });
    expect(t.milestones.map((m) => [m.percent, m.done, m.total, m.weight_done, m.weight_total, m.complete])).toEqual([
      [25, 1, 2, 1, 4, false],
      [null, 1, 1, 0, 0, true],
      [null, 0, 0, 0, 0, true],
    ]);
  });

  it("redondea al par con 5 de 8 (62,5 → 62)", () => {
    const t = track(lines("## H0", ...Array.from({ length: 8 }, (_, i) => `- [${i < 5 ? "x" : " "}] t${i}`)));
    expect(t.percent).toBe(62);
  });

  it("da null sin casillas", () => {
    expect(track("# Nada").percent).toBeNull();
  });
});

describe("siguiente hito y tarea (§4)", () => {
  it("salta hitos completos y toma la primera pendiente no externa", () => {
    const t = track(lines("## H0 A", "- [x] a", "## H1 B", "- [ ] cliente [externo]", "- [ ] propia", "## H2 C", "- [ ] x [externo]"));
    expect(t.next).toEqual({ milestone: "H1 B", task: "propia", waiting_on: [], meanwhile: null });
    expect(t.external_pending).toEqual(["cliente", "x"]);
  });

  it("si solo quedan externas, espera a terceros y propone mientras tanto", () => {
    const t = track(lines("## H0 A", "- [ ] firma [externo]", "- [ ] pago [externo]", "## H1 B", "- [ ] solo externa [externo]", "## H2 C", "- [x] hecha", "- [ ] propia"));
    expect(t.next).toEqual({
      milestone: "H0 A",
      task: null,
      waiting_on: ["firma", "pago"],
      meanwhile: { milestone: "H2 C", task: "propia" },
    });
  });

  it("sin pendientes no hay siguiente hito", () => {
    const t = track(lines("## H0 A", "- [x] a"));
    expect(t.next).toEqual({ milestone: null, task: null, waiting_on: [], meanwhile: null });
  });
});

describe("estado de las fechas límite (§5)", () => {
  const roadmap = lines(
    "## H0 Hecho [límite 2026-01-01]",
    "- [x] a",
    "## H1 Vence [límite 2026-12-15]",
    "- [ ] b",
    "## H2 Sin fecha",
    "- [ ] c",
    "## H3 Arrastra [límite 2027-06-01 firme]",
    "- [ ] d",
    "## H4 Hecho tarde [límite 2027-07-01]",
    "- [x] e",
    "## H5 Sigue en riesgo [límite 2027-08-01]",
    "- [ ] f",
  );

  it("aplica la cascada desde un hito vencido", () => {
    const t = track(roadmap, "2026-12-16");
    expect(t.milestones.map((m) => m.deadline?.status ?? "sin_fecha")).toEqual([
      "met",
      "overdue",
      "sin_fecha",
      "at_risk",
      "met",
      "at_risk",
    ]);
    expect(t.milestones[3]?.deadline).toEqual({ date: "2027-06-01", firm: true, status: "at_risk" });
  });

  it("el día límite cuenta como a tiempo", () => {
    const t = track(roadmap, "2026-12-15");
    expect(t.milestones.map((m) => m.deadline?.status ?? "sin_fecha")).toEqual([
      "met",
      "on_time",
      "sin_fecha",
      "on_time",
      "met",
      "on_time",
    ]);
  });
});

describe("pista (forma del snapshot)", () => {
  it("toma frontmatter, meta y radar, y omite tasks en summary", () => {
    const text = lines("---", "pista: api", "alcance: definido", "---", "> **Meta:** listo", "## H0", "- [ ] a", "## Radar", "- **Datos:** OSV");
    const t = track(text);
    expect(t).toMatchObject({ name: "api", file: "ROADMAP.md", status: "active", scope: "defined", updated: null, goal: "listo" });
    expect(t.radar).toEqual([{ key: "Datos", value: "OSV" }]);
    expect("tasks" in t.milestones[0]!).toBe(false);
  });

  it("incluye tasks en full", () => {
    const t = track(lines("## H0", "- [ ] a (peso 2)"), "2026-12-16", "full");
    expect(t.milestones[0]?.tasks).toEqual([{ text: "a", done: false, weight: 2, external: false }]);
  });
});

describe("proyecto con varias pistas (§6)", () => {
  it("suma pesos y exige alcance definido en todas", () => {
    const a = track(lines("---", "alcance: definido", "---", "## H0", "- [x] a", "- [ ] b"));
    const b = track(lines("## H0", "- [x] c (peso 2)", "- [ ] d (peso 4)"));
    expect(summarizeProject("Mi app", [a, b])).toEqual({ name: "Mi app", scope: "draft", percent: 38, weight_done: 3, weight_total: 8 });
    expect(summarizeProject("Mi app", [a]).scope).toBe("defined");
  });
});
