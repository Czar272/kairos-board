// H3 (seguimiento-lector.md): la API nunca recalcula el porcentaje del proyecto a partir de las pistas recibidas.
// El schema (weight) dice que `percent` se calculó con los valores exactos y es el que vale.
import { beforeEach, describe, expect, it } from "vitest";
import { crearProyecto, crearUsuario, cuerpo, diasDe, enviar, limpiar, snapshotS } from "./ayuda.js";

let P: { id: string; token: string };

beforeEach(async () => {
  await limpiar();
  const userId = await crearUsuario(1, "demo");
  P = await crearProyecto(userId, { nombre: "Proyecto de ejemplo" });
});

describe("H3: el porcentaje del proyecto se guarda tal como llega", () => {
  it("un project.percent que no coincide con los pesos se guarda sin recalcular", async () => {
    const s = snapshotS();
    // S trae weight_done 1 y weight_total 6 (17 %). Se envía 50: la API no debe recalcularlo desde pesos ni pistas.
    s.project.percent = 50;
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect(res.status).toBe(201);
    const dias = await diasDe(P.id);
    expect(dias.map((d) => [d.percent, d.weight_done, d.weight_total])).toEqual([[50, 1, 6]]);
  });
});
