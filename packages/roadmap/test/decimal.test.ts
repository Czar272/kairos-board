import { describe, expect, it } from "vitest";
// Módulo nuevo propuesto en .claude/disenos/spec-v1-aclaraciones.md §1.3.
import {
  addDecimal,
  decimalFromNumber,
  decimalToNumber,
  decimalToString,
  parseDecimal,
  percentExact,
  sumDecimal,
  ZERO,
} from "../src/decimal.js";

const d = parseDecimal;

describe("decimal exacto: lectura y texto canónico", () => {
  it.each([
    ["3", "3"],
    ["0,5", "0.5"],
    ["2.5", "2.5"],
    ["0,10", "0.1"], // sin ceros sobrantes
    ["007", "7"],
    ["0,125", "0.125"],
    ["0", "0"],
    ["0,000", "0"],
    ["0,000000000000001", "0.000000000000001"],
  ])("parseDecimal(%s) → %s", (texto, canonico) => {
    expect(decimalToString(d(texto))).toBe(canonico);
  });

  it.each(["", "-1", "1.5.2", "½", "1e15", ",5", "5,", " 1"])("parseDecimal(%j) lanza", (texto) => {
    expect(() => d(texto)).toThrow();
  });

  it("ZERO es 0", () => {
    expect(decimalToString(ZERO)).toBe("0");
  });
});

describe("decimal exacto: sumas", () => {
  it("0,1 + 0,2 = 0.3 exacto", () => {
    const s = addDecimal(d("0,1"), d("0,2"));
    expect(decimalToString(s)).toBe("0.3");
    expect(decimalToNumber(s)).toBe(0.3);
  });

  it("0,1 + 0,4 + 0,2 + 0,1 = 0.8 (en double, 0.7999999999999999)", () => {
    expect(decimalToNumber(sumDecimal([d("0,1"), d("0,4"), d("0,2"), d("0,1")]))).toBe(0.8);
  });

  it("suma escalas distintas: 0,125 + 2 + 0,5 = 2.625", () => {
    expect(decimalToString(sumDecimal([d("0,125"), d("2"), d("0,5")]))).toBe("2.625");
  });

  it("la suma vacía es 0", () => {
    expect(decimalToString(sumDecimal([]))).toBe("0");
  });

  it("decimalToNumber da el double más cercano en números grandes", () => {
    // 999999999999999 + 0,000000000000001 + 1 = 1000000000000000,000000000000001
    expect(decimalToNumber(sumDecimal([d("999999999999999"), d("0,000000000000001"), d("1")]))).toBe(1e15);
  });
});

describe("decimal exacto: desde number", () => {
  it.each([
    [0.3, "0.3"],
    [2, "2"],
    [1e-7, "0.0000001"], // String(1e-7) es «1e-7»
    [1e21, "1000000000000000000000"], // String(1e21) es «1e+21»
    [0, "0"],
  ])("decimalFromNumber(%d) → %s", (n, texto) => {
    expect(decimalToString(decimalFromNumber(n))).toBe(texto);
  });
});

describe("decimal exacto: porcentaje redondeado al par (§3)", () => {
  it.each([
    ["0,5", "0,8", 62], // 62,5 → 62
    ["0,9", "2,4", 38], // 37,5 → 38
    ["1", "8", 12], // 12,5 → 12
    ["7", "8", 88], // 87,5 → 88
    ["1", "3", 33], // 33,3…
    ["2", "3", 67], // 66,6…
    ["0,8", "1,1", 73], // 72,7…
    ["0", "5", 0],
    ["5", "5", 100],
    ["1", "200", 0], // 0,5 → 0 (al par)
    ["3", "200", 2], // 1,5 → 2 (al par)
  ])("%s / %s → %d", (hecho, total, esperado) => {
    expect(percentExact(d(hecho), d(total))).toBe(esperado);
  });

  it("total 0 → null", () => {
    expect(percentExact(ZERO, ZERO)).toBeNull();
    expect(percentExact(d("0"), d("0,0"))).toBeNull();
  });
});
