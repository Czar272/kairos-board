// L22–L26: geometría del Gantt (h1-web.md §5.10, W19). Lógica pura de E3, se prueba ya.
// Hoy = 2026-12-16 → ventana 2026-11-01 … 2027-05-30 (45 días atrás, 165 adelante, 210 en total).
import { describe, expect, it } from "vitest";
import {
  geometriaPista,
  inicioProyecto,
  marcasMes,
  pctCss,
  scrollInicial,
  VENTANA_ADELANTE,
  VENTANA_ATRAS,
  ventana,
  x,
  X_HOY,
} from "../../src/logica/gantt";
import { dia, HOY, hito, pista } from "../datos/fabricas";

const V = ventana(HOY);
const pct = (dias: number) => (dias / 210) * 100;

describe("L22 ventana, x, X_HOY y marcasMes", () => {
  it("constantes y ventana", () => {
    expect(VENTANA_ATRAS).toBe(45);
    expect(VENTANA_ADELANTE).toBe(165);
    expect(V).toEqual({ inicio: "2026-11-01", fin: "2027-05-30", dias: 210 });
  });

  it("x del inicio, de hoy y del fin", () => {
    expect(x("2026-11-01", V)).toBe(0);
    expect(x("2026-12-16", V)).toBeCloseTo(21.43, 2);
    expect(x("2027-05-30", V)).toBe(100);
  });

  it("x no recorta fuera de la ventana", () => {
    expect(x("2026-10-01", V)).toBeCloseTo(pct(-31), 6);
    expect(x("2027-08-01", V)).toBeGreaterThan(100);
  });

  it("X_HOY = 45/210 × 100", () => {
    expect(X_HOY).toBeCloseTo(21.428571, 5);
  });

  it("marcas: día 1 de cada mes en (inicio, fin]; enero lleva el año", () => {
    const m = marcasMes(V);
    // el 1 nov es el inicio y queda fuera (intervalo abierto a la izquierda)
    expect(m.map((k) => k.iso)).toEqual(["2026-12-01", "2027-01-01", "2027-02-01", "2027-03-01", "2027-04-01", "2027-05-01"]);
    expect(m[0]!.x).toBeCloseTo(pct(30), 6);
    expect(m[1]!.x).toBeCloseTo(pct(61), 6);
    expect(m[1]!.etiqueta).toBe("ene 2027");
    expect(m[0]!.etiqueta).toBe("dic");
    expect(m[2]!.etiqueta).toBe("feb");
  });
});

describe("L23 geometriaPista", () => {
  it("inicio 11-01; H0 el 11-30; H1 el 12-30", () => {
    const t = pista({ milestones: [hito({ id: "H0", fecha: "2026-11-30", complete: true, status: "met" }), hito({ id: "H1", name: "Carrito", fecha: "2026-12-30" })] });
    const g = geometriaPista(t, "2026-11-01", HOY, V, false);
    expect(g.bloques).toHaveLength(2);
    const [b0, b1] = g.bloques;
    expect(b0).toMatchObject({ milestoneIndex: 0, desde: "2026-11-01", hasta: "2026-11-30", izq: 0, cortadoInicio: false, cortadoFin: false, esPrimero: true, banderinInicio: true, banderinFin: true });
    // 29 días → 13,81 %
    expect(b0!.ancho).toBeCloseTo(pct(29), 6);
    expect(b0!.angosto).toBe(false);
    expect(b0!.medio).toBe(false);
    expect(b1).toMatchObject({ milestoneIndex: 1, desde: "2026-11-30", hasta: "2026-12-30", esPrimero: false, banderinFin: true });
    expect(b1!.izq).toBeCloseTo(pct(29), 6);
    expect(b1!.ancho).toBeCloseTo(pct(30), 6);
    expect(g.poste).toEqual({ x: 0, cortado: false });
    expect(g.sinFechas).toBe(false);
    expect(g.sinFecha).toBeNull();
    expect(g.remate).not.toBeNull();
  });

  it("H1 con fecha ≤ la de H0 → H1 desde = fecha − 7", () => {
    const t = pista({ milestones: [hito({ id: "H0", fecha: "2026-12-30" }), hito({ id: "H1", fecha: "2026-12-20" })] });
    const g = geometriaPista(t, "2026-11-01", HOY, V, false);
    expect(g.bloques[1]!.desde).toBe("2026-12-13");
    expect(g.bloques[1]!.izq).toBeCloseTo(pct(42), 6);
    expect(g.bloques[1]!.ancho).toBeCloseTo(pct(7), 6);
  });

  it("H1 con la misma fecha que H0 → también desde = fecha − 7", () => {
    const t = pista({ milestones: [hito({ id: "H0", fecha: "2026-12-30" }), hito({ id: "H1", fecha: "2026-12-30" })] });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).bloques[1]!.desde).toBe("2026-12-23");
  });

  it("inicio 2026-08-01 (antes de la ventana); H0 el 11-20 → cortado al inicio, sin banderín, poste cortado", () => {
    const t = pista({ milestones: [hito({ fecha: "2026-11-20" })] });
    const g = geometriaPista(t, "2026-08-01", HOY, V, false);
    const b = g.bloques[0]!;
    expect(b.cortadoInicio).toBe(true);
    expect(b.izq).toBe(0);
    expect(b.ancho).toBeCloseTo(pct(19), 6);
    expect(b.banderinInicio).toBe(false);
    expect(g.poste?.cortado).toBe(true);
  });

  it("H0 el 2026-09-01 sale antes de la ventana → sin bloque; el siguiente empieza el 09-01", () => {
    const t = pista({ milestones: [hito({ id: "H0", fecha: "2026-09-01", complete: true, status: "met" }), hito({ id: "H1", fecha: "2026-12-30" })] });
    const g = geometriaPista(t, "2026-08-01", HOY, V, false);
    expect(g.bloques).toHaveLength(1);
    expect(g.bloques[0]).toMatchObject({ milestoneIndex: 1, desde: "2026-09-01", hasta: "2026-12-30", cortadoInicio: true, izq: 0 });
    expect(g.bloques[0]!.ancho).toBeCloseTo(pct(59), 6);
  });

  it("H5 el 2027-08-01 → cortado al final, sin banderín de fin", () => {
    const t = pista({ milestones: [hito({ id: "H5", fecha: "2027-08-01" })] });
    const g = geometriaPista(t, "2026-11-01", HOY, V, false);
    expect(g.bloques[0]).toMatchObject({ cortadoFin: true, banderinFin: false, izq: 0, ancho: 100 });
  });

  it("H0 overdue el 12-05 → retraso de x(12-05) = 16,19 a X_HOY = 21,43", () => {
    const t = pista({ milestones: [hito({ fecha: "2026-12-05", status: "overdue" })] });
    const r = geometriaPista(t, "2026-11-01", HOY, V, false).bloques[0]!.retraso;
    expect(r).not.toBeNull();
    expect(r!.izq).toBeCloseTo(16.19, 2);
    // 11 días de retraso → 5,24 %
    expect(r!.ancho).toBeCloseTo(pct(11), 6);
  });

  it("solo los vencidos llevan retraso", () => {
    const t = pista({ milestones: [hito({ fecha: "2026-12-10", status: "on_time" })] });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).bloques[0]!.retraso).toBeNull();
  });

  it("sin hitos con fecha → sinFechas, sin poste ni bloques", () => {
    const t = pista({ milestones: [hito({ fecha: null }), hito({ id: "H1", fecha: null })] });
    const g = geometriaPista(t, "2026-11-01", HOY, V, false);
    expect(g.sinFechas).toBe(true);
    expect(g.poste).toBeNull();
    expect(g.bloques).toEqual([]);
  });

  it("pista sin hitos → sinFechas", () => {
    const g = geometriaPista(pista({ milestones: [], nextMilestone: null, task: null }), "2026-11-01", HOY, V, false);
    expect(g.sinFechas).toBe(true);
    expect(g.bloques).toEqual([]);
  });

  it("2 hitos con fecha y 1 sin fecha → sinFecha.n = 1", () => {
    const t = pista({ milestones: [hito({ id: "H0", fecha: "2026-11-30" }), hito({ id: "H1", fecha: null }), hito({ id: "H2", fecha: "2026-12-30" })] });
    const g = geometriaPista(t, "2026-11-01", HOY, V, false);
    expect(g.sinFecha?.n).toBe(1);
    expect(g.bloques).toHaveLength(2);
    expect(g.remate).toBeNull();
  });

  it("bloque angosto (< 3,4 %) y medio (< 9 %)", () => {
    // H1 desde = 12-30 − 7 = 12-23 → 7 días = 3,33 % → angosto y medio
    const t = pista({ milestones: [hito({ id: "H0", fecha: "2026-12-30" }), hito({ id: "H1", fecha: "2026-12-30" })] });
    const b = geometriaPista(t, "2026-11-01", HOY, V, false).bloques[1]!;
    expect(b.angosto).toBe(true);
    expect(b.medio).toBe(true);
  });

  it("esSiguiente marca el hito de next.milestone; inactivo nunca", () => {
    const t = pista({ milestones: [hito({ id: "H0", name: "Base", complete: true, fecha: "2026-11-30", status: "met" }), hito({ id: "H1", name: "Carrito", fecha: "2026-12-30" })] });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).bloques.map((b) => b.esSiguiente)).toEqual([false, true]);
    expect(geometriaPista(t, "2026-11-01", HOY, V, true).bloques.map((b) => b.esSiguiente)).toEqual([false, false]);
  });

  it("riesgo = riesgo anticipado y no inactivo", () => {
    const t = pista({ milestones: [hito({ fecha: "2026-12-30", firm: true, percent: 33 })] });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).bloques[0]!.riesgo).toBe(true);
    expect(geometriaPista(t, "2026-11-01", HOY, V, true).bloques[0]!.riesgo).toBe(false);
  });
});

describe("L24 píldora", () => {
  it("next.task → siguiente, con tallo, en X_HOY", () => {
    const t = pista({ milestones: [hito({ fecha: "2026-12-30" })], task: "Webhook de pago confirmado" });
    const p = geometriaPista(t, "2026-11-01", HOY, V, false).pildora;
    expect(p).toMatchObject({ k: "siguiente", texto: "Webhook de pago confirmado", conTallo: true, aDerecha: false });
    expect(p!.x).toBeCloseTo(X_HOY, 6);
  });

  it("si el hito con fecha anterior al siguiente vence después de hoy → x = x(fecha de ese anterior)", () => {
    const t = pista({
      milestones: [hito({ id: "H0", name: "Catálogo", complete: true, fecha: "2026-12-30", status: "met" }), hito({ id: "H1", name: "Carrito", fecha: "2027-01-30" })],
      task: "Resumen de compra",
    });
    const p = geometriaPista(t, "2026-11-01", HOY, V, false).pildora!;
    expect(p.x).toBeCloseTo(pct(59), 6);
  });

  it("aDerecha cuando x > 68", () => {
    // anterior el 2027-04-01 → 151 días → 71,9 %
    const t = pista({
      milestones: [hito({ id: "H0", complete: true, fecha: "2027-04-01", status: "met" }), hito({ id: "H1", name: "Final", fecha: "2027-05-01" })],
      task: "Cerrar",
    });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).pildora!.aDerecha).toBe(true);
  });

  it("meanwhile → mientras, sin tallo, destino = hito del «mientras tanto»", () => {
    const t = pista({
      milestones: [hito({ name: "Capítulo 3" }), hito({ id: "H1", name: "Capítulo 4" })],
      task: null,
      waiting_on: ["Revisión de la asesora"],
      meanwhile: { milestone: "Capítulo 4", task: "Redactar la metodología" },
    });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).pildora).toMatchObject({
      k: "mientras",
      texto: "Redactar la metodología",
      hitoDestino: "Capítulo 4",
      conTallo: false,
    });
  });

  it("solo esperando → esperando, waiting_on unido con « y », con tallo", () => {
    const t = pista({ task: null, waiting_on: ["Firma del cliente", "Logo final"], meanwhile: null });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).pildora).toMatchObject({
      k: "esperando",
      texto: "Firma del cliente y Logo final",
      conTallo: true,
    });
  });

  it("next.milestone null y activo → sin píldora", () => {
    const t = pista({ milestones: [hito({ complete: true })], nextMilestone: null, task: null });
    expect(geometriaPista(t, "2026-11-01", HOY, V, false).pildora).toBeNull();
  });

  it("inactivo → pausa, con la tarea o «sin tarea pendiente», con tallo", () => {
    const conTarea = pista({ status: "paused", task: "Retomar la bitácora" });
    expect(geometriaPista(conTarea, "2026-11-01", HOY, V, true).pildora).toMatchObject({ k: "pausa", texto: "Retomar la bitácora", conTallo: true });
    const sinTarea = pista({ status: "paused", milestones: [hito({ complete: true })], nextMilestone: null, task: null });
    expect(geometriaPista(sinTarea, "2026-11-01", HOY, V, true).pildora).toMatchObject({ k: "pausa", texto: "sin tarea pendiente", conTallo: true });
  });
});

describe("L25 inicioProyecto", () => {
  it("con historial → primer día, fuente primer_push", () => {
    expect(inicioProyecto([dia("2026-11-01", 1), dia("2026-11-05", 2)], "2026-10-20T15:00:00.000Z")).toEqual({ dia: "2026-11-01", fuente: "primer_push" });
  });
  it("sin historial (null) → día local del alta", () => {
    // 03:00 UTC del 5 nov = 21:00 del 4 nov en UTC−6
    expect(inicioProyecto(null, "2026-11-05T03:00:00.000Z")).toEqual({ dia: "2026-11-04", fuente: "alta" });
  });
  it("historial vacío → alta", () => {
    expect(inicioProyecto([], "2026-11-05T18:00:00.000Z")).toEqual({ dia: "2026-11-05", fuente: "alta" });
  });
});

describe("L26 scrollInicial", () => {
  it("móvil: tx = 208 + 944 × 0,2142857 = 410,29 > 216 → 410,29 − 208 − 24 = 178,29", () => {
    expect(scrollInicial(208, 1152, 360)).toBeCloseTo(178.2857, 3);
  });
  it("escritorio ancho: 410,29 ≤ 840 → 0", () => {
    expect(scrollInicial(208, 1152, 1400)).toBe(0);
  });
});

describe("pctCss (B9)", () => {
  it("entero 0–100 recortado con %, null → 0%", () => {
    expect(pctCss(33)).toBe("33%");
    expect(pctCss(0)).toBe("0%");
    expect(pctCss(100)).toBe("100%");
    expect(pctCss(null)).toBe("0%");
    expect(pctCss(150)).toBe("100%");
    expect(pctCss(-5)).toBe("0%");
  });
  it("la salida siempre cumple /^\\d{1,3}%$/", () => {
    for (const v of [33.7, Number.NaN, 1e9, -0]) expect(pctCss(v)).toMatch(/^\d{1,3}%$/);
  });
});
