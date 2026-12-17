// L1, L3 y el resto de fechas.ts / formato.ts (h1-web.md §5.1). TZ = America/Guatemala (UTC−6).
import { describe, expect, it } from "vitest";
import { diaLocalDeInstante, diasEntre, hoyLocal, numeroDia, sumarDias } from "../../src/logica/fechas";
import {
  enDias,
  fechaCorta,
  fechaHora,
  fechaLarga,
  formatoPeso,
  haceDias,
  plural,
  tituloFecha,
} from "../../src/logica/formato";

describe("L1 tituloFecha (W8)", () => {
  it("miércoles 16 de diciembre con mayúscula inicial y sin año", () => {
    expect(tituloFecha("2026-12-16")).toBe("Miércoles 16 de diciembre");
  });
  it("1 de enero de 2027 es viernes", () => {
    expect(tituloFecha("2027-01-01")).toBe("Viernes 1 de enero");
  });
  it("29 de febrero de un año bisiesto (2028, martes)", () => {
    expect(tituloFecha("2028-02-29")).toBe("Martes 29 de febrero");
  });
  it("domingo 1 de noviembre de 2026", () => {
    expect(tituloFecha("2026-11-01")).toBe("Domingo 1 de noviembre");
  });
});

describe("L3 hoyLocal y conversión a día local", () => {
  it("05:30 UTC del 17 es todavía el 16 en UTC−6", () => {
    expect(hoyLocal(new Date("2026-12-17T05:30:00Z"))).toBe("2026-12-16");
  });
  it("06:00 UTC del 17 ya es el 17 local", () => {
    expect(hoyLocal(new Date("2026-12-17T06:00:00Z"))).toBe("2026-12-17");
  });
  it("diaLocalDeInstante usa la zona local", () => {
    expect(diaLocalDeInstante("2026-12-16T05:00:00.000Z")).toBe("2026-12-15");
    expect(diaLocalDeInstante("2026-12-16T06:00:00.000Z")).toBe("2026-12-16");
  });
});

describe("aritmética de días", () => {
  it("numeroDia cuenta desde 1970-01-01", () => {
    expect(numeroDia("1970-01-01")).toBe(0);
    expect(numeroDia("1970-01-02")).toBe(1);
  });
  it("diasEntre(a, b) = b − a", () => {
    expect(diasEntre("2026-12-16", "2026-12-30")).toBe(14);
    expect(diasEntre("2026-12-16", "2026-12-05")).toBe(-11);
    // 2028 es bisiesto: del 28 feb al 1 mar hay 2 días
    expect(diasEntre("2028-02-28", "2028-03-01")).toBe(2);
    expect(diasEntre("2027-02-28", "2027-03-01")).toBe(1);
  });
  it("sumarDias cruza meses, años y bisiestos", () => {
    expect(sumarDias("2026-12-30", -7)).toBe("2026-12-23");
    expect(sumarDias("2026-12-16", -45)).toBe("2026-11-01");
    expect(sumarDias("2026-12-16", 165)).toBe("2027-05-30");
    expect(sumarDias("2028-02-28", 1)).toBe("2028-02-29");
  });
});

describe("formato", () => {
  it("fechaCorta y fechaLarga", () => {
    expect(fechaCorta("2026-11-01")).toBe("1 nov");
    expect(fechaCorta("2026-12-16")).toBe("16 dic");
    expect(fechaLarga("2026-12-16")).toBe("16 de diciembre");
    expect(fechaLarga("2026-12-30")).toBe("30 de diciembre");
  });
  it("enDias", () => {
    expect(enDias(0)).toBe("hoy");
    expect(enDias(1)).toBe("mañana");
    expect(enDias(14)).toBe("en 14 días");
  });
  it("haceDias", () => {
    expect(haceDias(0)).toBe("hoy");
    expect(haceDias(-3)).toBe("hoy");
    expect(haceDias(1)).toBe("ayer");
    expect(haceDias(9)).toBe("hace 9 días");
  });
  it("plural", () => {
    expect(plural(1, "hito", "hitos")).toBe("hito");
    expect(plural(0, "hito", "hitos")).toBe("hitos");
    expect(plural(2, "hito", "hitos")).toBe("hitos");
  });
  it("formatoPeso: coma decimal, máximo 2 decimales y sin agrupar", () => {
    expect(formatoPeso(10)).toBe("10");
    expect(formatoPeso(0.5)).toBe("0,5");
    expect(formatoPeso(2.5)).toBe("2,5");
    expect(formatoPeso(1.255)).toMatch(/^1,2[56]$/); // máx. 2 decimales (redondeo del motor)
    expect(formatoPeso(12345)).toBe("12345");
  });
  it("fechaHora en hora local: 21:04 UTC = 15:04 en UTC−6", () => {
    expect(fechaHora("2026-12-16T21:04:00.000Z")).toBe("16 dic, 15:04");
  });
});
