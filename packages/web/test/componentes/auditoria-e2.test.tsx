// Auditoría de E2: correcciones 1, 2, 4, 5, 6 y 7 de «Correcciones de la revisión de E2»
// (.claude/disenos/h1-web-e2-decisiones.md), con los textos de ux-tablero.md §12.5.
// Hoy = 2026-12-16, 15:00 local. Datos de ejemplo generados con el lector real (test/datos/lector.ts).
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { HistoryDay } from "@kairos-board/api/contract";
import { board, idDe, proyecto, vistoHace } from "../datos/fabricas";
import { IDL, snapshotDeRoadmaps, tableroLector, tesisLector } from "../datos/lector";
import { hojasCss, leer } from "../estatico/fuente";
import { montarApp } from "./app";
import { COPIA, diferida, instalarEntorno, json, servidorFalso, type Llamada } from "./ayuda";

const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s  ]+/g, " ").trim();
const textoDe = (el: Element | null | undefined = document.body) => norm(el?.textContent);

const DIAS_TIENDA: HistoryDay[] = [
  { day: "2026-11-01", percent: 10, weight_done: 1, weight_total: 10 },
  { day: "2026-12-01", percent: 30, weight_done: 3, weight_total: 10 },
  { day: "2026-12-16", percent: 40, weight_done: 4, weight_total: 10 },
];

function seccionPorTitulo(t: RegExp): HTMLElement {
  const h = screen.getAllByRole("heading").find((x) => t.test(norm(x.textContent)));
  if (!h) throw new Error(`no hay encabezado ${t}`);
  return (h.closest("section, article") ?? h.parentElement) as HTMLElement;
}

async function esperarH1(nombre: string) {
  await waitFor(() => expect(screen.getByRole("heading", { level: 1 }).textContent).toContain(nombre));
}

const fallo500 = () => json({ error: { code: "internal", message: "x" } }, 500);
const idDeLlamada = (l: Llamada) => l.path.split("/")[4]!;

describe("corrección 1 · sin red, el historial del detalle no se queda en «Cargando…»", () => {
  it("arranque sin red con copia en /proyecto/<id> → «El historial no cargó.» con «Reintentar», nunca «Cargando el historial…» fijo", async () => {
    localStorage.setItem(COPIA, JSON.stringify({ v: 1, guardadaEn: "2026-12-16T15:00:00.000Z", board: tableroLector() }));
    window.history.replaceState(null, "", `/proyecto/${IDL.tienda}`);
    const s = servidorFalso({
      "GET /api/v1/board": () => {
        throw new TypeError("Failed to fetch");
      },
      "GET /api/v1/projects/:id/history": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Sin conexión/);
    await esperarH1("Tienda Ceiba");
    // en sin_red, el historial que falta cuenta como `error` (no como `cargando`)
    await waitFor(() => expect(textoDe(seccionPorTitulo(/^Historial$/))).toContain("El historial no cargó."), { timeout: 1500 });
    const caja = seccionPorTitulo(/^Historial$/);
    expect(textoDe(caja)).not.toContain("Cargando el historial…");
    expect(within(caja).getByRole("button", { name: /Reintentar/ })).toBeTruthy();
  });
});

describe("corrección 2 · un AbortController por proyecto al reintentar el historial", () => {
  it("reintentar en A y luego en B: la petición de A no se aborta y A no queda en «Cargando el historial…»", async () => {
    const A = IDL.tienda;
    const B = IDL.tesis;
    const dA = diferida<Response>();
    const dB = diferida<Response>();
    const n: Record<string, number> = {};
    // por id: 1.ª llamada falla (500), 2.ª queda pendiente (reintento), las siguientes responden al momento
    const responder = (l: Llamada) => {
      const id = idDeLlamada(l);
      n[id] = (n[id] ?? 0) + 1;
      if (n[id] === 1) return fallo500();
      if (n[id] === 2) return (id === A ? dA : dB).promesa;
      return json({ project_id: id, days: DIAS_TIENDA });
    };
    window.history.replaceState(null, "", `/proyecto/${A}`);
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroLector()), "GET /api/v1/projects/:id/history": responder });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarH1("Tienda Ceiba");
    const user = userEvent.setup();

    await waitFor(() => expect(textoDe(seccionPorTitulo(/^Historial$/))).toContain("El historial no cargó."));
    await user.click(within(seccionPorTitulo(/^Historial$/)).getByRole("button", { name: /Reintentar/ }));
    await waitFor(() => expect(n[A]).toBe(2));

    // al tablero y al detalle de B
    await user.click(screen.getByRole("link", { name: /Tablero/ }));
    await waitFor(() => expect(document.getElementById(`tarjeta-${B}`)).not.toBeNull());
    await user.click(within(document.getElementById(`tarjeta-${B}`)!).getAllByRole("link")[0]!);
    await esperarH1("Tesis Sismo");
    await waitFor(() => expect(textoDe(seccionPorTitulo(/^Historial$/))).toContain("El historial no cargó."));
    await user.click(within(seccionPorTitulo(/^Historial$/)).getByRole("button", { name: /Reintentar/ }));
    await waitFor(() => expect(n[B]).toBe(2));

    // solo se aborta el del mismo proyecto: el reintento de B no toca la petición de A
    const reintentoA = s.de("GET", `/api/v1/projects/${A}/history`)[1]!;
    expect(reintentoA.init.signal?.aborted ?? false).toBe(false);

    dA.resolver(json({ project_id: A, days: DIAS_TIENDA }));
    dB.resolver(json({ project_id: B, days: DIAS_TIENDA }));

    await user.click(screen.getByRole("link", { name: /Tablero/ }));
    await waitFor(() => expect(document.getElementById(`tarjeta-${A}`)).not.toBeNull());
    await user.click(within(document.getElementById(`tarjeta-${A}`)!).getAllByRole("link")[0]!);
    await esperarH1("Tienda Ceiba");
    await waitFor(() => expect(seccionPorTitulo(/^Historial$/).querySelector('svg[role="img"]')).not.toBeNull(), { timeout: 1500 });
    expect(textoDe(seccionPorTitulo(/^Historial$/))).not.toContain("Cargando el historial…");
  });
});

describe("corrección 4 · «Esperando» une a los terceros con unirLista («A, B y C»)", () => {
  // H1 tiene tres pendientes y todas son externas → waiting_on = las tres, en orden; meanwhile sale de H2.
  const ROADMAP_TERCEROS = `---
proyecto: Obra Lince
---

# ROADMAP — Obra Lince

## H1 — Permisos [límite 2027-03-01]
- [x] Planos firmados
- [ ] Firma del cliente [externo]
- [ ] Visto bueno legal [externo]
- [ ] Datos del proveedor [externo]

## H2 — Arranque
- [ ] Preparar el terreno
`;
  const idObra = idDe("obra");
  const obra = proyecto({
    id: idObra,
    name: "Obra Lince",
    snapshot: snapshotDeRoadmaps("Obra Lince", [{ file: "ROADMAP.md", texto: ROADMAP_TERCEROS }], { detail: "full" }),
    last_seen_at: vistoHace(1),
  });
  const ESPERADO = "Esperando: Firma del cliente, Visto bueno legal y Datos del proveedor";

  it("el snapshot de ejemplo trae los tres terceros en waiting_on (precondición del caso)", () => {
    expect(obra.snapshot!.tracks[0]!.next?.waiting_on).toEqual(["Firma del cliente", "Visto bueno legal", "Datos del proveedor"]);
  });

  it("en el detalle: «Esperando: Firma del cliente, Visto bueno legal y Datos del proveedor»", async () => {
    window.history.replaceState(null, "", `/proyecto/${idObra}`);
    const s = servidorFalso({ "GET /api/v1/board": () => json(board([obra, tesisLector])) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarH1("Obra Lince");
    const t = textoDe(seccionPorTitulo(/^Hitos$/));
    expect(t.replace(/Esperando:\s*/, "Esperando: ")).toContain(ESPERADO);
    expect(t).not.toMatch(/Firma del cliente, Visto bueno legal, Datos del proveedor/);
  });

  it("en la tarjeta del tablero: la misma unión con «y» antes del último", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(board([obra, tesisLector])) });
    instalarEntorno(s.fetch);
    montarApp();
    await waitFor(() => expect(document.getElementById(`tarjeta-${idObra}`)).not.toBeNull());
    const t = textoDe(document.getElementById(`tarjeta-${idObra}`));
    expect(t.replace(/Esperando:\s*/, "Esperando: ")).toContain(ESPERADO);
  });
});

describe("corrección 5 · no se muestra «0 días con avance»", () => {
  it("historial sin ningún día en que subiera el peso hecho → ni «0 días con avance» en texto visible ni en el texto alternativo", async () => {
    // 1 dic y 10 dic con 4 de 10: el peso hecho nunca sube → 0 días con avance, que no se dice.
    const planos: HistoryDay[] = [
      { day: "2026-12-01", percent: 40, weight_done: 4, weight_total: 10 },
      { day: "2026-12-10", percent: 40, weight_done: 4, weight_total: 10 },
    ];
    window.history.replaceState(null, "", `/proyecto/${IDL.tienda}`);
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroLector()),
      "GET /api/v1/projects/:id/history": (l) => json({ project_id: idDeLlamada(l), days: planos }),
    });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarH1("Tienda Ceiba");
    const caja = seccionPorTitulo(/^Historial$/);
    await waitFor(() => expect(caja.querySelector('svg[role="img"]')).not.toBeNull());
    expect(textoDe(caja)).not.toMatch(/(^|[^0-9])0 días con avance/);
    const svg = caja.querySelector('svg[role="img"]')!;
    const alt = [svg.getAttribute("aria-label") ?? "", ...(svg.getAttribute("aria-labelledby") ?? "").split(/\s+/).filter(Boolean).map((i) => document.getElementById(i)?.textContent ?? "")].join(" ");
    expect(norm(alt)).not.toMatch(/(^|[^0-9])0 días con avance/);
  });
});

describe("corrección 6 · todos los huecos del historial se describen en la nota", () => {
  it("dos huecos (3 nov y 3 dic) → la nota menciona los dos, no solo el primero", async () => {
    // Hueco 1: 3 nov (null) hasta 8 nov. Hueco 2: 3 dic (null) hasta 8 dic.
    const dosHuecos: HistoryDay[] = [
      { day: "2026-11-01", percent: 10, weight_done: 1, weight_total: 10 },
      { day: "2026-11-03", percent: null, weight_done: 0, weight_total: 0 },
      { day: "2026-11-08", percent: 20, weight_done: 2, weight_total: 10 },
      { day: "2026-12-03", percent: null, weight_done: 0, weight_total: 0 },
      { day: "2026-12-08", percent: 30, weight_done: 3, weight_total: 10 },
    ];
    window.history.replaceState(null, "", `/proyecto/${IDL.tienda}`);
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroLector()),
      "GET /api/v1/projects/:id/history": (l) => json({ project_id: idDeLlamada(l), days: dosHuecos }),
    });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarH1("Tienda Ceiba");
    const caja = seccionPorTitulo(/^Historial$/);
    await waitFor(() => expect(caja.querySelector('svg[role="img"]')).not.toBeNull());
    // Solo el texto de las notas de hueco (fuera de la tabla y del SVG, que también llevan fechas).
    const notas = [...caja.querySelectorAll("p, li, span, div")]
      .filter((el) => !el.closest("table, svg, details") && /hueco/i.test(el.textContent ?? ""))
      .filter((el, _i, todos) => !todos.some((o) => o !== el && el.contains(o)));
    const t = norm(notas.map((n) => n.textContent).join(" "));
    expect(t).toMatch(/(^|[^0-9])3 (de )?nov/);
    // el segundo hueco: con la falla actual solo se describe el primero y aquí no aparece «dic»
    expect(t).toMatch(/(^|[^0-9])3 (de )?dic/);
  });
});

describe("corrección 7 · el nodo «sin fecha» usa un color neutro (--ink-2)", () => {
  /** Colores que dan las hojas de estilo a las clases del nodo (reglas `.clase { … color: … }`) y su style en línea. */
  function coloresDe(el: Element): string[] {
    const css = hojasCss().map(leer).join("\n");
    const out: string[] = [];
    for (const c of [...el.classList]) {
      const esc = c.replace(/[-/\\^$*+?.()|[\]{}]/g, "\\$&");
      const re = new RegExp(`([^{}]*\\.${esc}(?![\\w-])[^{}]*)\\{([^}]*)\\}`, "g");
      for (const m of css.matchAll(re)) {
        const decl = /(?:^|[;\s])color\s*:\s*([^;]+)/.exec(m[2]!);
        if (decl) out.push(norm(decl[1]));
      }
    }
    const enLinea = (el as HTMLElement).style?.color;
    if (enLinea) out.push(norm(enLinea));
    return out;
  }

  it("en el detalle de Tesis Sismo, el nodo de «H3 — Capítulo 4» (sin fecha) es --ink-2 y nunca --met ni --ok", async () => {
    window.history.replaceState(null, "", `/proyecto/${IDL.tesis}`);
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroLector()) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarH1("Tesis Sismo");
    const chip = within(seccionPorTitulo(/^Hitos$/)).getByText((_c, el) => el?.children.length === 0 && norm(el.textContent) === "Sin fecha");
    const li = chip.closest("li")!;
    expect(norm(li.textContent)).toContain("H3 — Capítulo 4");
    const nodo = li.querySelector(".node") ?? li.firstElementChild!;
    const colores = coloresDe(nodo);
    expect(colores.some((c) => /var\(--met\)|var\(--ok\)/.test(c))).toBe(false);
    expect(colores).toContain("var(--ink-2)");
  });
});
