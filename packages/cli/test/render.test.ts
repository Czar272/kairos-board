// Pruebas de render.ts (diseño cli-h0 §1.5 paso 7, §1.7, §1.8, §1.9; cli-h0-seguridad.md §4 saneado).
import { describe, expect, it } from "vitest";
import {
  renderInitReport,
  renderMismatch,
  renderProblems,
  renderSnapshotJson,
  renderStatus,
} from "../src/render.js";
import { buildSnapshot } from "../src/snapshot.js";
import { roadmapTemplate } from "../src/template.js";
import { AHORA, DESFASE, leerEjemplo, lineas } from "./ayuda.js";

const PIE = "Para ver el JSON que se enviaría: kairos status --dry-run";

describe("renderStatus (§1.7)", () => {
  it("texto exacto para spec/ejemplos/snapshot-summary.json", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    expect(renderStatus(s)).toBe(
      [
        "Mi proyecto: 17 % (alcance definido)",
        "",
        "ROADMAP.md: 17 %",
        "  H0 — Base: 20 % (1 de 3) · límite 2027-01-31, a tiempo",
        "  H1 — Entrega: 0 % (0 de 1) · límite 2027-03-15 firme, a tiempo",
        "  Siguiente tarea: Tarea con más peso (H0 — Base)",
        "  Externas pendientes: Respuesta del cliente",
        "",
        "Hoy 2026-12-16 · detalle summary · commit a1b2c3d",
        PIE,
        "",
      ].join("\n"),
    );
  });

  it("detalle full no cambia el texto salvo la palabra del pie", async () => {
    const summary = renderStatus(await leerEjemplo("snapshot-summary.json"));
    const full = renderStatus(await leerEjemplo("snapshot-full.json"));
    expect(full).toBe(summary.replace("detalle summary", "detalle full"));
  });

  it("commit de 40 caracteres → solo los 7 primeros; sin commit → «sin commit»", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.commit = "0123456789abcdef0123456789abcdef01234567";
    expect(renderStatus(s)).toContain("Hoy 2026-12-16 · detalle summary · commit 0123456\n");
    delete s.commit;
    expect(renderStatus(s)).toContain("Hoy 2026-12-16 · detalle summary · sin commit\n");
  });

  it("porcentaje nulo → «sin casillas»; alcance borrador", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.project.percent = null;
    s.project.scope = "draft";
    s.tracks[0].percent = null;
    s.tracks[0].milestones[1].percent = null;
    const ls = lineas(renderStatus(s));
    expect(ls[0]).toBe("Mi proyecto: sin casillas (alcance borrador)");
    expect(ls).toContain("ROADMAP.md: sin casillas");
    expect(ls).toContain("  H1 — Entrega: sin casillas (0 de 1) · límite 2027-03-15 firme, a tiempo");
  });

  it("pista con nombre y estados pausada/terminada", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].name = "api";
    s.tracks[0].file = "api/ROADMAP.md";
    s.tracks[0].status = "paused";
    expect(lineas(renderStatus(s))).toContain("Pista api (api/ROADMAP.md): 17 % · pausada");
    s.tracks[0].status = "done";
    expect(lineas(renderStatus(s))).toContain("Pista api (api/ROADMAP.md): 17 % · terminada");
  });

  it("estados de fecha: cumplido, vencido y en riesgo", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].milestones[0].deadline.status = "overdue";
    s.tracks[0].milestones[1].deadline.status = "at_risk";
    let ls = lineas(renderStatus(s));
    expect(ls).toContain("  H0 — Base: 20 % (1 de 3) · límite 2027-01-31, vencido");
    expect(ls).toContain("  H1 — Entrega: 0 % (0 de 1) · límite 2027-03-15 firme, en riesgo");
    s.tracks[0].milestones[0].deadline.status = "met";
    ls = lineas(renderStatus(s));
    expect(ls).toContain("  H0 — Base: 20 % (1 de 3) · límite 2027-01-31, cumplido");
  });

  it("hito sin límite: sin sufijo", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].milestones[0].deadline = null;
    expect(lineas(renderStatus(s))).toContain("  H0 — Base: 20 % (1 de 3)");
  });

  it("esperando a terceros y mientras tanto; sin «Externas pendientes» si es la misma lista", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].next = {
      milestone: "H0 — Base",
      task: null,
      waiting_on: ["Respuesta del cliente", "Firma"],
      meanwhile: { milestone: "H1 — Entrega", task: "Otra tarea" },
    };
    s.tracks[0].external_pending = ["Respuesta del cliente", "Firma"];
    const texto = renderStatus(s);
    expect(lineas(texto)).toContain("  Esperando a terceros: Respuesta del cliente; Firma");
    expect(lineas(texto)).toContain("  Mientras tanto: Otra tarea (H1 — Entrega)");
    expect(texto).not.toContain("Externas pendientes");
    expect(texto).not.toContain("Siguiente tarea");
  });

  it("esperando sin mientras tanto; externas distintas de waiting_on sí se muestran", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].next = { milestone: "H0 — Base", task: null, waiting_on: ["Respuesta del cliente"], meanwhile: null };
    s.tracks[0].external_pending = ["Respuesta del cliente", "Otra externa"];
    const texto = renderStatus(s);
    expect(texto).not.toContain("Mientras tanto");
    expect(lineas(texto)).toContain("  Externas pendientes: Respuesta del cliente; Otra externa");
  });

  it("todo listo cuando next.milestone es nulo", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].next = { milestone: null, task: null, waiting_on: [], meanwhile: null };
    s.tracks[0].external_pending = [];
    const texto = renderStatus(s);
    expect(lineas(texto)).toContain("  Todo listo: no quedan tareas pendientes.");
    expect(texto).not.toContain("Externas pendientes");
  });

  it("varias pistas: una línea en blanco antes de cada una, en orden", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    const segunda = structuredClone(s.tracks[0]);
    segunda.file = "api/ROADMAP.md";
    segunda.name = "api";
    s.tracks[0].name = "web";
    s.tracks[0].file = "web/ROADMAP.md";
    s.tracks.push(segunda);
    const ls = lineas(renderStatus(s));
    const i = ls.indexOf("Pista web (web/ROADMAP.md): 17 %");
    const j = ls.indexOf("Pista api (api/ROADMAP.md): 17 %");
    expect(i).toBeGreaterThan(0);
    expect(j).toBeGreaterThan(i);
    expect(ls[i - 1]).toBe("");
    expect(ls[j - 1]).toBe("");
  });

  it("termina en salto de línea y no muestra avisos", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.warnings = [{ file: "ROADMAP.md", line: 3, message: "Un aviso cualquiera" }];
    const texto = renderStatus(s);
    expect(texto.endsWith(PIE + "\n")).toBe(true);
    expect(texto).not.toContain("Un aviso cualquiera");
  });

  it("saneado (seguridad §4): ESC, C1 y bidi se muestran como \\u{XX} y nunca crudos", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].next.task = "rojo \u001b[31m aquí";
    s.tracks[0].milestones[0].name = "H0 — \u202Eevil";
    s.project.name = "Mi\u0085proyecto\u0007";
    s.tracks[0].external_pending = ["fin\u2066 \u007f"];
    const texto = renderStatus(s);
    expect(texto).toContain("rojo \\u{1B}[31m aquí");
    expect(texto).toContain("\\u{202E}evil");
    expect(texto).toContain("Mi\\u{85}proyecto\\u{7}");
    expect(texto).toContain("\\u{2066}");
    expect(texto).toContain("\\u{7F}");
    // Solo quedan los saltos de línea propios del formato.
    expect(texto).not.toMatch(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/);
  });
});

describe("renderSnapshotJson (§1.8)", () => {
  it("JSON con 2 espacios y salto de línea final", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    expect(renderSnapshotJson(s)).toBe(JSON.stringify(s, null, 2) + "\n");
  });

  it("no sanea: el JSON lleva los textos tal cual (JSON.stringify escapa los de control)", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.tracks[0].next.task = "rojo \u001b[31m";
    const json = renderSnapshotJson(s);
    expect(json).toContain("rojo \\u001b[31m");
    expect(JSON.parse(json).tracks[0].next.task).toBe("rojo \u001b[31m");
  });
});

describe("renderMismatch (§1.9)", () => {
  it("bloque exacto del diseño", () => {
    const texto = renderMismatch({
      kind: "project-mismatch",
      tracks: [
        { file: "ROADMAP.md", name: "Mi proyecto", fromFolder: false },
        { file: "api/ROADMAP.md", name: "api", fromFolder: true },
      ],
    });
    expect(lineas(texto)).toEqual([
      "Error: las pistas no son del mismo proyecto:",
      "  ROADMAP.md → «Mi proyecto»",
      "  api/ROADMAP.md → «api» (nombre de la carpeta; falta «proyecto:»)",
      "Usa el mismo «proyecto:» en el frontmatter de todas las pistas.",
    ]);
  });
});

describe("renderProblems (§1.9)", () => {
  it("una línea por problema, con la pista cuando aplica", () => {
    const texto = renderProblems([
      { path: "tracks[0].milestones[1].tasks[3].text", file: "ROADMAP.md", message: "tiene 612 caracteres; el máximo es 500." },
      { path: "tracks[0].radar[0].key", file: "ROADMAP.md", message: "no puede estar vacío." },
      { path: "commit", message: "no es un SHA de commit válido." },
    ]);
    expect(lineas(texto)).toEqual([
      "  tracks[0].milestones[1].tasks[3].text (ROADMAP.md): tiene 612 caracteres; el máximo es 500.",
      "  tracks[0].radar[0].key (ROADMAP.md): no puede estar vacío.",
      "  commit: no es un SHA de commit válido.",
    ]);
  });
});

describe("renderInitReport (§1.5 paso 7)", () => {
  const plantilla = () => {
    const r = buildSnapshot({
      tracks: [{ file: "ROADMAP.md", text: roadmapTemplate("Mi proyecto", "2026-12-16") }],
      rootName: "mi-proyecto",
      detail: "summary",
      now: AHORA,
      offsetMinutes: DESFASE,
    });
    if (!r.ok) throw new Error("se esperaba ok");
    return r.snapshot;
  };

  it("texto exacto cuando se crean la plantilla y kairos.json", () => {
    expect(renderInitReport({ created: ["ROADMAP.md", "kairos.json"], registered: [], snapshot: plantilla() })).toBe(
      [
        "Creado: ROADMAP.md",
        "Creado: kairos.json",
        "",
        "Mi proyecto: 0 % · 2 hitos · detalle summary",
        "",
        "Siguientes pasos:",
        "  1. Edita ROADMAP.md: tu meta, tus hitos y tus tareas.",
        "  2. Revisa el avance con «kairos status».",
        "  3. Mira exactamente lo que se enviaría con «kairos status --dry-run».",
        "  4. Versiona kairos.json; no contiene secretos.",
        "",
      ].join("\n"),
    );
  });

  it("ROADMAP ya existente: «Registrado …» y sin el paso de editar", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    const texto = renderInitReport({ created: ["kairos.json"], registered: ["ROADMAP.md"], snapshot: s });
    const ls = lineas(texto);
    expect(ls).toContain("Registrado: ROADMAP.md (ya existía, no se modificó)");
    expect(ls).toContain("Creado: kairos.json");
    expect(ls).toContain("Mi proyecto: 17 % · 2 hitos · detalle summary");
    expect(texto).not.toContain("Edita ROADMAP.md");
    expect(texto).toContain("Revisa el avance con «kairos status».");
    expect(texto).toContain("Versiona kairos.json; no contiene secretos.");
  });

  it("1 hito en singular y «sin casillas» con porcentaje nulo", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    s.project.percent = null;
    s.tracks[0].milestones = [s.tracks[0].milestones[0]];
    const texto = renderInitReport({ created: ["kairos.json"], registered: ["ROADMAP.md"], snapshot: s });
    expect(lineas(texto)).toContain("Mi proyecto: sin casillas · 1 hito · detalle summary");
  });

  it("los hitos se suman entre pistas", async () => {
    const s = await leerEjemplo("snapshot-summary.json");
    const otra = structuredClone(s.tracks[0]);
    otra.file = "b/ROADMAP.md";
    s.tracks[0].file = "a/ROADMAP.md";
    s.tracks.push(otra);
    const texto = renderInitReport({ created: ["kairos.json"], registered: ["a/ROADMAP.md", "b/ROADMAP.md"], snapshot: s });
    expect(lineas(texto)).toContain("Mi proyecto: 17 % · 4 hitos · detalle summary");
    expect(lineas(texto)).toContain("Registrado: a/ROADMAP.md (ya existía, no se modificó)");
    expect(lineas(texto)).toContain("Registrado: b/ROADMAP.md (ya existía, no se modificó)");
  });
});
