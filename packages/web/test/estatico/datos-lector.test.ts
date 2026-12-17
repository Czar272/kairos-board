// Comprueba los datos de ejemplo de E2 (test/datos/lector.ts): que cumplen spec/snapshot-v1.schema.json
// (ajv 2020 + ajv-formats, igual que scripts/validar-spec.mjs) y que el lector da lo que calculé a mano
// en el comentario de cabecera de lector.ts. Si esto falla, las pruebas de E2 usan datos distintos de los
// que creen usar.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { describe, expect, it } from "vitest";
import { snapTesis, snapTienda } from "../datos/lector";
import { WEB } from "./fuente";

const schema = JSON.parse(readFileSync(join(WEB, "..", "..", "spec", "snapshot-v1.schema.json"), "utf8"));
const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
const validar = ajv.compile(schema);

describe("datos de ejemplo de E2 generados con @kairos-board/roadmap", () => {
  it.each([
    ["Tienda Ceiba (full)", snapTienda],
    ["Tesis Sismo (summary)", snapTesis],
  ])("%s cumple kairos.snapshot/v1", (_n, s) => {
    const ok = validar(s);
    expect(validar.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });

  it("Tienda Ceiba: 40 %, 4 de 10; Web 43 % (3 de 7) y Pagos 33 % (1 de 3)", () => {
    expect(snapTienda.project).toMatchObject({ percent: 40, weight_done: 4, weight_total: 10 });
    const [web, pagos] = snapTienda.tracks;
    expect(web).toMatchObject({ name: "Web", percent: 43, weight_done: 3, weight_total: 7 });
    expect(web!.milestones.map((m) => [m.name, m.percent, m.done, m.total, m.complete, m.deadline?.status])).toEqual([
      ["H0 — Catálogo", 100, 2, 2, true, "met"],
      ["H1 — Carrito", 20, 1, 4, false, "on_time"],
    ]);
    expect(web!.next.task).toBe("Resumen de compra");
    expect(web!.external_pending).toEqual(["Revisión legal de términos"]);
    expect(pagos).toMatchObject({ name: "Pagos", percent: 33 });
    expect(pagos!.milestones[0]).toMatchObject({ name: "H0 — Pasarela", percent: 33, deadline: { date: "2026-12-30", firm: true, status: "on_time" } });
  });

  it("Tesis Sismo: 29 % (1 de 3,5), espera a terceros con «mientras tanto» y un aviso en la línea 3", () => {
    expect(snapTesis.project).toMatchObject({ percent: 29, weight_done: 1, weight_total: 3.5 });
    const t = snapTesis.tracks[0]!;
    expect(t.next).toEqual({
      milestone: "H2 — Capítulo 3",
      task: null,
      waiting_on: ["Visto bueno de la asesora"],
      meanwhile: { milestone: "H3 — Capítulo 4", task: "Redactar la metodología" },
    });
    expect(snapTesis.warnings).toHaveLength(1);
    expect(snapTesis.warnings[0]).toMatchObject({ file: "ROADMAP.md", line: 3 });
  });
});
