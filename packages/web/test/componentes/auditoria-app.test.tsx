// Auditoría de la web H1/E1 con la app montada: respuestas a mitad de carga, dos pestañas, prefs corruptas,
// snapshots raros y 20 proyectos. Esperados calculados desde h1-web.md, decisiones y alcance (W1–W25).
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { board, hito, idDe, pista, proyecto, snapshot, vistoHace } from "../datos/fabricas";
import { tableroEjemplo, NOMBRES, TAREAS, ID } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { COPIA, instalarEntorno, json, no401, PREFS, servidorFalso } from "./ayuda";

const ENTRAR = /Entrar con GitHub/;

function sinDatos(raiz: HTMLElement = document.body) {
  const t = raiz.textContent ?? "";
  for (const n of [...NOMBRES, ...TAREAS]) expect(t).not.toContain(n);
}

async function esperarTexto(t: string, raiz: HTMLElement = document.body) {
  await waitFor(() => expect(raiz.textContent).toContain(t));
}

function seccionDe(texto: RegExp): HTMLElement {
  const h = screen.getByRole("heading", { name: texto });
  return (h.closest("section") ?? h.parentElement)! as HTMLElement;
}

describe("auditoría · 401, 429 y 5xx a mitad de una carga (W2, W22, §3.1)", () => {
  it("board 200 y luego un historial 401 → entrada, sin datos y sin copia (W2: «cualquier llamada»)", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroEjemplo()),
      "GET /api/v1/projects/:id/history": no401,
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("link", { name: ENTRAR });
    sinDatos();
    await waitFor(() => expect(localStorage.getItem(COPIA)).toBeNull());
  });

  it("board 429 con Retry-After 120 → «…en 2 min.» y «Reintentar»", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => json({ error: { code: "rate_limited", message: "x" } }, 429, { "Retry-After": "120" }),
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Hay demasiadas peticiones seguidas\. Vuelve a intentar en 2 min\./);
  });

  it("board 503 → texto de 5xx; «Reintentar» con 200 → tablero", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": [() => json({ error: { code: "internal", message: "x" } }, 503), () => json(tableroEjemplo())],
    });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    await screen.findByText("El servidor tuvo un problema. Vuelve a intentarlo en un momento.");
    sinDatos();
    await user.click(screen.getByRole("button", { name: /Reintentar/ }));
    await esperarTexto("Riego Fino");
  });

  it("board 200 con HTML → «El servidor respondió algo inesperado.»", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => new Response("<html>hola</html>", { status: 200, headers: { "Content-Type": "text/html" } }) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText("El servidor respondió algo inesperado. Vuelve a intentarlo.");
  });

  it("historiales con 429 → el tablero se ve y no hay aviso de peticiones (W22)", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroEjemplo()),
      "GET /api/v1/projects/:id/history": () => json({ error: { code: "rate_limited", message: "x" } }, 429, { "Retry-After": "60" }),
    });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarTexto("Riego Fino");
    await new Promise((r) => setTimeout(r, 20));
    expect(document.body.textContent).not.toMatch(/demasiadas peticiones/i);
    expect(document.body.textContent).not.toMatch(/Reintentar/);
  });
});

describe("auditoría · dos pestañas (§4.4 B2)", () => {
  it("un 401 en una pestaña publica «salio» y la otra queda en la entrada sin datos", async () => {
    const s = servidorFalso({ "GET /api/v1/board": [() => json(tableroEjemplo()), () => json(tableroEjemplo()), no401] });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    const c1 = document.body.appendChild(document.createElement("div"));
    const c2 = document.body.appendChild(document.createElement("div"));
    montarApp(c1);
    montarApp(c2);
    await esperarTexto("Riego Fino", c1);
    await esperarTexto("Riego Fino", c2);
    await user.click(within(c1).getByRole("button", { name: /Actualizar/ }));
    await within(c1).findByRole("link", { name: ENTRAR });
    await within(c2).findByRole("link", { name: ENTRAR });
    sinDatos(c2);
  });
});

describe("auditoría · errores de login raros (W1, §3.2, decisión 1)", () => {
  it.each(["?login_error=github_denied&login_error=not_invited", "?login_error=constructor", "?login_error=__proto__", "?login_error="])(
    "%s → el genérico «No se pudo completar la entrada», sin el texto de otro código",
    async (q) => {
      window.history.replaceState(null, "", "/" + q);
      const s = servidorFalso({ "GET /api/v1/board": no401 });
      instalarEntorno(s.fetch);
      montarApp();
      await screen.findByRole("link", { name: ENTRAR });
      await screen.findByText(/No se pudo completar la entrada/);
      expect(document.body.textContent).not.toMatch(/beta cerrada y tu cuenta|Cancelaste/);
      expect(window.location.search).not.toContain("login_error");
    },
  );
});

describe("auditoría · preferencias corruptas en la app (§4.5, decisiones 6 y 13)", () => {
  it.each(["null", "[]", "{", '"Ana"', JSON.stringify({ v: 1, login: "ana-dev", nombre: 7, colores: "rojo", notasVistas: {} })])(
    "prefs %s → saludo con el login y sin romper",
    async (crudo) => {
      localStorage.setItem(PREFS, crudo);
      const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
      instalarEntorno(s.fetch);
      montarApp();
      await screen.findByText("Buenas tardes, ana-dev.");
    },
  );

  it("nombre guardado con carácter de control → saludo con el login", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", nombre: "An\u0007a" }));
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText("Buenas tardes, ana-dev.");
  });

  it("color guardado como texto inyectado → no llega a ningún estilo", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", colores: { [ID.riego]: "1); background: url(//evil)" } }));
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarTexto("Riego Fino");
    const estilos = [...document.querySelectorAll<HTMLElement>("[style]")].map((e) => e.getAttribute("style") ?? "").join(" ");
    expect(estilos).not.toContain("evil");
    expect(estilos).not.toContain("background");
  });
});

describe("auditoría · snapshots raros (W10, W20)", () => {
  const NOMBRE_HTML = '<img src=x onerror="alert(1)">';
  const BIDI = "Tienda‮abc";
  const ENORME = "Á".repeat(5000);

  async function montar(ps: ReturnType<typeof proyecto>[]) {
    const s = servidorFalso({ "GET /api/v1/board": () => json(board(ps)) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("heading", { level: 1 });
    return s;
  }

  it("nombres y tareas con HTML, bidi y 5000 caracteres se muestran como texto", async () => {
    await montar([
      proyecto({ id: idDe("html"), name: NOMBRE_HTML, snapshot: snapshot({ tracks: [pista({ task: "<b>negrita</b>" })] }) }),
      proyecto({ id: idDe("bidi"), name: BIDI, snapshot: snapshot() }),
      proyecto({ id: idDe("enorme"), name: ENORME, snapshot: snapshot({ tracks: [pista({ task: ENORME })] }) }),
    ]);
    await esperarTexto(NOMBRE_HTML);
    expect(document.querySelector("img[src='x']")).toBeNull();
    // la interfaz usa <b> propios (nombre, %); ninguno puede venir del texto «<b>negrita</b>»
    expect([...document.querySelectorAll("b")].some((b) => b.textContent === "negrita")).toBe(false);
    expect(document.body.textContent).toContain("<b>negrita</b>");
    expect(document.body.textContent).toContain(BIDI);
    expect(document.body.textContent).toContain(ENORME);
  });

  it("percent 0 se muestra como 0 %, no como «—»", async () => {
    const id = idDe("cero");
    await montar([proyecto({ id, name: "Cero Avance", snapshot: snapshot({ percent: 0, weight_done: 0 }) })]);
    await waitFor(() => expect(document.getElementById(`tarjeta-${id}`)).not.toBeNull());
    const t = document.getElementById(`tarjeta-${id}`)!.textContent ?? "";
    expect(t).toMatch(/(^|[^0-9])0[\s  ]?%/);
  });

  it("«Para hoy» con task === \"\" → «(tarea sin texto)» (decisión 10)", async () => {
    await montar([proyecto({ id: idDe("vacia"), name: "Tarea Vacia", snapshot: snapshot({ tracks: [pista({ task: "" })] }) })]);
    await esperarTexto("Tarea Vacia");
    expect(seccionDe(/^Para hoy$/).textContent).toContain("(tarea sin texto)");
  });

  it("proyecto en pausa con dato de hoy → insignia old (gris punteada, W11)", async () => {
    const id = idDe("pausa");
    await montar([
      proyecto({ id: idDe("activo"), name: "Activo", snapshot: snapshot() }),
      proyecto({ id, name: "En Pausa", last_seen_at: vistoHace(0), snapshot: snapshot({ tracks: [pista({ status: "paused" })] }) }),
    ]);
    await waitFor(() => expect(document.getElementById(`tarjeta-${id}`)).not.toBeNull());
    expect(document.getElementById(`tarjeta-${id}`)!.querySelector("[data-frescura]")?.getAttribute("data-frescura")).toBe("old");
  });

  it("un proyecto cuyo hito siguiente tiene id repetido no rompe el render", async () => {
    await montar([
      proyecto({
        id: idDe("rep"),
        name: "Hitos Repetidos",
        snapshot: snapshot({ tracks: [pista({ milestones: [hito({ id: "H1", name: "A" }), hito({ id: "H1", name: "A" })] })] }),
      }),
    ]);
    await esperarTexto("Hitos Repetidos");
  });
});

describe("auditoría · 20 proyectos (W22, W9)", () => {
  it("20 tarjetas, «Si te queda tiempo» con exactamente 3 y ≤ 21 peticiones", async () => {
    const letras = "abcdefghijklmnopqrst";
    const ps = Array.from({ length: 20 }, (_, i) =>
      proyecto({
        id: idDe("v" + letras[i]),
        name: `Proyecto ${i + 1}`,
        snapshot: snapshot({ tracks: [pista({ task: `Tarea ${i + 1}`, milestones: [hito({ fecha: "2027-01-10" })] })] }),
      }),
    );
    const s = servidorFalso({ "GET /api/v1/board": () => json(board(ps)) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarTexto("Proyecto 20");
    expect(document.querySelectorAll('[id^="tarjeta-"]').length).toBe(20);
    // mismo grupo y dleft → orden del board: Para hoy = Proyecto 1; siguientes = 2, 3, 4
    expect(seccionDe(/^Para hoy$/).textContent).toContain("Tarea 1");
    const resto = seccionDe(/Si te queda tiempo/);
    const items = within(resto).getAllByRole("listitem");
    expect(items).toHaveLength(3);
    expect(items.map((li) => li.textContent)).toEqual([expect.stringContaining("Proyecto 2"), expect.stringContaining("Proyecto 3"), expect.stringContaining("Proyecto 4")]);
    await new Promise((r) => setTimeout(r, 20));
    expect(s.llamadas.filter((l) => l.path.startsWith("/api/")).length).toBeLessThanOrEqual(21);
  });
});

describe("auditoría · saludo en los cortes de hora (W8)", () => {
  it.each([
    ["2026-12-17T00:59:00.000Z", "Buenas tardes"], // 18:59 local
    ["2026-12-17T01:00:00.000Z", "Buenas noches"], // 19:00 local
    ["2026-12-16T17:59:00.000Z", "Buenos días"], // 11:59 local
    ["2026-12-16T06:00:00.000Z", "Buenos días"], // 00:00 local
  ])("%s → %s y el título del 16", async (iso, t) => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch, { ahora: new Date(iso) });
    montarApp();
    await screen.findByText(`${t}, ana-dev.`);
    expect(screen.getByRole("heading", { level: 1 }).textContent?.trim()).toBe("Miércoles 16 de diciembre");
  });
});

describe("auditoría · rutas con sesión (§4.7)", () => {
  it("id válido que no está en el board → «Ese proyecto no existe o es de otra cuenta.» con enlace al tablero", async () => {
    window.history.replaceState(null, "", "/proyecto/p_zzzzzzzzzzzzzzzz");
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Ese proyecto no existe o es de otra cuenta\./);
    expect(screen.getAllByRole("link").some((a) => a.getAttribute("href") === "/")).toBe(true);
  });

  it("/proyecto/P_MAYUSCULAS → no encontrada, sin pedir historial de ese id", async () => {
    window.history.replaceState(null, "", "/proyecto/P_ABCDEFGHIJKLMNOP");
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("heading", { level: 1 });
    expect(s.llamadas.some((l) => l.path.includes("P_ABCDEFGHIJKLMNOP"))).toBe(false);
  });
});
