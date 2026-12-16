import { describe, expect, it } from "vitest";
import { ROADMAP_FORMAT, SNAPSHOT_SCHEMA } from "../src/index.js";

describe("@kairos-board/roadmap", () => {
  it("declara las versiones del contrato que implementa", () => {
    expect(ROADMAP_FORMAT).toBe("roadmap/v1");
    expect(SNAPSHOT_SCHEMA).toBe("kairos.snapshot/v1");
  });
});
