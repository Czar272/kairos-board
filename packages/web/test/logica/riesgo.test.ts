// L10 y L11: «en riesgo» anticipado (h1-web.md §5.6, W18; ux-tablero.md §11.4). Hoy = 2026-12-16.
import { describe, expect, it } from "vitest";
import { esRiesgoAnticipado, RIESGO_DIAS, RIESGO_PCT, riesgoDeFila, riesgoTexto } from "../../src/logica/riesgo";
import { planificar } from "../../src/logica/urgencia";
import { HOY, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";

// Normaliza espacios duros (NBSP o fino) por si el texto usa «33 %» con espacio no separable.
const norm = (s: string) => s.replace(/[  ]/g, " ");

describe("L10 esRiesgoAnticipado", () => {
  it("constantes fijas", () => {
    expect(RIESGO_DIAS).toBe(14);
    expect(RIESGO_PCT).toBe(50);
  });

  it.each([
    ["firme, on_time, 14 días, 33 %", hito({ fecha: "2026-12-30", firm: true, status: "on_time", percent: 33 }), true],
    ["firme, at_risk, 0 días, 0 %", hito({ fecha: "2026-12-16", firm: true, status: "at_risk", percent: 0 }), true],
    ["15 días", hito({ fecha: "2026-12-31", firm: true, percent: 33 }), false],
    ["50 %", hito({ fecha: "2026-12-30", firm: true, percent: 50 }), false],
    ["49 %", hito({ fecha: "2026-12-30", firm: true, percent: 49 }), true],
    ["firm: false", hito({ fecha: "2026-12-30", firm: false, percent: 33 }), false],
    ["overdue", hito({ fecha: "2026-12-20", firm: true, status: "overdue", percent: 33 }), false],
    ["met", hito({ fecha: "2026-12-20", firm: true, status: "met", percent: 33 }), false],
    ["complete: true", hito({ fecha: "2026-12-20", firm: true, status: "on_time", complete: true, percent: 33 }), false],
    ["−1 día (dato viejo, sigue on_time)", hito({ fecha: "2026-12-15", firm: true, status: "on_time", percent: 33 }), false],
    ["percent: null", hito({ fecha: "2026-12-30", firm: true, percent: null }), false],
    ["sin fecha", hito({ fecha: null, percent: 10 }), false],
  ])("%s", (_nombre, m, esperado) => {
    expect(esRiesgoAnticipado(m, HOY)).toBe(esperado);
  });
});

describe("riesgoDeFila", () => {
  it("elige el de menor dleft entre las abiertas que cumplen", () => {
    const p = proyecto({
      id: idDe("riesgo"),
      snapshot: snapshot({
        tracks: [
          pista({ name: "Web", milestones: [hito({ fecha: "2026-12-26", firm: true, percent: 10 })] }),
          pista({ name: "Pagos", milestones: [hito({ fecha: "2026-12-21", firm: true, percent: 20 })] }),
          pista({ name: "Envíos", milestones: [hito({ fecha: "2026-12-18", firm: false, percent: 0 })] }),
        ],
      }),
    });
    const f = planificar([p], HOY).activos[0]!;
    const r = riesgoDeFila(f, HOY);
    expect(r?.trackIndex).toBe(1);
    expect(r?.dleft).toBe(5);
  });

  it("proyecto inactivo → null", () => {
    const p = proyecto({
      id: idDe("pausa"),
      snapshot: snapshot({ tracks: [pista({ status: "paused", milestones: [hito({ fecha: "2026-12-30", firm: true, percent: 10 })] })] }),
    });
    const f = planificar([p], HOY).inactivos[0]!;
    expect(riesgoDeFila(f, HOY)).toBeNull();
  });

  it("sin hitos que cumplan → null", () => {
    const p = proyecto({ id: idDe("bien"), snapshot: snapshot({ tracks: [pista({ milestones: [hito({ fecha: "2026-12-30", firm: true, percent: 80 })] })] }) });
    expect(riesgoDeFila(planificar([p], HOY).activos[0]!, HOY)).toBeNull();
  });
});

describe("L11 riesgoTexto", () => {
  const pagos = pista({ name: "Pagos", milestones: [hito({ id: "H0", name: "Pasarela", fecha: "2026-12-30", firm: true, percent: 33 })] });
  const abierta = (dleft: number, track = pagos) => ({ track, trackIndex: 1, milestone: track.milestones[0]!, milestoneIndex: 0, dleft });

  it("14 días, varias pistas", () => {
    expect(norm(riesgoTexto(abierta(14), true))).toBe("Faltan 14 días para H0 de Pagos (firme) y lleva 33 %.");
  });
  it("1 día, varias pistas", () => {
    expect(norm(riesgoTexto(abierta(1), true))).toBe("Falta 1 día para H0 de Pagos (firme) y lleva 33 %.");
  });
  it("0 días, varias pistas", () => {
    expect(norm(riesgoTexto(abierta(0), true))).toBe("H0 de Pagos (firme) vence hoy y lleva 33 %.");
  });
  it("una sola pista: sin «de ‹pista›»", () => {
    expect(norm(riesgoTexto(abierta(14), false))).toBe("Faltan 14 días para H0 (firme) y lleva 33 %.");
    expect(norm(riesgoTexto(abierta(1), false))).toBe("Falta 1 día para H0 (firme) y lleva 33 %.");
    expect(norm(riesgoTexto(abierta(0), false))).toBe("H0 (firme) vence hoy y lleva 33 %.");
  });
  it("varias pistas pero la pista sin nombre: sin «de ‹pista›»", () => {
    const sinNombre = pista({ name: null, milestones: [hito({ id: "H2", fecha: "2026-12-30", firm: true, percent: 10 })] });
    expect(norm(riesgoTexto(abierta(3, sinNombre), true))).toBe("Faltan 3 días para H2 (firme) y lleva 10 %.");
  });
  it("sin signos de exclamación", () => {
    expect(riesgoTexto(abierta(5), true)).not.toMatch(/[!¡]/);
  });
});
