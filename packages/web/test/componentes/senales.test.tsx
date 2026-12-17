// E2 · Señales del tablero: nota de quietud (W15, C30, C31) y «en riesgo» anticipado en la tarjeta (W18, C36).
// Reglas: h1-web.md §5.6 y §5.7, ux-tablero.md §11.4 y §11.5. Hoy = 2026-12-16, 15:00 local.
// Tablero de ejemplo (test/datos/tablero-ejemplo.ts): «Para hoy» = Riego Fino; luego Tienda Ceiba, Tesis Sismo y
// Huerto Urbano; Bitácora Local en pausa.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { HistoryDay } from "@kairos-board/api/contract";
import { board, dia, hito, idDe, pista, proyecto, snapshot, vistoHace } from "../datos/fabricas";
import { ID, tableroEjemplo } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { instalarEntorno, json, PREFS, servidorFalso, type Llamada } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();
const cuerpo = () => norm(document.body.textContent);

function historiaPor(dias: Record<string, HistoryDay[]>) {
  return (l: Llamada) => {
    const id = l.path.split("/")[4]!;
    return json({ project_id: id, days: dias[id] ?? [] });
  };
}

/** Historias base: todos avanzaron hace poco salvo lo que cada caso cambie. */
const RECIENTES: Record<string, HistoryDay[]> = {
  [ID.riego]: [dia("2026-11-01", 1), dia("2026-12-14", 2)], // 2 días
  [ID.tienda]: [dia("2026-11-01", 1), dia("2026-12-12", 2)], // 4 días
  [ID.tesis]: [dia("2026-11-01", 1), dia("2026-12-13", 2)], // 3 días
  [ID.huerto]: [dia("2026-12-10", 1), dia("2026-12-15", 2)], // 1 día
  [ID.bitacora]: [dia("2026-10-01", 1)], // en pausa: no cuenta
};

async function montarTablero(historias: Record<string, HistoryDay[]>, b = tableroEjemplo()) {
  const s = servidorFalso({ "GET /api/v1/board": () => json(b), "GET /api/v1/projects/:id/history": historiaPor(historias) });
  instalarEntorno(s.fetch);
  const r = montarApp();
  await screen.findByRole("heading", { level: 1 });
  // espera a que lleguen todas las historias pedidas
  const conSnapshot = b.projects.filter((p) => p.snapshot !== null).length;
  await waitFor(() => expect(s.llamadas.filter((l) => l.path.endsWith("/history")).length).toBe(conSnapshot));
  return { s, r };
}

function notas(): Element[] {
  return [...document.querySelectorAll("body *")].filter((el) => /lleva \d+ días? sin moverse/.test(el.textContent ?? "") && ![...el.children].some((c) => /lleva \d+ días? sin moverse/.test(c.textContent ?? "")));
}

async function sinNota() {
  await new Promise((r) => setTimeout(r, 20));
  expect(cuerpo()).not.toMatch(/sin moverse/);
}

describe("C30 nota de quietud (W15)", () => {
  // Tesis Sismo: último aumento de weight_done el 30 nov → 16 días (30 nov → 16 dic). No es el de «Para hoy».
  const H = { ...RECIENTES, [ID.tesis]: [dia("2026-11-15", 1), dia("2026-11-30", 2)] };

  it("una sola nota, junto al h1: «Tesis Sismo lleva 16 días sin moverse.» con su contexto (espera a terceros)", async () => {
    await montarTablero(H);
    await waitFor(() => expect(cuerpo()).toContain("Tesis Sismo lleva 16 días sin moverse."));
    expect(notas()).toHaveLength(1);
    const h1 = screen.getByRole("heading", { level: 1 });
    const encabezado = h1.closest("section, header")!;
    expect(norm(encabezado.textContent)).toContain("Tesis Sismo lleva 16 días sin moverse.");
    // contexto (ux §11.5): si espera a terceros, qué espera
    expect(norm(encabezado.textContent)).toContain("Revisión de la asesora");
  });

  it("sin rojo, sin banner y sin «!»: no es role=alert ni usa clases de error", async () => {
    await montarTablero(H);
    await waitFor(() => expect(notas()).toHaveLength(1));
    let el: Element | null = notas()[0]!;
    while (el && el !== document.body) {
      expect(el.getAttribute("role")).not.toBe("alert");
      expect(el.getAttribute("class") ?? "").not.toMatch(/\b(err|error|late|alert|banner)\b/);
      el = el.parentElement;
    }
    expect(norm(notas()[0]!.closest("section, aside, div")?.textContent)).not.toMatch(/[!¡]/);
  });

  it("el mini resumen no menciona la quietud", async () => {
    await montarTablero(H);
    await waitFor(() => expect(notas()).toHaveLength(1));
    const resumen = [...document.querySelectorAll(".lede")].map((e) => e.textContent ?? "").join(" ");
    expect(resumen).not.toMatch(/sin moverse|quiet/i);
  });

  it("«Entendido» la quita y guarda la clave id:fecha del último avance en notasVistas", async () => {
    await montarTablero(H);
    await waitFor(() => expect(notas()).toHaveLength(1));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Entendido$/ }));
    await waitFor(() => expect(cuerpo()).not.toMatch(/sin moverse/));
    const prefs = JSON.parse(localStorage.getItem(PREFS) ?? "{}");
    expect(prefs.login).toBe("ana-dev");
    expect(prefs.notasVistas).toContain(`${ID.tesis}:2026-11-30`);
  });
});

describe("C31 tras «Entendido» (W15)", () => {
  const H = { ...RECIENTES, [ID.tesis]: [dia("2026-11-15", 1), dia("2026-11-30", 2)] };

  it("al volver a montar, sin nota", async () => {
    const { r } = await montarTablero(H);
    await waitFor(() => expect(notas()).toHaveLength(1));
    const user = userEvent.setup();
    await user.click(screen.getByRole("button", { name: /^Entendido$/ }));
    r.unmount();
    await montarTablero(H);
    await sinNota();
  });

  it("descartada A y A sigue siendo el más quieto → sin nota (no baja al segundo)", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", notasVistas: [`${ID.tesis}:2026-11-30`] }));
    // Huerto también quieto (11 días), pero no se baja al segundo
    await montarTablero({ ...H, [ID.huerto]: [dia("2026-11-01", 1), dia("2026-12-05", 2)] });
    await sinNota();
  });

  it("descartada A; A avanzó después (clave nueva) y volvió a quedar quieto 10 días → nota otra vez", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", notasVistas: [`${ID.tesis}:2026-11-20`] }));
    // último avance el 6 dic → 10 días; la clave vista era del 20 nov
    await montarTablero({ ...RECIENTES, [ID.tesis]: [dia("2026-11-10", 1), dia("2026-11-20", 2), dia("2026-12-06", 3)] });
    await waitFor(() => expect(cuerpo()).toContain("Tesis Sismo lleva 10 días sin moverse."));
  });

  it("descartada A; B pasa a ser el más quieto → nota de B", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", notasVistas: [`${ID.tesis}:2026-11-30`] }));
    // Tesis ya avanzó (3 días); Huerto lleva 11 días (5 dic → 16 dic)
    await montarTablero({ ...RECIENTES, [ID.huerto]: [dia("2026-11-01", 1), dia("2026-12-05", 2)] });
    await waitFor(() => expect(cuerpo()).toContain("Huerto Urbano lleva 11 días sin moverse."));
  });
});

describe("W15 bordes de la regla", () => {
  it("9 días → sin nota", async () => {
    await montarTablero({ ...RECIENTES, [ID.tesis]: [dia("2026-11-01", 1), dia("2026-12-07", 2)] });
    await sinNota();
  });

  it("10 días → nota", async () => {
    await montarTablero({ ...RECIENTES, [ID.tesis]: [dia("2026-11-01", 1), dia("2026-12-06", 2)] });
    await waitFor(() => expect(cuerpo()).toContain("Tesis Sismo lleva 10 días sin moverse."));
  });

  it("el más quieto (20) es el de «Para hoy» y otro tiene 12 → nota del de 12", async () => {
    await montarTablero({
      ...RECIENTES,
      [ID.riego]: [dia("2026-11-26", 1)], // un solo día: quieto desde el primer push, 20 días
      [ID.tesis]: [dia("2026-11-20", 1), dia("2026-12-04", 2)], // 12 días
    });
    await waitFor(() => expect(cuerpo()).toContain("Tesis Sismo lleva 12 días sin moverse."));
    expect(cuerpo()).not.toContain("Riego Fino lleva");
    expect(notas()).toHaveLength(1);
  });

  it("el más quieto es el de «Para hoy» y nadie más llega a 10 → sin nota", async () => {
    await montarTablero({ ...RECIENTES, [ID.riego]: [dia("2026-11-26", 1)] });
    await sinNota();
  });

  it("un proyecto en pausa con 40 días no cuenta", async () => {
    await montarTablero({ ...RECIENTES, [ID.bitacora]: [dia("2026-11-06", 1)] });
    await sinNota();
  });

  it("weight_done 5 → 4 → 5: el día del 5 cuenta como avance (se compara con el registro anterior)", async () => {
    // 5 (20 nov) → 4 (25 nov) → 5 (6 dic): último avance el 6 dic → 10 días
    await montarTablero({ ...RECIENTES, [ID.tesis]: [dia("2026-11-20", 5), dia("2026-11-25", 4), dia("2026-12-06", 5)] });
    await waitFor(() => expect(cuerpo()).toContain("Tesis Sismo lleva 10 días sin moverse."));
  });

  it("una historia que falla no cuenta y no deja aviso", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroEjemplo()),
      "GET /api/v1/projects/:id/history": (l) => (l.path.includes(ID.tesis) ? json({ error: { code: "internal", message: "x" } }, 500) : historiaPor(RECIENTES)(l)),
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("heading", { level: 1 });
    await sinNota();
    expect(screen.queryAllByRole("alert")).toHaveLength(0);
  });
});

describe("C36 «en riesgo» anticipado en la tarjeta (W18)", () => {
  function tarjeta(id: string) {
    const el = document.getElementById(`tarjeta-${id}`);
    if (!el) throw new Error(`no hay tarjeta-${id}`);
    return el;
  }

  it("Tienda Ceiba (Pagos H0 firme el 30 dic, 33 %) → la línea exacta + «estimación»; el chip sigue «A tiempo»", async () => {
    await montarTablero(RECIENTES);
    const t = norm(tarjeta(ID.tienda).textContent);
    // 16 dic → 30 dic = 14 días; dos pistas con nombre → «de Pagos»
    expect(t).toContain("Faltan 14 días para H0 de Pagos (firme) y lleva 33 %.");
    expect(t).toMatch(/estimación/i);
    expect(t).toContain("A tiempo");
    expect(t).not.toContain("En riesgo");
  });

  it("no cambia el orden C13 ni el %", async () => {
    await montarTablero(RECIENTES);
    const orden = [...document.querySelectorAll('[id^="tarjeta-"]')].map((e) => e.id.replace("tarjeta-", ""));
    expect(orden.slice(0, 4)).toEqual([ID.riego, ID.tienda, ID.tesis, ID.huerto]);
    expect(norm(tarjeta(ID.tienda).textContent)).toMatch(/(^|[^0-9])55 ?%/);
  });

  it("los demás proyectos del ejemplo no lo muestran", async () => {
    await montarTablero(RECIENTES);
    for (const id of [ID.riego, ID.tesis, ID.huerto, ID.bitacora]) expect(norm(tarjeta(id).textContent)).not.toMatch(/estimación/i);
  });

  const uno = (h: ReturnType<typeof hito>, nombrePista: string | null = null) =>
    board([
      proyecto({
        id: idDe("solo"),
        name: "Proyecto Solo",
        last_seen_at: vistoHace(1),
        snapshot: snapshot({ name: "Proyecto Solo", tracks: [pista({ name: nombrePista, milestones: [h], task: "Siguiente paso" })] }),
      }),
    ]);

  it("una sola pista, 1 día, 10 % → «Falta 1 día para H0 (firme) y lleva 10 %.»", async () => {
    await montarTablero({}, uno(hito({ id: "H0", name: "Base", fecha: "2026-12-17", firm: true, percent: 10 })));
    expect(norm(tarjeta(idDe("solo")).textContent)).toContain("Falta 1 día para H0 (firme) y lleva 10 %.");
  });

  it("vence hoy, at_risk, 0 % → «H0 (firme) vence hoy y lleva 0 %.» y el chip sigue «En riesgo»", async () => {
    await montarTablero({}, uno(hito({ id: "H0", name: "Base", fecha: "2026-12-16", firm: true, percent: 0, status: "at_risk" })));
    const t = norm(tarjeta(idDe("solo")).textContent);
    expect(t).toContain("H0 (firme) vence hoy y lleva 0 %.");
    expect(t).toContain("En riesgo");
  });

  it.each([
    ["15 días", hito({ id: "H0", fecha: "2026-12-31", firm: true, percent: 33 })],
    ["50 %", hito({ id: "H0", fecha: "2026-12-30", firm: true, percent: 50 })],
    ["no firme", hito({ id: "H0", fecha: "2026-12-30", firm: false, percent: 33 })],
    ["vencido (overdue)", hito({ id: "H0", fecha: "2026-12-10", firm: true, percent: 33, status: "overdue" })],
    ["completo (met)", hito({ id: "H0", fecha: "2026-12-30", firm: true, complete: true, status: "met" })],
    ["percent null", hito({ id: "H0", fecha: "2026-12-30", firm: true, percent: null })],
    ["−1 día con dato viejo (sigue on_time)", hito({ id: "H0", fecha: "2026-12-15", firm: true, percent: 33 })],
  ])("%s → no lo muestra", async (_n, h) => {
    await montarTablero({}, uno(h));
    expect(norm(tarjeta(idDe("solo")).textContent)).not.toMatch(/estimación|Faltan? \d+ días? para|vence hoy y lleva/i);
  });

  it("49 % sí lo muestra", async () => {
    await montarTablero({}, uno(hito({ id: "H0", fecha: "2026-12-30", firm: true, percent: 49 })));
    expect(norm(tarjeta(idDe("solo")).textContent)).toContain("Faltan 14 días para H0 (firme) y lleva 49 %.");
  });

  it("el reloj no es rojo: la línea no usa clases de error", async () => {
    await montarTablero(RECIENTES);
    const linea = [...tarjeta(ID.tienda).querySelectorAll("*")].find(
      (e) => /Faltan 14 días/.test(e.textContent ?? "") && ![...e.children].some((c) => /Faltan 14 días/.test(c.textContent ?? "")),
    )!;
    expect(linea).toBeDefined();
    let el: Element | null = linea;
    while (el && el.id !== `tarjeta-${ID.tienda}`) {
      expect(el.getAttribute("class") ?? "").not.toMatch(/\b(err|error|late|alert)\b/);
      el = el.parentElement;
    }
  });
});

describe("W18 + W10: la línea de riesgo en una tarjeta en pausa no aparece", () => {
  it("proyecto con todas las pistas en pausa y un hito firme a 5 días con 10 % → sin línea", async () => {
    const pausado = proyecto({
      id: idDe("pausa"),
      name: "Proyecto Pausado",
      last_seen_at: vistoHace(1),
      snapshot: snapshot({ name: "Proyecto Pausado", tracks: [pista({ status: "paused", milestones: [hito({ id: "H0", fecha: "2026-12-21", firm: true, percent: 10 })] })] }),
    });
    await montarTablero({}, board([pausado]));
    const el = document.getElementById(`tarjeta-${idDe("pausa")}`);
    expect(el).not.toBeNull();
    expect(within(el!).queryByText(/estimación/i)).toBeNull();
  });
});
