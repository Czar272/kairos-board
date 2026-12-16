// R6 de h1-revision.md: la API y el CLI comparten el formato del id de proyecto, del token y el tope del snapshot.
// Si uno cambia sin el otro, el CLI aceptaría algo que el servidor rechaza (o al revés). Corre en Node.
import { describe, expect, it } from "vitest";
import * as idsApi from "../../src/ids.js";
import * as limitesApi from "../../src/limits.js";
import * as servidorCli from "../../../cli/src/server.js";

describe("R6: constantes compartidas entre la API y el CLI", () => {
  it("PROJECT_ID_RE es idéntica (fuente y banderas)", () => {
    expect(servidorCli.PROJECT_ID_RE.source).toBe(idsApi.PROJECT_ID_RE.source);
    expect(servidorCli.PROJECT_ID_RE.flags).toBe(idsApi.PROJECT_ID_RE.flags);
  });

  it("PROJECT_TOKEN_RE es idéntica (fuente y banderas)", () => {
    expect(servidorCli.PROJECT_TOKEN_RE.source).toBe(idsApi.PROJECT_TOKEN_RE.source);
    expect(servidorCli.PROJECT_TOKEN_RE.flags).toBe(idsApi.PROJECT_TOKEN_RE.flags);
  });

  it("MAX_SNAPSHOT_BYTES es igual y vale 131072 (128 KiB, D3)", () => {
    expect(servidorCli.MAX_SNAPSHOT_BYTES).toBe(limitesApi.MAX_SNAPSHOT_BYTES);
    expect(limitesApi.MAX_SNAPSHOT_BYTES).toBe(131_072);
  });

  it.each([
    ["p_abcdefghijklmnop", true],
    ["p_abcdefghijklmno1", false],
    ["P_ABCDEFGHIJKLMNOP", false],
    ["kbt_" + "A1b2C3d4E5".repeat(4) + "xyz", false],
  ])("las dos expresiones de id dan lo mismo para %s", (valor, esperado) => {
    expect(idsApi.PROJECT_ID_RE.test(valor)).toBe(esperado);
    expect(servidorCli.PROJECT_ID_RE.test(valor)).toBe(esperado);
  });
});
