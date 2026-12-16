// Pruebas de time.ts (diseño cli-h0 §2.1 y casos T1–T7 de §5.2).
import { describe, expect, it } from "vitest";
import { localDate, rfc3339Local } from "../src/time.js";

describe("localDate y rfc3339Local", () => {
  it.each([
    // T1: 16:00:00.789Z − 6 h = 10:00:00 del mismo día; los milisegundos se truncan.
    ["T1", "2026-12-16T16:00:00.789Z", -360, "2026-12-16", "2026-12-16T10:00:00-06:00"],
    // T2: 03:00Z − 6 h = 21:00 del día anterior.
    ["T2", "2026-12-16T03:00:00Z", -360, "2026-12-15", "2026-12-15T21:00:00-06:00"],
    // T3: 20:00Z + 10 h = 06:00 del día siguiente.
    ["T3", "2026-12-16T20:00:00Z", 600, "2026-12-17", "2026-12-17T06:00:00+10:00"],
    // T4: desfase 0 → «Z».
    ["T4", "2026-12-16T12:00:00Z", 0, "2026-12-16", "2026-12-16T12:00:00Z"],
    // T5: +5:45 (Nepal): 12:00 + 5:45 = 17:45.
    ["T5", "2026-12-16T12:00:00Z", 345, "2026-12-16", "2026-12-16T17:45:00+05:45"],
    // T6: 23:30Z + 1 h cambia de año.
    ["T6", "2026-12-31T23:30:00Z", 60, "2027-01-01", "2027-01-01T00:30:00+01:00"],
    // T7: 29 de febrero bisiesto a las 05:00Z − 6 h = 28 de febrero 23:00.
    ["T7", "2024-02-29T05:00:00Z", -360, "2024-02-28", "2024-02-28T23:00:00-06:00"],
    // Desfase negativo con minutos (Terranova): 12:00 − 3:30 = 08:30.
    ["-03:30", "2026-12-16T12:00:00Z", -210, "2026-12-16", "2026-12-16T08:30:00-03:30"],
    // Desfase +14 (Kiribati): 12:00 + 14 h = 02:00 del día siguiente.
    ["+14:00", "2026-12-16T12:00:00Z", 840, "2026-12-17", "2026-12-17T02:00:00+14:00"],
  ] as const)("%s", (_n, iso, offset, fecha, rfc) => {
    const now = new Date(iso);
    expect(localDate(now, offset)).toBe(fecha);
    expect(rfc3339Local(now, offset)).toBe(rfc);
  });

  it("no depende de la zona horaria del proceso", () => {
    const now = new Date("2026-12-16T03:00:00Z");
    const antes = process.env.TZ;
    try {
      process.env.TZ = "Asia/Tokyo";
      expect(localDate(now, -360)).toBe("2026-12-15");
      expect(rfc3339Local(now, -360)).toBe("2026-12-15T21:00:00-06:00");
    } finally {
      process.env.TZ = antes;
    }
  });

  it("la fecha de generated_at coincide siempre con today", () => {
    for (const offset of [-720, -360, -1, 0, 1, 330, 840]) {
      for (const iso of ["2026-12-16T00:00:00Z", "2026-12-16T11:59:59Z", "2026-12-16T23:59:59.999Z"]) {
        const now = new Date(iso);
        expect(rfc3339Local(now, offset).slice(0, 10)).toBe(localDate(now, offset));
      }
    }
  });

  it("rfc3339Local cumple el formato date-time con segundos y sin milisegundos", () => {
    const s = rfc3339Local(new Date("2026-06-01T08:07:06.999Z"), -360);
    expect(s).toBe("2026-06-01T02:07:06-06:00");
    expect(s).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(Z|[+-]\d{2}:\d{2})$/);
  });
});
