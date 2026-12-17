// Prueba que faltó en E1 (h1-web-e1-correcciones.md, punto 10): en `sin_red`, si «Actualizar» falla,
// el aviso se ve (ux-tablero.md §12.7: «No se pudo actualizar.», tira con role="status", no roja), y el
// tablero de la copia sigue a la vista. Más el motivo con dato viejo dentro de «Si te queda tiempo».
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { board, hito, idDe, pista, proyecto, snapshot, vistoHace } from "../datos/fabricas";
import { riego, tableroEjemplo } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { COPIA, instalarEntorno, json, servidorFalso } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();

async function arrancarSinRed(segunda: () => Response) {
  localStorage.setItem(COPIA, JSON.stringify({ v: 1, guardadaEn: "2026-12-16T15:00:00.000Z", board: tableroEjemplo() }));
  let n = 0;
  const s = servidorFalso({
    "GET /api/v1/board": () => {
      n += 1;
      if (n === 1) throw new TypeError("Failed to fetch");
      return segunda();
    },
  });
  instalarEntorno(s.fetch);
  montarApp();
  await screen.findByText(/Sin conexión/);
  await waitFor(() => expect(document.body.textContent).toContain("Riego Fino"));
  return s;
}

function avisoVisible(re: RegExp): Element | undefined {
  return [...screen.queryAllByRole("status"), ...screen.queryAllByRole("alert")].find((e) => re.test(norm(e.textContent)));
}

describe("corrección 10 · «Actualizar» falla estando sin_red", () => {
  it("sigue sin red → aviso visible de que no se pudo actualizar; el tablero de la copia sigue", async () => {
    const s = await arrancarSinRed(() => {
      throw new TypeError("Failed to fetch");
    });
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Actualizar/ }));
    await waitFor(() => expect(s.de("GET", "/api/v1/board")).toHaveLength(2));
    await waitFor(() => expect(avisoVisible(/No se pudo (actualizar|conectar)/)).toBeDefined());
    expect(document.body.textContent).toContain("Riego Fino");
    expect(document.body.textContent).toContain("Calibrar el sensor de humedad");
  });

  it("el servidor responde 500 → aviso visible; el tablero de la copia sigue", async () => {
    const s = await arrancarSinRed(() => json({ error: { code: "internal", message: "x" } }, 500));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Actualizar/ }));
    await waitFor(() => expect(s.de("GET", "/api/v1/board")).toHaveLength(2));
    await waitFor(() => expect(avisoVisible(/No se pudo actualizar|El servidor tuvo un problema|error interno/i)).toBeDefined());
    expect(document.body.textContent).toContain("Riego Fino");
  });

  it("vuelve la red → tablero en vivo y desaparece «Sin conexión»", async () => {
    await arrancarSinRed(() => json(tableroEjemplo()));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /Actualizar/ }));
    await waitFor(() => expect(document.body.textContent).not.toMatch(/Sin conexión/));
    expect(document.body.textContent).toContain("Riego Fino");
  });
});

describe("motivo con dato viejo en «Si te queda tiempo» (decisión del 2026-12-17)", () => {
  it("«H1 vencía el 10 … (datos del 1 …)» y el chip del proyecto sigue «A tiempo»", async () => {
    // Snapshot del 1 dic con H1 el 10 dic on_time. Hoy 16 dic: dleft −6, grupo 2 → detrás de Riego Fino (grupo 0).
    const viejo = proyecto({
      id: idDe("viejo"),
      name: "Proyecto Viejo",
      last_seen_at: vistoHace(15),
      snapshot: snapshot({ today: "2026-12-01", tracks: [pista({ milestones: [hito({ id: "H1", name: "Entrega", fecha: "2026-12-10" })], task: "Algo pendiente" })] }),
    });
    viejo.snapshot!.generated_at = "2026-12-01T10:00:00-06:00";
    const s = servidorFalso({ "GET /api/v1/board": () => json(board([viejo, riego])) });
    instalarEntorno(s.fetch);
    montarApp();
    await waitFor(() => expect(norm(document.body.textContent)).toMatch(/H1 vencía el 10 (dic|de diciembre) \(datos del 1 (dic|de diciembre)\)/));
    const tarjeta = document.getElementById(`tarjeta-${viejo.id}`)!;
    expect(norm(tarjeta.textContent)).toContain("A tiempo");
    expect(norm(tarjeta.textContent)).not.toContain("Vencido");
  });
});
