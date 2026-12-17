// L16 y L17: mini resumen del encabezado (h1-web.md §5.8, W8, W22). Hoy = 2026-12-16.
import { describe, expect, it } from "vitest";
import { resumir } from "../../src/logica/resumen";
import { planificar } from "../../src/logica/urgencia";
import { resumenTexto } from "../../src/textos";
import { dia, HOY, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";

// Riego Fino: H1 vencido (no firme) que arrastra 2 hitos en riesgo (cascada, roadmap-v1 §5).
const riego = proyecto({
  id: idDe("riego"),
  name: "Riego Fino",
  snapshot: snapshot({
    name: "Riego Fino",
    tracks: [
      pista({
        milestones: [
          hito({ id: "H1", name: "Sensores", fecha: "2026-12-05", status: "overdue" }),
          hito({ id: "H2", name: "Panel", fecha: "2026-12-20", status: "at_risk" }),
          hito({ id: "H3", name: "Alertas", fecha: "2027-01-10", status: "at_risk" }),
        ],
      }),
    ],
  }),
});
// Tienda Ceiba: próxima fecha firme el 30 dic (Pagos H0) y una fecha no firme después.
const tienda = proyecto({
  id: idDe("tienda"),
  name: "Tienda Ceiba",
  snapshot: snapshot({
    name: "Tienda Ceiba",
    tracks: [
      pista({ name: "Web", milestones: [hito({ id: "H1", name: "Carrito", fecha: "2027-01-20" })] }),
      pista({ name: "Pagos", milestones: [hito({ id: "H0", name: "Pasarela", fecha: "2026-12-30", firm: true, percent: 33 })] }),
    ],
  }),
});
// Tesis Sismo: una fecha firme más lejana (no debe ganar) y otra firme ya pasada en un hito cumplido.
const tesis = proyecto({
  id: idDe("tesis"),
  name: "Tesis Sismo",
  snapshot: snapshot({
    name: "Tesis Sismo",
    tracks: [
      pista({
        milestones: [
          hito({ id: "H1", complete: true, fecha: "2026-12-01", firm: true, status: "met" }),
          hito({ id: "H2", name: "Capítulo 3", fecha: "2027-02-15", firm: true }),
        ],
      }),
    ],
  }),
});
// Bitácora Local: en pausa, con una fecha firme cercana que no cuenta.
const bitacora = proyecto({
  id: idDe("bitacora"),
  name: "Bitácora Local",
  snapshot: snapshot({ name: "Bitácora Local", tracks: [pista({ status: "paused", milestones: [hito({ fecha: "2026-12-18", firm: true })] })] }),
});

const plan = planificar([tesis, bitacora, tienda, riego], HOY);

const historias = {
  // avance el 12 dic, dentro de [10 dic, 16 dic]
  [tienda.id]: { estado: "lista" as const, days: [dia("2026-12-01", 2), dia("2026-12-12", 4)] },
  // último avance el 20 nov
  [riego.id]: { estado: "lista" as const, days: [dia("2026-11-01", 1), dia("2026-11-20", 2)] },
  // último avance el 30 nov
  [tesis.id]: { estado: "lista" as const, days: [dia("2026-11-15", 1), dia("2026-11-30", 2)] },
  // la del pausado no hace falta para la frase de avance
};

describe("L16 resumir + resumenTexto", () => {
  it("cuenta, vencidas con arrastre, próxima firme y avance de la semana", () => {
    const r = resumir(plan, historias, HOY);
    expect(r.activos).toBe(3);
    expect(r.inactivos).toBe(1);
    expect(r.vencidas).toEqual({ proyectos: ["Riego Fino"], arrastrados: 2 });
    expect(r.proximaFirme).toEqual({ fecha: "2026-12-30", proyecto: "Tienda Ceiba" });
    expect(r.avanceSemana).toEqual(["Tienda Ceiba"]);
  });

  it("texto exacto del ejemplo de §5.8, sin «!»", () => {
    const t = resumenTexto(resumir(plan, historias, HOY));
    expect(t).toBe(
      "3 proyectos activos y 1 en pausa. Una fecha vencida, en Riego Fino, que mueve 2 hitos detrás. " +
        "La próxima fecha firme es el 30 de diciembre (Tienda Ceiba). Esta semana hubo avance en Tienda Ceiba.",
    );
    expect(t).not.toMatch(/[!¡]/);
    expect(t).not.toMatch(/sin moverse|quiet/i);
  });

  it("el avance del día hoy−6 cuenta y el de hoy−7 no", () => {
    const h = {
      ...historias,
      [tienda.id]: { estado: "lista" as const, days: [dia("2026-12-01", 2), dia("2026-12-09", 4)] }, // hoy−7
      [tesis.id]: { estado: "lista" as const, days: [dia("2026-12-01", 2), dia("2026-12-10", 4)] }, // hoy−6
    };
    expect(resumir(plan, h, HOY).avanceSemana).toEqual(["Tesis Sismo"]);
  });
});

describe("L17 resumir con historias pendientes", () => {
  it("si falta alguna historia de un activo → avanceSemana null y el texto sin la frase de avance", () => {
    const h = { ...historias, [tesis.id]: { estado: "cargando" as const } };
    const r = resumir(plan, h, HOY);
    expect(r.avanceSemana).toBeNull();
    const t = resumenTexto(r);
    expect(t).toBe(
      "3 proyectos activos y 1 en pausa. Una fecha vencida, en Riego Fino, que mueve 2 hitos detrás. " +
        "La próxima fecha firme es el 30 de diciembre (Tienda Ceiba).",
    );
    expect(t).not.toContain("Esta semana");
  });

  it("si una historia falla, cuenta como sin avance (la frase sí aparece)", () => {
    const h = { ...historias, [tesis.id]: { estado: "error" as const } };
    expect(resumir(plan, h, HOY).avanceSemana).toEqual(["Tienda Ceiba"]);
  });

  it("sin ninguna historia todavía → null", () => {
    expect(resumir(plan, {}, HOY).avanceSemana).toBeNull();
  });
});
