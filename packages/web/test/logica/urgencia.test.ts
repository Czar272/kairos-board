// L4, L5, L6 y L12: orden por urgencia C13 (h1-web.md §5.3; ux-tablero.md §2). Hoy = 2026-12-16.
import { describe, expect, it } from "vitest";
import { planificar } from "../../src/logica/urgencia";
import { motivoTexto } from "../../src/textos";
import { congelar, HOY, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";

function unProyecto(nombre: string, tracks: ReturnType<typeof pista>[], extra: { created_at?: string } = {}) {
  return proyecto({ id: idDe(nombre), name: nombre, snapshot: snapshot({ name: nombre, tracks }), ...extra });
}

describe("L4 planificar: grupo, motivo y salud", () => {
  it("H1 vencido el 2026-12-05 → grupo 0, «H1 venció hace 11 días», salud late", () => {
    const p = unProyecto("riego", [pista({ milestones: [hito({ id: "H1", name: "Sensores", fecha: "2026-12-05", status: "overdue" })] })]);
    const { activos, inactivos, sinEnvio } = planificar([p], HOY);
    expect(inactivos).toEqual([]);
    expect(sinEnvio).toEqual([]);
    expect(activos).toHaveLength(1);
    const f = activos[0]!;
    expect(f.grupo).toBe(0);
    // 16 − 5 = 11 días de retraso
    expect(f.motivo).toEqual({ k: "overdue", hito: "H1", dias: 11 });
    expect(f.salud).toBe("late");
    expect(f.inactivo).toBe(false);
    expect(f.vencidas).toHaveLength(1);
    expect(f.primera?.dleft).toBe(-11);
    expect(motivoTexto(f.motivo, false)).toBe("H1 venció hace 11 días");
  });

  it("dos en grupo 0 con 3 y 11 días de retraso → primero el de 11", () => {
    const tres = unProyecto("tres", [pista({ milestones: [hito({ fecha: "2026-12-13", status: "overdue" })] })]);
    const once = unProyecto("once", [pista({ milestones: [hito({ fecha: "2026-12-05", status: "overdue" })] })]);
    const { activos } = planificar([tres, once], HOY);
    expect(activos.map((f) => f.grupo)).toEqual([0, 0]);
    expect(activos.map((f) => f.proyecto.id)).toEqual([once.id, tres.id]);
  });

  it("la siguiente fecha es at_risk y la vencida está en una pista pausada → grupo 1, salud risk", () => {
    const p = unProyecto("mixto", [
      pista({ name: "Web", milestones: [hito({ fecha: "2026-12-20", status: "at_risk" })] }),
      pista({ name: "Pagos", status: "paused", milestones: [hito({ fecha: "2026-12-01", status: "overdue" })] }),
    ]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(1);
    expect(f.motivo).toEqual({ k: "at_risk", hito: "H0", dleft: 4 });
    expect(f.vencidas).toEqual([]);
    expect(f.salud).toBe("risk");
  });

  it("on_time el 2026-12-30 → grupo 2, dleft 14, salud ok", () => {
    const p = unProyecto("tienda", [pista({ milestones: [hito({ fecha: "2026-12-30", firm: true })] })]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(2);
    expect(f.primera?.dleft).toBe(14);
    // una sola pista → pista null en el motivo
    expect(f.motivo).toEqual({ k: "upcoming", hito: "H0", pista: null, firme: true, dleft: 14 });
    expect(f.salud).toBe("ok");
  });

  it("con más de una pista, el motivo upcoming nombra la pista", () => {
    const p = unProyecto("dos", [
      pista({ name: "Web", milestones: [hito({ fecha: "2027-01-20" })] }),
      pista({ name: "Pagos", milestones: [hito({ fecha: "2026-12-30", firm: true })] }),
    ]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.motivo).toEqual({ k: "upcoming", hito: "H0", pista: "Pagos", firme: true, dleft: 14 });
    expect(f.primera?.trackIndex).toBe(1);
  });

  it("on_time con fecha pasada (dato viejo) sigue en grupo 2 con dleft −6 y el estado del snapshot", () => {
    const p = unProyecto("viejo", [pista({ milestones: [hito({ fecha: "2026-12-10", status: "on_time" })] })]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(2);
    expect(f.primera?.dleft).toBe(-6);
    expect(f.primera?.milestone.deadline?.status).toBe("on_time");
    expect(f.vencidas).toEqual([]);
  });

  it("sin fechas pendientes → grupo 3, sin_fechas; salud none si quedan hitos abiertos", () => {
    const p = unProyecto("huerto", [pista({ milestones: [hito({ fecha: null })] })]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(3);
    expect(f.motivo).toEqual({ k: "sin_fechas" });
    expect(f.primera).toBeNull();
    expect(f.salud).toBe("none");
  });

  it("pista activa con todos sus hitos completos (con fecha cumplida) → grupo 3, salud done", () => {
    const p = unProyecto("listo", [pista({ milestones: [hito({ complete: true, fecha: "2026-11-30", status: "met" })] })]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(3);
    expect(f.abiertas).toEqual([]);
    expect(f.salud).toBe("done");
  });

  it("todas las pistas paused → inactivos, grupo 4, en_pausa, salud paused", () => {
    const p = unProyecto("bitacora", [pista({ status: "paused", milestones: [hito({ fecha: "2026-12-01", status: "overdue" })] })]);
    const r = planificar([p], HOY);
    expect(r.activos).toEqual([]);
    expect(r.inactivos).toHaveLength(1);
    const f = r.inactivos[0]!;
    expect(f.inactivo).toBe(true);
    expect(f.grupo).toBe(4);
    expect(f.motivo).toEqual({ k: "en_pausa" });
    expect(f.salud).toBe("paused");
  });

  it("una pista paused y otra done → grupo 4, en_pausa, paused", () => {
    const p = unProyecto("pd", [pista({ status: "paused" }), pista({ status: "done", milestones: [hito({ complete: true })] })]);
    const f = planificar([p], HOY).inactivos[0]!;
    expect(f.grupo).toBe(4);
    expect(f.motivo).toEqual({ k: "en_pausa" });
    expect(f.salud).toBe("paused");
  });

  it("todas done → grupo 4, terminado, salud done", () => {
    const p = unProyecto("fin", [pista({ status: "done", milestones: [hito({ complete: true })] })]);
    const f = planificar([p], HOY).inactivos[0]!;
    expect(f.grupo).toBe(4);
    expect(f.motivo).toEqual({ k: "terminado" });
    expect(f.salud).toBe("done");
  });

  it("si está inactivo, abiertas sale de todas las pistas (solo para mostrar)", () => {
    const p = unProyecto("pausa", [pista({ status: "paused", milestones: [hito({ fecha: "2027-01-10" })] })]);
    const f = planificar([p], HOY).inactivos[0]!;
    expect(f.abiertas).toHaveLength(1);
    expect(f.abiertas[0]?.dleft).toBe(25);
  });

  it("pista activa sin fechas y pista pausada con H2 vencido → grupo 3 (lo pausado no cuenta)", () => {
    const p = unProyecto("dw", [
      pista({ name: "Web", milestones: [hito({ fecha: null })] }),
      pista({ name: "Datos", status: "paused", milestones: [hito({ id: "H2", fecha: "2026-12-01", status: "overdue" })] }),
    ]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(3);
    expect(f.motivo).toEqual({ k: "sin_fechas" });
    expect(f.salud).toBe("none");
  });

  it("snapshot null → sinEnvio, en el orden del board", () => {
    const a = proyecto({ id: idDe("nulouno"), name: "Uno", snapshot: null });
    const b = proyecto({ id: idDe("conuno"), name: "Con datos" });
    const c = proyecto({ id: idDe("nulodos"), name: "Dos", snapshot: null });
    const r = planificar([a, b, c], HOY);
    expect(r.sinEnvio.map((p) => p.id)).toEqual([a.id, c.id]);
    expect(r.activos).toHaveLength(1);
  });

  it("abiertas se ordenan por dleft, luego pista y luego hito; ignora los hitos completos", () => {
    const p = unProyecto("orden", [
      pista({ milestones: [hito({ id: "H0", complete: true, fecha: "2026-12-01", status: "met" }), hito({ id: "H1", fecha: "2026-12-30" }), hito({ id: "H2", fecha: "2026-12-20" })] }),
      pista({ milestones: [hito({ id: "H0", fecha: "2026-12-20" })] }),
    ]);
    const f = planificar([p], HOY).activos[0]!;
    expect(f.abiertas.map((a) => [a.trackIndex, a.milestone.id, a.dleft])).toEqual([
      [0, "H2", 4],
      [1, "H0", 4],
      [0, "H1", 14],
    ]);
  });

  it("guarda la edad y la frescura del dato en la fila", () => {
    const p = proyecto({ id: idDe("edad"), last_seen_at: "2026-12-07T18:00:00.000Z" });
    const f = planificar([p], HOY).activos[0]!;
    expect(f.edad).toBe(9);
    expect(f.frescura).toBe("aging");
  });
});

describe("L5 orden: grupo, dleft y orden del board", () => {
  it("mismo grupo y mismo dleft → orden del board", () => {
    const b = unProyecto("bbb", [pista({ milestones: [hito({ fecha: "2026-12-30" })] })]);
    const a = unProyecto("aaa", [pista({ milestones: [hito({ fecha: "2026-12-30" })] })]);
    const r = planificar([b, a], HOY);
    expect(r.activos.map((f) => f.proyecto.id)).toEqual([b.id, a.id]);
    expect(r.activos.map((f) => f.ordenBoard)).toEqual([0, 1]);
  });

  it("grupo antes que dleft y dleft antes que el board", () => {
    const sinFechas = unProyecto("sinf", [pista({ milestones: [hito({ fecha: null })] })]);
    const lejos = unProyecto("lejos", [pista({ milestones: [hito({ fecha: "2027-01-30" })] })]);
    const cerca = unProyecto("cerca", [pista({ milestones: [hito({ fecha: "2026-12-21" })] })]);
    const riesgo = unProyecto("riesgo", [pista({ milestones: [hito({ fecha: "2027-02-01", status: "at_risk" })] })]);
    const vencido = unProyecto("vencido", [pista({ milestones: [hito({ fecha: "2026-12-15", status: "overdue" })] })]);
    const r = planificar([sinFechas, lejos, cerca, riesgo, vencido], HOY);
    expect(r.activos.map((f) => f.proyecto.id)).toEqual([vencido.id, riesgo.id, cerca.id, lejos.id, sinFechas.id]);
    expect(r.activos.map((f) => f.grupo)).toEqual([0, 1, 2, 2, 3]);
  });

  it("en el grupo 3 manda el orden del board", () => {
    const x = unProyecto("xxx", [pista({ milestones: [hito({ fecha: null })] })]);
    const y = unProyecto("yyy", [pista({ milestones: [hito({ fecha: null })] })]);
    expect(planificar([y, x], HOY).activos.map((f) => f.proyecto.id)).toEqual([y.id, x.id]);
  });

  it("las fechas firmes no suben de grupo", () => {
    const firme = unProyecto("firme", [pista({ milestones: [hito({ fecha: "2026-12-30", firm: true })] })]);
    const blanda = unProyecto("blanda", [pista({ milestones: [hito({ fecha: "2026-12-20" })] })]);
    expect(planificar([firme, blanda], HOY).activos.map((f) => f.proyecto.id)).toEqual([blanda.id, firme.id]);
  });
});

describe("L6 planificar nunca toca el snapshot", () => {
  it("con el board congelado en profundidad no lanza y las filas apuntan al mismo snapshot", () => {
    const p = congelar(
      unProyecto("congelado", [
        pista({ name: "Web", milestones: [hito({ fecha: "2026-12-30", percent: 33 }), hito({ id: "H1", fecha: null })] }),
        pista({ name: "Pagos", status: "paused" }),
      ]),
    );
    const snap = p.snapshot;
    let r: ReturnType<typeof planificar> | undefined;
    expect(() => {
      r = planificar([p], HOY);
    }).not.toThrow();
    expect(r!.activos[0]!.proyecto.snapshot).toBe(snap);
    expect(r!.activos[0]!.proyecto.snapshot.project.percent).toBe(50);
  });
});

describe("L12 el riesgo anticipado no cambia grupo, orden ni salud", () => {
  it("un hito firme a 14 días con 33 % se ordena igual que con 60 %", () => {
    const conRiesgo = (pct: number) =>
      unProyecto("tienda", [pista({ name: "Pagos", milestones: [hito({ fecha: "2026-12-30", firm: true, percent: pct })] })]);
    const otro = unProyecto("otro", [pista({ milestones: [hito({ fecha: "2026-12-30" })] })]);
    const a = planificar([otro, conRiesgo(33)], HOY).activos;
    const b = planificar([otro, conRiesgo(60)], HOY).activos;
    expect(a.map((f) => [f.proyecto.id, f.grupo, f.salud])).toEqual(b.map((f) => [f.proyecto.id, f.grupo, f.salud]));
    expect(a[1]!.salud).toBe("ok");
  });
});
