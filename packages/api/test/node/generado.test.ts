// Validador precompilado (diseño h1-api.md §4.9 y caso S35 de §9.1). Corre en Node: lee archivos del repo.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const API = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const GENERADO = join(API, "src", "generated", "validate-snapshot.js");

describe("S35: validador generado con standaloneCode", () => {
  it("existe src/generated/validate-snapshot.js con su .d.ts", () => {
    expect(existsSync(GENERADO), GENERADO).toBe(true);
    expect(existsSync(join(API, "src", "generated", "validate-snapshot.d.ts"))).toBe(true);
  });

  it("no contiene new Function ni eval(", () => {
    const codigo = readFileSync(GENERADO, "utf8");
    expect(codigo).not.toContain("new Function");
    expect(codigo).not.toMatch(/\beval\s*\(/);
  });

  it("existe el script que lo genera (scripts/compilar-schema.mjs)", () => {
    expect(existsSync(join(API, "scripts", "compilar-schema.mjs"))).toBe(true);
  });
});
