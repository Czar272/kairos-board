// L8 y L9: edad y frescura del dato (h1-web.md §5.5, W11). TZ = UTC−6.
import { describe, expect, it } from "vitest";
import { edadDias, frescura } from "../../src/logica/frescura";
import { HOY, vistoHace } from "../datos/fabricas";

describe("L8 edadDias + frescura", () => {
  it.each([
    [0, "fresh"],
    [7, "fresh"],
    [8, "aging"],
    [14, "aging"],
    [15, "old"],
    [40, "old"],
  ] as const)("activo con %i días → %s", (n, esperado) => {
    const edad = edadDias(vistoHace(n), HOY);
    expect(edad).toBe(n);
    expect(frescura(edad, false)).toBe(esperado);
  });

  it("last_seen_at en el futuro (reloj adelantado) → edad 0 y fresh", () => {
    const edad = edadDias("2026-12-20T18:00:00.000Z", HOY);
    expect(edad).toBe(0);
    expect(frescura(edad, false)).toBe("fresh");
  });

  it.each([0, 7, 8, 14, 15])("inactivo siempre es old (edad %i)", (n) => {
    expect(frescura(n, true)).toBe("old");
  });
});

describe("L9 el día se cuenta en hora local", () => {
  it("2026-12-09T05:59Z es el 8 de diciembre a las 23:59 local → edad 8, aging", () => {
    const edad = edadDias("2026-12-09T05:59:00Z", HOY);
    expect(edad).toBe(8);
    expect(frescura(edad, false)).toBe("aging");
  });
  it("2026-12-09T06:00Z ya es el 9 local → edad 7, fresh", () => {
    expect(edadDias("2026-12-09T06:00:00Z", HOY)).toBe(7);
  });
});
