// Pruebas de las constantes del lector y del tipo Snapshot (diseño cli-h0 §2.2, §3.1 y D6).
import { readFileSync } from "node:fs";
import { describe, expect, expectTypeOf, it } from "vitest";
import { READER_NAME, READER_VERSION } from "../src/index.js";
import type { Detail, ProjectSummary, Snapshot, SnapshotWarning, Track } from "../src/index.js";

const paquete = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8")) as {
  name: string;
  version: string;
};

describe("constantes del lector", () => {
  it("READER_NAME es el nombre del paquete", () => {
    expect(READER_NAME).toBe("@kairos-board/roadmap");
    expect(READER_NAME).toBe(paquete.name);
  });

  it("READER_VERSION es igual a la versión de package.json", () => {
    expect(READER_VERSION).toBe(paquete.version);
  });

  it("READER_VERSION cumple shortText del schema (1 a 200 caracteres)", () => {
    expect(typeof READER_VERSION).toBe("string");
    expect(READER_VERSION.length).toBeGreaterThanOrEqual(1);
    expect(READER_VERSION.length).toBeLessThanOrEqual(200);
  });
});

describe("tipo Snapshot", () => {
  it("tiene la forma de kairos.snapshot/v1", () => {
    expectTypeOf<Snapshot["schema"]>().toEqualTypeOf<"kairos.snapshot/v1">();
    expectTypeOf<Snapshot["generated_at"]>().toEqualTypeOf<string>();
    expectTypeOf<Snapshot["today"]>().toEqualTypeOf<string>();
    expectTypeOf<Snapshot["detail"]>().toEqualTypeOf<Detail>();
    expectTypeOf<Snapshot["reader"]>().toEqualTypeOf<{ name: string; version: string; format: "roadmap/v1" }>();
    expectTypeOf<Snapshot["project"]>().toEqualTypeOf<ProjectSummary>();
    expectTypeOf<Snapshot["tracks"]>().toEqualTypeOf<Track[]>();
    expectTypeOf<Snapshot["warnings"]>().toEqualTypeOf<SnapshotWarning[]>();
    expectTypeOf<SnapshotWarning>().toEqualTypeOf<{ file: string; line: number; message: string }>();
  });

  it("commit es opcional y no admite null", () => {
    expectTypeOf<Snapshot>().toHaveProperty("commit");
    const sinCommit: Omit<Snapshot, "commit"> extends Snapshot ? true : false = true;
    expect(sinCommit).toBe(true);
    // @ts-expect-error commit no puede ser null: se omite.
    const conNull: Snapshot["commit"] = null;
    expect(conNull).toBeNull();
  });

  it("el ejemplo summary del spec se puede tipar como Snapshot", () => {
    const ejemplo = JSON.parse(
      readFileSync(new URL("../../../spec/ejemplos/snapshot-summary.json", import.meta.url), "utf8"),
    ) as Snapshot;
    const s: Snapshot = {
      schema: "kairos.snapshot/v1",
      generated_at: ejemplo.generated_at,
      today: ejemplo.today,
      detail: "summary",
      reader: { name: READER_NAME, version: READER_VERSION, format: "roadmap/v1" },
      project: ejemplo.project,
      tracks: ejemplo.tracks,
      warnings: [],
    };
    expect(s.tracks[0]!.file).toBe("ROADMAP.md");
  });
});
