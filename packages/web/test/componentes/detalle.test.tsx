// E2 · Detalle `/proyecto/<id>` (W13) e historial (W14), con el ajuste de W22 del orquestador:
// en el detalle, si el historial falla, una línea gris «El historial no cargó. Reintentar».
// Casos C22–C29 de h1-web.md §11.2 y textos de ux-tablero.md §12.5. Datos generados con el lector real
// (test/datos/lector.ts, con los cálculos a mano en su cabecera). Hoy = 2026-12-16, 15:00 local.
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { HistoryDay } from "@kairos-board/api/contract";
import { board, proyecto, vistoHace } from "../datos/fabricas";
import { IDL, snapshotDeRoadmaps, ROADMAP_WEB, snapTesis, tableroLector, tesisLector, tiendaLector } from "../datos/lector";
import { montarApp } from "./app";
import { instalarEntorno, json, servidorFalso, type Llamada } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();
const textoDe = (el: Element | null | undefined = document.body) => norm(el?.textContent);

/** Historial de Tienda Ceiba: 1 nov 10 %, 20 nov sin casillas (hueco), 1 dic 30 %, 16 dic 40 %. */
const DIAS_TIENDA: HistoryDay[] = [
  { day: "2026-11-01", percent: 10, weight_done: 1, weight_total: 10 },
  { day: "2026-11-20", percent: null, weight_done: 0, weight_total: 0 },
  { day: "2026-12-01", percent: 30, weight_done: 3, weight_total: 10 },
  { day: "2026-12-16", percent: 40, weight_done: 4, weight_total: 10 },
];

type Responder = (l: Llamada) => Response | Promise<Response>;

function historiaPor(dias: Record<string, HistoryDay[]>): Responder {
  return (l) => {
    const id = l.path.split("/")[4]!;
    return json({ project_id: id, days: dias[id] ?? [] });
  };
}

async function abrirDetalle(id: string, b = tableroLector(), historia: Responder | Responder[] = historiaPor({ [IDL.tienda]: DIAS_TIENDA })) {
  window.history.replaceState(null, "", `/proyecto/${id}`);
  const s = servidorFalso({ "GET /api/v1/board": () => json(b), "GET /api/v1/projects/:id/history": historia });
  instalarEntorno(s.fetch);
  montarApp();
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(b.projects.find((p) => p.id === id)!.name));
  return s;
}

function seccionPorTitulo(t: RegExp): HTMLElement {
  const h = screen.getAllByRole("heading").find((x) => t.test(norm(x.textContent)));
  if (!h) throw new Error(`no hay encabezado ${t}`);
  return (h.closest("section, article") ?? h.parentElement) as HTMLElement;
}

function nombreAccesible(el: Element): string {
  const etiqueta = el.getAttribute("aria-label");
  if (etiqueta) return norm(etiqueta);
  const ids = (el.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean);
  return norm(ids.map((i) => document.getElementById(i)?.textContent ?? "").join(" "));
}

describe("C22 abrir el detalle desde la tarjeta (W13)", () => {
  it("clic en la tarjeta → /proyecto/<id> con nombre, %, «4 de 10 de peso hecho · 2 pistas» y procedencia con commit", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroLector()), "GET /api/v1/projects/:id/history": historiaPor({}) });
    instalarEntorno(s.fetch);
    montarApp();
    await waitFor(() => expect(document.getElementById(`tarjeta-${IDL.tienda}`)).not.toBeNull());
    const user = userEvent.setup();
    await user.click(within(document.getElementById(`tarjeta-${IDL.tienda}`)!).getAllByRole("link")[0]!);
    await waitFor(() => expect(window.location.pathname).toBe(`/proyecto/${IDL.tienda}`));
    const h1 = await screen.findByRole("heading", { level: 1 });
    expect(norm(h1.textContent)).toContain("Tienda Ceiba");
    const t = textoDe();
    expect(t).toMatch(/(^|[^0-9])40 ?%/);
    expect(t).toContain("4 de 10 de peso hecho · 2 pistas");
    // generated_at 2026-12-15T10:00-06:00 → «15 dic»; con tareas porque detail = full (ux §12.5)
    expect(t).toContain("Datos del 15 dic · commit b77c2d0 · con tareas");
  });

  it("document.title = «Tienda Ceiba · Kairos» en el detalle y «Kairos» al volver al tablero (ux §12.5)", async () => {
    await abrirDetalle(IDL.tienda);
    await waitFor(() => expect(document.title).toBe("Tienda Ceiba · Kairos"));
    const user = userEvent.setup();
    await user.click(screen.getByRole("link", { name: /Tablero/ }));
    await waitFor(() => expect(window.location.pathname).toBe("/"));
    await waitFor(() => expect(document.title).toBe("Kairos"));
  });

  it("peso con decimales en formato es: «1 de 3,5 de peso hecho» (Tesis Sismo, 29 %)", async () => {
    await abrirDetalle(IDL.tesis);
    const t = textoDe();
    expect(t).toMatch(/(^|[^0-9])29 ?%/);
    expect(t).toContain("1 de 3,5 de peso hecho");
    expect(t).not.toContain("3.5");
  });
});

describe("C23 procedencia sin commit (W13)", () => {
  it("summary sin commit → «Datos del 15 dic · solo resumen» y ninguna mención a commit", async () => {
    await abrirDetalle(IDL.tesis);
    const t = textoDe();
    expect(t).toContain("Datos del 15 dic · solo resumen");
    expect(t).not.toMatch(/commit/i);
  });
});

describe("C24 pistas, hitos y tareas (W13)", () => {
  it("por pista: «Pista Web», «Meta: …», estado «Activa», % y «3 de 7 de peso»", async () => {
    await abrirDetalle(IDL.tienda);
    const web = seccionPorTitulo(/^Pista Web$/);
    const t = textoDe(web);
    expect(t).toContain("web/ROADMAP.md");
    expect(t).toContain("Meta: Tienda en línea con catálogo y carrito.");
    expect(t).toContain("Activa");
    expect(t).toMatch(/(^|[^0-9])43 ?%/);
    expect(t).toContain("3 de 7 de peso");
    expect(t).toContain("De terceros, pendiente: Revisión legal de términos");
    expect(textoDe(seccionPorTitulo(/^Pista Pagos$/))).toContain("Meta: Cobrar con tarjeta.");
  });

  it("cada hito con su nombre del lector, «hechas de total», chip de estado y «firme»", async () => {
    await abrirDetalle(IDL.tienda);
    const web = textoDe(seccionPorTitulo(/^Pista Web$/));
    expect(web).toContain("H0 — Catálogo");
    expect(web).toContain("H1 — Carrito");
    expect(web).toContain("2 de 2 tareas");
    expect(web).toContain("1 de 4 tareas");
    expect(web).toContain("Cumplido");
    expect(web).toContain("A tiempo");
    const pagos = textoDe(seccionPorTitulo(/^Pista Pagos$/));
    expect(pagos).toContain("H0 — Pasarela");
    expect(pagos).toContain("1 de 3 tareas");
    expect(pagos).toMatch(/firme/);
  });

  it("full: tareas como texto (nunca casillas marcables), hechas tachadas con «Hecha:», «peso 2» y «de terceros»", async () => {
    await abrirDetalle(IDL.tienda);
    const web = seccionPorTitulo(/^Pista Web$/);
    expect(web.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(document.querySelectorAll('input[type="checkbox"], [role="checkbox"]')).toHaveLength(0);
    const hecha = within(web).getByText((_c, el) => el?.children.length === 0 && norm(el.textContent) === "Agregar al carrito");
    // decisión tomada: «tachada» = texto dentro de <s> o <del> (semántico; happy-dom no aplica CSS)
    expect(hecha.closest("s, del")).not.toBeNull();
    const fila = hecha.closest("li")!;
    expect(norm(fila.textContent)).toMatch(/Hecha:?\s*Agregar al carrito/);
    const cupones = within(web).getByText(/Cupones de descuento/).closest("li")!;
    expect(norm(cupones.textContent)).toMatch(/Pendiente/);
    expect(norm(cupones.textContent)).toContain("peso 2");
    expect(cupones.closest("s, del")).toBeNull();
    const legal = within(web).getByText(/Revisión legal de términos/, { selector: "li *, li" });
    expect(norm(legal.closest("li")!.textContent)).toContain("de terceros");
    // las tareas de peso 1 no dicen «peso 1»
    expect(textoDe(web)).not.toMatch(/peso 1\b/);
  });

  it("summary: el aviso de solo resumen, cómo pedir \"detail\": \"full\" y «N de M tareas» sin lista de tareas", async () => {
    await abrirDetalle(IDL.tesis);
    const t = textoDe();
    expect(t).toContain("Tesis Sismo manda solo el resumen");
    expect(t).toContain('"detail": "full"');
    expect(t).toContain("kairos.json");
    expect(t).toContain("kairos push");
    expect(t).toContain("1 de 2 tareas");
    expect(t).toContain("0 de 2 tareas");
    expect(t).not.toContain("Revisión bibliográfica");
  });

  it("una sola pista sin nombre → caja «Hitos»; hito sin fecha → «Sin fecha»; espera a terceros con «mientras tanto»", async () => {
    await abrirDetalle(IDL.tesis);
    const hitos = seccionPorTitulo(/^Hitos$/);
    const t = textoDe(hitos);
    expect(t).toContain("H3 — Capítulo 4");
    expect(t).toContain("Sin fecha");
    expect(t).toMatch(/Esperando:?\s*Visto bueno de la asesora/);
    expect(t).toMatch(/mientras tanto.*Redactar la metodología/);
  });

  it("si el nombre del ROADMAP difiere: «En el ROADMAP se llama «Tienda Ceiba».»", async () => {
    const renombrado = { ...tiendaLector, name: "Mi tienda" };
    await abrirDetalle(IDL.tienda, board([renombrado, tesisLector]));
    expect(textoDe()).toContain("En el ROADMAP se llama «Tienda Ceiba».");
  });

  it("«en riesgo» anticipado en la cabecera: la línea de §5.6 con «estimación» (W18)", async () => {
    await abrirDetalle(IDL.tienda);
    const t = textoDe();
    // Pagos H0 firme el 30 dic, 33 %: de 16 dic a 30 dic = 14 días; 2 pistas con nombre → «de Pagos»
    expect(t).toContain("Faltan 14 días para H0 de Pagos (firme) y lleva 33 %.");
    expect(t).toMatch(/estimación/i);
  });
});

describe("C25 avisos del lector (W13)", () => {
  it("sin avisos → «Sin avisos al leer el ROADMAP.»", async () => {
    await abrirDetalle(IDL.tienda);
    expect(textoDe()).toContain("Sin avisos al leer el ROADMAP.");
  });

  it("con avisos → «archivo:línea» y el mensaje del lector", async () => {
    await abrirDetalle(IDL.tesis);
    const aviso = snapTesis.warnings[0]!;
    const t = textoDe();
    expect(t).toContain("ROADMAP.md:3");
    expect(t).toContain(norm(aviso.message));
    expect(t).not.toContain("Sin avisos al leer el ROADMAP.");
  });
});

describe("C26 Esc vuelve al tablero con el foco en la tarjeta (W13)", () => {
  it("desde la tarjeta → detalle → Esc → «/» y el foco en tarjeta-<id> (o dentro de ella)", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroLector()), "GET /api/v1/projects/:id/history": historiaPor({}) });
    instalarEntorno(s.fetch);
    montarApp();
    await waitFor(() => expect(document.getElementById(`tarjeta-${IDL.tesis}`)).not.toBeNull());
    const user = userEvent.setup();
    await user.click(within(document.getElementById(`tarjeta-${IDL.tesis}`)!).getAllByRole("link")[0]!);
    await waitFor(() => expect(window.location.pathname).toBe(`/proyecto/${IDL.tesis}`));
    await user.keyboard("{Escape}");
    await waitFor(() => expect(window.location.pathname).toBe("/"));
    await waitFor(() => {
      const t = document.getElementById(`tarjeta-${IDL.tesis}`);
      expect(t).not.toBeNull();
      expect(t === document.activeElement || t!.contains(document.activeElement)).toBe(true);
    });
  });
});

describe("C28 historial en escalones con texto alternativo y tabla (W14)", () => {
  it("un <svg role=\"img\"> cuyo nombre accesible es el texto de L28", async () => {
    await abrirDetalle(IDL.tienda);
    const h = await waitFor(() => {
      const svg = seccionPorTitulo(/^Historial$/).querySelector('svg[role="img"]');
      expect(svg).not.toBeNull();
      return svg!;
    });
    // primer y último percent no nulos: 10 (1 nov) y 40 (16 dic)
    expect(nombreAccesible(h)).toBe("Del 1 nov al 16 dic: de 10 % a 40 %.");
  });

  it("subtítulo «Avance por día, según tus envíos» y los tramos son <path> con d solo numérico", async () => {
    await abrirDetalle(IDL.tienda);
    const caja = seccionPorTitulo(/^Historial$/);
    await waitFor(() => expect(caja.querySelector('svg[role="img"]')).not.toBeNull());
    expect(textoDe(caja)).toContain("Avance por día, según tus envíos");
    const ds = [...caja.querySelectorAll("svg path")].map((p) => p.getAttribute("d") ?? "").filter(Boolean);
    expect(ds.length).toBeGreaterThan(0);
    for (const d of ds) expect(d).toMatch(/^[MLHVZmlhvz0-9.,\s-]+$/);
  });

  it("tabla en <details> «Ver los datos por día»: Día / Avance / Peso hecho, una fila por día y «sin casillas» en el hueco", async () => {
    await abrirDetalle(IDL.tienda);
    const caja = seccionPorTitulo(/^Historial$/);
    const details = await waitFor(() => {
      const d = [...caja.querySelectorAll("details")].find((x) => norm(x.querySelector("summary")?.textContent) === "Ver los datos por día");
      expect(d).toBeDefined();
      return d!;
    });
    const tabla = details.querySelector("table")!;
    expect(tabla).not.toBeNull();
    const cabeceras = [...tabla.querySelectorAll("th")].map((th) => norm(th.textContent));
    expect(cabeceras.slice(0, 3)).toEqual(["Día", "Avance", "Peso hecho"]);
    const filas = [...tabla.querySelectorAll("tbody tr")];
    expect(filas).toHaveLength(DIAS_TIENDA.length);
    const hueco = filas.find((f) => norm(f.textContent).includes("sin casillas"));
    expect(hueco).toBeDefined();
    // W14: el hueco nunca se muestra como 0 %
    expect(norm(hueco!.textContent)).not.toMatch(/(^|[^0-9])0 ?%/);
    expect(norm(filas[filas.length - 1]!.textContent)).toMatch(/40 ?%/);
  });

  it("todos los días sin casillas → «El historial no tiene porcentajes todavía.»", async () => {
    const nulos: HistoryDay[] = [
      { day: "2026-12-01", percent: null, weight_done: 0, weight_total: 0 },
      { day: "2026-12-10", percent: null, weight_done: 0, weight_total: 0 },
    ];
    await abrirDetalle(IDL.tienda, tableroLector(), historiaPor({ [IDL.tienda]: nulos }));
    await waitFor(() => expect(textoDe(seccionPorTitulo(/^Historial$/))).toContain("El historial no tiene porcentajes todavía."));
  });
});

describe("C29 historial con 0 o 1 día (W14)", () => {
  it.each([
    ["0 días", [] as HistoryDay[]],
    ["1 día", [{ day: "2026-12-15", percent: 40, weight_done: 4, weight_total: 10 }]],
  ])("%s → «Todavía no hay historial: se arma con un envío por día.» y sin gráfico", async (_n, dias) => {
    await abrirDetalle(IDL.tienda, tableroLector(), historiaPor({ [IDL.tienda]: dias }));
    const caja = seccionPorTitulo(/^Historial$/);
    await waitFor(() => expect(textoDe(caja)).toContain("Todavía no hay historial: se arma con un envío por día."));
    expect(caja.querySelector('svg[role="img"]')).toBeNull();
  });
});

describe("W22 (ajuste del orquestador) historial cargando o fallido en el detalle", () => {
  it("mientras llega → «Cargando el historial…»; el resto del detalle ya se ve", async () => {
    await abrirDetalle(IDL.tienda, tableroLector(), () => new Promise<Response>(() => {}));
    expect(textoDe(seccionPorTitulo(/^Historial$/))).toContain("Cargando el historial…");
    expect(textoDe()).toContain("H1 — Carrito");
  });

  it("falla (500) → línea gris «El historial no cargó.» + «Reintentar», sin role=alert; Reintentar pide solo ese historial", async () => {
    const s = await abrirDetalle(IDL.tienda, tableroLector(), [
      () => json({ error: { code: "internal", message: "x" } }, 500),
      historiaPor({ [IDL.tienda]: DIAS_TIENDA }),
    ]);
    const caja = seccionPorTitulo(/^Historial$/);
    await waitFor(() => expect(textoDe(caja)).toContain("El historial no cargó."));
    expect(caja.querySelector('[role="alert"]')).toBeNull();
    expect(caja.closest('[role="alert"]')).toBeNull();
    const antes = s.de("GET", `/api/v1/projects/${IDL.tienda}/history`).length;
    const user = userEvent.setup();
    await user.click(within(caja).getByRole("button", { name: /Reintentar/ }));
    await waitFor(() => expect(s.de("GET", `/api/v1/projects/${IDL.tienda}/history`).length).toBe(antes + 1));
    await waitFor(() => expect(caja.querySelector('svg[role="img"]')).not.toBeNull());
    expect(textoDe(caja)).not.toContain("El historial no cargó.");
    // decisión tomada: reintentar el historial no vuelve a pedir el board (W22, costo)
    expect(s.de("GET", "/api/v1/board")).toHaveLength(1);
  });

  it("falla por red → la misma línea gris", async () => {
    await abrirDetalle(IDL.tienda, tableroLector(), () => {
      throw new TypeError("Failed to fetch");
    });
    await waitFor(() => expect(textoDe(seccionPorTitulo(/^Historial$/))).toContain("El historial no cargó."));
  });

  it("en el tablero el mismo fallo no deja ningún aviso del historial (W22)", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroLector()),
      "GET /api/v1/projects/:id/history": () => json({ error: { code: "internal", message: "x" } }, 500),
    });
    instalarEntorno(s.fetch);
    montarApp();
    await waitFor(() => expect(document.getElementById(`tarjeta-${IDL.tienda}`)).not.toBeNull());
    await waitFor(() => expect(s.de("GET", `/api/v1/projects/${IDL.tienda}/history`)).toHaveLength(1));
    await new Promise((r) => setTimeout(r, 20));
    expect(textoDe()).not.toContain("El historial no cargó");
  });
});

describe("detalle: pie y proyecto sin envío (ux §12.5)", () => {
  it("«Renombrar, rotar el token o borrar este proyecto» abre la configuración con la gestión", async () => {
    await abrirDetalle(IDL.tienda);
    const user = userEvent.setup();
    const control = screen.getByText(/Renombrar, rotar el token o borrar este proyecto/);
    await user.click((control.closest("a, button") ?? control) as HTMLElement);
    await waitFor(() => {
      const abiertos = [...document.querySelectorAll("dialog")].filter((d) => d.open || d.hasAttribute("open"));
      expect(abiertos.length).toBeGreaterThan(0);
      expect(within(abiertos[0]!).getByRole("button", { name: /Crear proyecto/ })).toBeTruthy();
    });
  });

  it("sin envío → h1 con el nombre, «Esperando el primer envío» y kairos push; no pide historial", async () => {
    const nuevo = proyecto({ id: "p_nuevoaaaaaaaaaaa", name: "Proyecto Nuevo", snapshot: null });
    const s = await abrirDetalle(nuevo.id, board([tiendaLector, nuevo]));
    const t = textoDe();
    expect(t).toContain("Esperando el primer envío");
    expect(t).toContain("kairos push");
    expect(s.de("GET", `/api/v1/projects/${nuevo.id}/history`)).toHaveLength(0);
  });

  it("dato viejo: hito on_time cuya fecha ya pasó → el chip sigue «A tiempo» (estado del snapshot) y la procedencia dice «Datos del 1 dic»", async () => {
    // Snapshot del 1 dic: H1 vence el 10 dic y el lector lo marcó on_time ese día. Hoy (16 dic) la web no lo cambia.
    const viejo = snapshotDeRoadmaps("Tienda Ceiba", [{ file: "ROADMAP.md", texto: ROADMAP_WEB.replace("2027-01-20", "2026-12-10") }], {
      today: "2026-12-01",
      detail: "full",
    });
    const p = proyecto({ id: IDL.tienda, name: "Tienda Ceiba", snapshot: viejo, last_seen_at: vistoHace(15) });
    await abrirDetalle(IDL.tienda, board([p]));
    const t = textoDe();
    expect(t).toContain("Datos del 1 dic");
    expect(t).toContain("A tiempo");
    expect(t).not.toContain("Vencido");
  });
});
