// L7: siguienteDe y hitoDeSiguiente (h1-web.md §5.4, W9).
import { describe, expect, it } from "vitest";
import { hitoDeSiguiente, siguienteDe } from "../../src/logica/siguiente";
import { planificar } from "../../src/logica/urgencia";
import { HOY, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";

function filaCon(tracks: ReturnType<typeof pista>[]) {
  const p = proyecto({ id: idDe("sig"), snapshot: snapshot({ tracks }) });
  const r = planificar([p], HOY);
  return (r.activos[0] ?? r.inactivos[0])!;
}

describe("L7 siguienteDe", () => {
  it("tarea normal", () => {
    const s = siguienteDe(filaCon([pista({ milestones: [hito({ name: "Base" })], task: "Escribir el lector" })]));
    expect(s.k).toBe("tarea");
    if (s.k !== "tarea") return;
    expect(s.tarea).toBe("Escribir el lector");
    expect(typeof s.hito).toBe("string");
    expect(s.hito.length).toBeGreaterThan(0);
  });

  it("tarea con texto vacío (task === \"\") sigue siendo una tarea", () => {
    const s = siguienteDe(filaCon([pista({ task: "" })]));
    expect(s.k).toBe("tarea");
    if (s.k !== "tarea") return;
    // El diseño dice que se muestra «(tarea sin texto)»; se acepta que la función devuelva "" o ese texto.
    expect(["", "(tarea sin texto)"]).toContain(s.tarea);
  });

  it("esperando a terceros con «mientras tanto» → mientras, con su waiting_on", () => {
    const s = siguienteDe(
      filaCon([
        pista({
          milestones: [hito({ name: "Capítulo 3" }), hito({ id: "H1", name: "Capítulo 4" })],
          task: null,
          waiting_on: ["Revisión de la asesora"],
          meanwhile: { milestone: "Capítulo 4", task: "Redactar la metodología" },
        }),
      ]),
    );
    expect(s).toMatchObject({ k: "mientras", tarea: "Redactar la metodología", esperando: ["Revisión de la asesora"] });
  });

  it("solo esperando a terceros → esperando", () => {
    const s = siguienteDe(
      filaCon([pista({ task: null, waiting_on: ["Firma del cliente", "Logo final"], meanwhile: null })]),
    );
    expect(s).toMatchObject({ k: "esperando", esperando: ["Firma del cliente", "Logo final"] });
  });

  it("nada pendiente → nada", () => {
    const s = siguienteDe(
      filaCon([pista({ milestones: [hito({ complete: true })], nextMilestone: null, task: null, waiting_on: [], meanwhile: null })]),
    );
    expect(s).toEqual({ k: "nada" });
  });

  it("va primero la pista de la fecha más urgente aunque esté después en el archivo", () => {
    const s = siguienteDe(
      filaCon([
        pista({ name: "Web", milestones: [hito({ fecha: "2027-01-20" })], task: "Resumen de compra" }),
        pista({ name: "Pagos", milestones: [hito({ fecha: "2026-12-30" })], task: "Webhook de pago confirmado" }),
      ]),
    );
    expect(s).toMatchObject({ k: "tarea", tarea: "Webhook de pago confirmado" });
    if (s.k === "tarea") expect(s.track.name).toBe("Pagos");
  });

  it("una tarea en cualquier pista candidata gana a un «mientras tanto» de la pista urgente", () => {
    const s = siguienteDe(
      filaCon([
        pista({ name: "Pagos", milestones: [hito({ fecha: "2026-12-20" })], task: null, waiting_on: ["Banco"], meanwhile: { milestone: "Envíos", task: "Tarifas" } }),
        pista({ name: "Web", milestones: [hito({ fecha: "2027-01-20" })], task: "Carrito" }),
      ]),
    );
    expect(s).toMatchObject({ k: "tarea", tarea: "Carrito" });
  });

  it("las pistas pausadas de un proyecto activo no son candidatas", () => {
    const s = siguienteDe(
      filaCon([
        pista({ name: "Web", task: null, waiting_on: ["Diseño aprobado"], meanwhile: null }),
        pista({ name: "Viejo", status: "paused", task: "Tarea olvidada" }),
      ]),
    );
    expect(s).toMatchObject({ k: "esperando", esperando: ["Diseño aprobado"] });
  });

  it("si el proyecto está inactivo, considera todas las pistas", () => {
    const s = siguienteDe(filaCon([pista({ status: "paused", task: "Retomar la bitácora" })]));
    expect(s).toMatchObject({ k: "tarea", tarea: "Retomar la bitácora" });
  });
});

describe("L7 hitoDeSiguiente", () => {
  it("primer hito no completo cuyo nombre es next.milestone (los nombres pueden repetirse)", () => {
    // con nombres como los produce el lector (spec §2.5), dos encabezados iguales dan el mismo name
    const h0 = hito({ id: "H1", name: "H1 Pagos", complete: true });
    const h1 = hito({ id: "H1", name: "H1 Pagos" });
    const h2 = hito({ id: "H1", name: "H1 Pagos" });
    const t = pista({ milestones: [h0, h1, h2], nextMilestone: "H1 Pagos" });
    expect(hitoDeSiguiente(t)).toBe(h1);
  });
  it("next.milestone null → null", () => {
    expect(hitoDeSiguiente(pista({ milestones: [hito({ complete: true })], nextMilestone: null }))).toBeNull();
  });
});
