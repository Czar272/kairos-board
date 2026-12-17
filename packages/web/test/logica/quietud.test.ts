// L13, L14 y L15: nota de quietud (h1-web.md §5.7, W15; ux-tablero.md §11.5). Hoy = 2026-12-16.
import { describe, expect, it } from "vitest";
import {
  candidatoQuietud,
  claveNota,
  contextoNota,
  diasQuieto,
  notaVisible,
  QUIETUD_MIN,
  ultimoAvance,
} from "../../src/logica/quietud";
import { planificar } from "../../src/logica/urgencia";
import { dia, HOY, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";

describe("L13 ultimoAvance y diasQuieto", () => {
  it("historial vacío → null", () => {
    expect(ultimoAvance([])).toBeNull();
    expect(diasQuieto([], HOY)).toBeNull();
  });

  it("un solo día → cuenta desde el primer push", () => {
    const d = [dia("2026-12-04", 2)];
    expect(ultimoAvance(d)).toBe("2026-12-04");
    expect(diasQuieto(d, HOY)).toBe(12);
  });

  it("subida: el último día en que weight_done creció", () => {
    const d = [dia("2026-11-01", 1), dia("2026-11-10", 3), dia("2026-11-20", 3)];
    expect(ultimoAvance(d)).toBe("2026-11-10");
    // 20 días de noviembre + 16 de diciembre = 36
    expect(diasQuieto(d, HOY)).toBe(36);
  });

  it("5 → 4 → 5: el día del 5 cuenta como avance (se compara con el registro anterior)", () => {
    const d = [dia("2026-12-01", 5), dia("2026-12-05", 4), dia("2026-12-08", 5)];
    expect(ultimoAvance(d)).toBe("2026-12-08");
    expect(diasQuieto(d, HOY)).toBe(8);
  });

  it("solo bajadas → el primer día", () => {
    const d = [dia("2026-12-01", 5), dia("2026-12-05", 4)];
    expect(ultimoAvance(d)).toBe("2026-12-01");
    expect(diasQuieto(d, HOY)).toBe(15);
  });

  it("claveNota = id:fecha", () => {
    expect(claveNota("p_aaaaaaaaaaaaaaaa", "2026-11-30")).toBe("p_aaaaaaaaaaaaaaaa:2026-11-30");
  });

  it("el mínimo es 10 días", () => {
    expect(QUIETUD_MIN).toBe(10);
  });
});

// Cuatro proyectos activos con orden de urgencia fijo (fechas on_time distintas) y uno pausado.
const P1 = proyecto({ id: idDe("uno"), name: "Tienda Ceiba", snapshot: snapshot({ tracks: [pista({ milestones: [hito({ fecha: "2026-12-20" })] })] }) });
const P2 = proyecto({ id: idDe("dos"), name: "Riego Fino", snapshot: snapshot({ tracks: [pista({ milestones: [hito({ fecha: "2026-12-25" })] })] }) });
const P3 = proyecto({ id: idDe("tres"), name: "Tesis Sismo", snapshot: snapshot({ tracks: [pista({ milestones: [hito({ fecha: "2026-12-28" })] })] }) });
const PAUSA = proyecto({ id: idDe("pausa"), name: "Bitácora Local", snapshot: snapshot({ tracks: [pista({ status: "paused" })] }) });
const plan = planificar([P3, PAUSA, P2, P1], HOY);
const activos = plan.activos;

/** Historia «lista» con último avance hace `n` días. */
const quieto = (n: number) => {
  const ultimo = new Date(Date.UTC(2026, 11, 16) - n * 86_400_000).toISOString().slice(0, 10);
  return { estado: "lista" as const, days: [dia("2026-10-01", 1), dia(ultimo, 2)] };
};
const fechaHace = (n: number) => new Date(Date.UTC(2026, 11, 16) - n * 86_400_000).toISOString().slice(0, 10);

describe("L14 candidatoQuietud", () => {
  it("el orden de urgencia de los datos de prueba es P1, P2, P3", () => {
    expect(activos.map((f) => f.proyecto.id)).toEqual([P1.id, P2.id, P3.id]);
  });

  it("quieto 9 días → sin nota", () => {
    const h = { [P2.id]: quieto(9), [P1.id]: quieto(1), [P3.id]: quieto(2) };
    expect(candidatoQuietud(activos, h, HOY, P1.id)).toBeNull();
  });

  it("quieto 10 días → nota con su clave", () => {
    const h = { [P2.id]: quieto(10), [P1.id]: quieto(1), [P3.id]: quieto(2) };
    const c = candidatoQuietud(activos, h, HOY, P1.id);
    expect(c?.fila.proyecto.id).toBe(P2.id);
    expect(c?.dias).toBe(10);
    expect(c?.clave).toBe(`${P2.id}:${fechaHace(10)}`);
  });

  it("el más quieto (20) es el de «Para hoy» y otro tiene 12 → nota del de 12", () => {
    const h = { [P1.id]: quieto(20), [P2.id]: quieto(3), [P3.id]: quieto(12) };
    const c = candidatoQuietud(activos, h, HOY, P1.id);
    expect(c?.fila.proyecto.id).toBe(P3.id);
    expect(c?.dias).toBe(12);
  });

  it("el más quieto es el de «Para hoy» y nadie más llega a 10 → sin nota", () => {
    const h = { [P1.id]: quieto(30), [P2.id]: quieto(9), [P3.id]: quieto(0) };
    expect(candidatoQuietud(activos, h, HOY, P1.id)).toBeNull();
  });

  it("un pausado con 40 días no cuenta", () => {
    const h = { [PAUSA.id]: quieto(40), [P1.id]: quieto(1), [P2.id]: quieto(2), [P3.id]: quieto(3) };
    expect(candidatoQuietud(activos, h, HOY, P1.id)).toBeNull();
  });

  it("historial con un solo día, hace 12 días → quieto 12", () => {
    const h = { [P2.id]: { estado: "lista" as const, days: [dia(fechaHace(12), 3)] }, [P3.id]: quieto(1) };
    const c = candidatoQuietud(activos, h, HOY, P1.id);
    expect(c?.fila.proyecto.id).toBe(P2.id);
    expect(c?.dias).toBe(12);
  });

  it("historial vacío, con error o cargando → ese proyecto no cuenta", () => {
    const h = {
      [P2.id]: { estado: "lista" as const, days: [] },
      [P3.id]: { estado: "error" as const },
    };
    expect(candidatoQuietud(activos, h, HOY, P1.id)).toBeNull();
    expect(candidatoQuietud(activos, { [P2.id]: { estado: "cargando" as const } }, HOY, P1.id)).toBeNull();
    expect(candidatoQuietud(activos, {}, HOY, P1.id)).toBeNull();
  });

  it("empate → el primero en orden de urgencia", () => {
    const h = { [P3.id]: quieto(15), [P2.id]: quieto(15) };
    expect(candidatoQuietud(activos, h, HOY, P1.id)?.fila.proyecto.id).toBe(P2.id);
  });

  it("sin «Para hoy» (null) todos cuentan", () => {
    const h = { [P1.id]: quieto(20), [P2.id]: quieto(12) };
    expect(candidatoQuietud(activos, h, HOY, null)?.fila.proyecto.id).toBe(P1.id);
  });
});

describe("L15 notaVisible", () => {
  const A = P2;
  const B = P3;
  const claveA = `${A.id}:2026-11-30`;

  it("sin candidato → no se ve", () => {
    expect(notaVisible(null, [])).toBe(false);
  });

  it("descartada A y A sigue siendo el más quieto → sin nota (no baja al segundo)", () => {
    // A sin avance desde el 30 nov (16 días); B 12 días
    const h = { [A.id]: { estado: "lista" as const, days: [dia("2026-11-01", 1), dia("2026-11-30", 2)] }, [B.id]: quieto(12) };
    const c = candidatoQuietud(activos, h, HOY, P1.id);
    expect(c?.clave).toBe(claveA);
    expect(notaVisible(c, [claveA])).toBe(false);
  });

  it("descartada A; B pasa a ser el más quieto → nota de B", () => {
    const h = { [A.id]: quieto(2), [B.id]: quieto(18) };
    const c = candidatoQuietud(activos, h, HOY, P1.id);
    expect(c?.fila.proyecto.id).toBe(B.id);
    expect(notaVisible(c, [claveA])).toBe(true);
  });

  it("descartada A; A avanza y vuelve a quedar quieto 10 días → clave nueva → nota", () => {
    const h = { [A.id]: { estado: "lista" as const, days: [dia("2026-11-01", 1), dia("2026-11-30", 2), dia("2026-12-06", 4)] } };
    const c = candidatoQuietud(activos, h, HOY, P1.id);
    expect(c?.dias).toBe(10);
    expect(c?.clave).toBe(`${A.id}:2026-12-06`);
    expect(notaVisible(c, [claveA])).toBe(true);
  });
});

describe("contextoNota (espera a terceros > dato viejo > siguiente tarea)", () => {
  it("si espera a terceros, menciona qué espera", () => {
    const p = proyecto({
      id: idDe("espera"),
      snapshot: snapshot({ tracks: [pista({ task: null, waiting_on: ["Revisión de la asesora"], meanwhile: null })] }),
    });
    const f = planificar([p], HOY).activos[0]!;
    expect(contextoNota(f)).toContain("Revisión de la asesora");
  });

  it("si no espera y el dato es reciente, menciona la siguiente tarea", () => {
    const p = proyecto({ id: idDe("tarea"), snapshot: snapshot({ tracks: [pista({ task: "Calibrar el sensor" })] }) });
    const f = planificar([p], HOY).activos[0]!;
    expect(contextoNota(f)).toContain("Calibrar el sensor");
  });

  it("nunca lleva signos de exclamación", () => {
    const p = proyecto({ id: idDe("tono"), snapshot: snapshot({ tracks: [pista({ task: "Algo" })] }) });
    expect(contextoNota(planificar([p], HOY).activos[0]!) ?? "").not.toMatch(/[!¡]/);
  });
});
