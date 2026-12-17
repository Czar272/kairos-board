// Entrar y salir (W1–W3), M1, B2, B3, B4 y la copia sin red al arrancar (L50, L52).
// Casos C1–C5, C45–C49 de h1-web.md §11.2 y L50 / último punto de L52 (necesitan la app montada:
// cargarTodo no recibe Storage, así que la decisión de usar la copia vive en la app).
import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { tableroEjemplo, NOMBRES, TAREAS } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { COPIA, diferida, instalarEntorno, json, no401, PREFS, servidorFalso, vacio204 } from "./ayuda";

const ENTRAR = /Entrar con GitHub/;

function sinDatos(raiz: HTMLElement = document.body) {
  const t = raiz.textContent ?? "";
  for (const n of [...NOMBRES, ...TAREAS]) expect(t).not.toContain(n);
}

async function esperarTablero(raiz: HTMLElement = document.body) {
  await waitFor(() => expect(raiz.textContent).toContain("Riego Fino"));
}

function copiaValida(guardadaEn = "2026-12-16T15:00:00.000Z") {
  return JSON.stringify({ v: 1, guardadaEn, board: tableroEjemplo() });
}

/** Abre la configuración y pulsa «Salir». */
async function salir(user: ReturnType<typeof userEvent.setup>, raiz?: HTMLElement) {
  const ambito = raiz ? within(raiz) : screen;
  const abrir = ambito.queryAllByRole("button", { name: /Configura/i })[0] ?? screen.getAllByRole("button", { name: /Configura/i })[0]!;
  await user.click(abrir);
  const botonSalir =
    (raiz ? within(raiz).queryAllByRole("button", { name: /^Salir$/ })[0] : undefined) ??
    (await screen.findAllByRole("button", { name: /^Salir$/ }))[0]!;
  await user.click(botonSalir);
}

describe("C1 sin sesión (W1)", () => {
  it("en / muestra solo «Entrar con GitHub» con next=/", async () => {
    const s = servidorFalso({ "GET /api/v1/board": no401 });
    instalarEntorno(s.fetch);
    montarApp();
    const enlace = await screen.findByRole("link", { name: ENTRAR });
    expect(enlace.tagName).toBe("A");
    expect(enlace.getAttribute("href")).toBe("/api/v1/auth/github/login?next=%2F");
    expect(document.querySelector("form")).toBeNull(); // el login es un <a>, nunca un <form> (CSP form-action)
    sinDatos();
  });

  it("en /proyecto/… el enlace lleva esa ruta en next", async () => {
    window.history.replaceState(null, "", "/proyecto/p_abcdefghijklmnop");
    const s = servidorFalso({ "GET /api/v1/board": no401 });
    instalarEntorno(s.fetch);
    montarApp();
    const enlace = await screen.findByRole("link", { name: ENTRAR });
    expect(enlace.getAttribute("href")).toBe("/api/v1/auth/github/login?next=%2Fproyecto%2Fp_abcdefghijklmnop");
    sinDatos();
  });
});

describe("C2 errores de login (W1)", () => {
  it("not_invited → texto de beta cerrada y la URL queda sin login_error", async () => {
    window.history.replaceState(null, "", "/?login_error=not_invited");
    const s = servidorFalso({ "GET /api/v1/board": no401 });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/beta cerrada/);
    await waitFor(() => expect(window.location.search).not.toContain("login_error"));
    expect(window.location.pathname).toBe("/");
  });

  it("valor crudo %3Cb%3E → genérico, sin el valor en el DOM", async () => {
    window.history.replaceState(null, "", "/?login_error=%3Cb%3E");
    const s = servidorFalso({ "GET /api/v1/board": no401 });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/No se pudo (completar la entrada|iniciar sesión)/);
    expect(document.body.textContent).not.toContain("<b>");
    expect(document.body.innerHTML).not.toContain("&lt;b&gt;");
    await waitFor(() => expect(window.location.search).not.toContain("login_error"));
  });

  it("el resto de la URL se conserva al quitar login_error", async () => {
    window.history.replaceState(null, "", "/proyecto/p_abcdefghijklmnop?login_error=github_denied");
    const s = servidorFalso({ "GET /api/v1/board": no401 });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Cancelaste/);
    await waitFor(() => expect(window.location.search).toBe(""));
    expect(window.location.pathname).toBe("/proyecto/p_abcdefghijklmnop");
  });
});

describe("C3 sesión vencida al actualizar (W2)", () => {
  it("«Actualizar» → 401 → entrada, sin nombres ni tareas; borra copia y cachés", async () => {
    const s = servidorFalso({ "GET /api/v1/board": [() => json(tableroEjemplo()), no401] });
    const { caches } = instalarEntorno(s.fetch);
    await caches.open("kairos-static-abc");
    localStorage.setItem(COPIA, copiaValida());
    const user = userEvent.setup();
    montarApp();
    await esperarTablero();
    await user.click(screen.getByRole("button", { name: /Actualizar/ }));
    await screen.findByRole("link", { name: ENTRAR });
    sinDatos();
    await waitFor(() => expect(localStorage.getItem(COPIA)).toBeNull());
    expect(await caches.keys()).toEqual([]);
  });
});

describe("C4 «Salir» con logout 204 (W3)", () => {
  it("hace el POST, borra cachés y copia, conserva prefs y deja la entrada incluso tras «atrás»", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()), "POST /api/v1/auth/logout": vacio204 });
    const { caches } = instalarEntorno(s.fetch);
    await caches.open("kairos-static-abc");
    await caches.open("otra");
    const prefs = JSON.stringify({ v: 1, login: "ana-dev", colores: { [tableroEjemplo().projects[0]!.id]: 3 } });
    localStorage.setItem(PREFS, prefs);
    localStorage.setItem(COPIA, copiaValida());
    const user = userEvent.setup();
    window.history.pushState(null, "", "/");
    montarApp();
    await esperarTablero();
    await salir(user);
    await screen.findByRole("link", { name: ENTRAR });
    expect(s.de("POST", "/api/v1/auth/logout")).toHaveLength(1);
    expect(await caches.keys()).toEqual([]);
    expect(localStorage.getItem(COPIA)).toBeNull();
    expect(localStorage.getItem(PREFS)).toBe(prefs);
    sinDatos();
    expect(window.location.pathname).toBe("/");

    window.history.back();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.getByRole("link", { name: ENTRAR })).toBeTruthy();
    sinDatos();
    // anon es pegajoso: no se vuelve a pedir el board
    expect(s.de("GET", "/api/v1/board")).toHaveLength(1);
  });
});

describe("C5 «Salir» con logout que falla (W3, DW7)", () => {
  it("aviso, el tablero sigue y no se borra nada", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroEjemplo()),
      "POST /api/v1/auth/logout": () => json({ error: { code: "internal", message: "Error interno." } }, 500),
    });
    const { caches } = instalarEntorno(s.fetch);
    await caches.open("kairos-static-abc");
    localStorage.setItem(COPIA, copiaValida());
    const user = userEvent.setup();
    montarApp();
    await esperarTablero();
    await salir(user);
    await screen.findByText(/No se pudo cerrar la sesión\. Vuelve a intentarlo\./);
    expect(document.body.textContent).toContain("Riego Fino");
    expect(screen.queryByRole("link", { name: ENTRAR })).toBeNull();
    expect(await caches.keys()).toEqual(["kairos-static-abc"]);
    expect(localStorage.getItem(COPIA)).not.toBeNull();
  });
});

describe("C45 demo en desarrollo (W1)", () => {
  it("con import.meta.env.DEV, el botón de demo hace POST /api/v1/auth/dev-login con ana-dev", async () => {
    expect(import.meta.env.DEV).toBe(true);
    const s = servidorFalso({ "GET /api/v1/board": [no401, () => json(tableroEjemplo())], "POST /api/v1/auth/dev-login": vacio204 });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    await screen.findByRole("link", { name: ENTRAR });
    await user.click(screen.getByRole("button", { name: /demo|desarrollo|dev/i }));
    await waitFor(() => expect(s.de("POST", "/api/v1/auth/dev-login")).toHaveLength(1));
    const l = s.de("POST", "/api/v1/auth/dev-login")[0]!;
    expect(JSON.parse(String(l.init.body))).toEqual({ github_id: 1, login: "ana-dev" });
  });
});

describe("C46 respuesta tardía tras «Salir» (M1)", () => {
  it("el board que llega después del logout no vuelve a pintar ni a guardar nada", async () => {
    const tardio = diferida<Response>();
    const s = servidorFalso({
      "GET /api/v1/board": [() => json(tableroEjemplo()), () => tardio.promesa],
      "POST /api/v1/auth/logout": vacio204,
    });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    await esperarTablero();
    await user.click(screen.getByRole("button", { name: /Actualizar/ }));
    await waitFor(() => expect(s.de("GET", "/api/v1/board")).toHaveLength(2));
    await salir(user);
    await screen.findByRole("link", { name: ENTRAR });

    tardio.resolver(json(tableroEjemplo()));
    await new Promise((r) => setTimeout(r, 50));

    expect(screen.getByRole("link", { name: ENTRAR })).toBeTruthy();
    sinDatos();
    expect(localStorage.getItem(COPIA)).toBeNull();
    const segunda = s.de("GET", "/api/v1/board")[1]!;
    expect(segunda.init.signal?.aborted).toBe(true);
  });
});

describe("C47 otras pestañas (B2)", () => {
  it("«Salir» en un árbol deja la entrada en el otro, sin datos y sin un segundo POST", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()), "POST /api/v1/auth/logout": vacio204 });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    const c1 = document.body.appendChild(document.createElement("div"));
    const c2 = document.body.appendChild(document.createElement("div"));
    montarApp(c1);
    montarApp(c2);
    await esperarTablero(c1);
    await esperarTablero(c2);
    await salir(user, c1);
    await within(c2).findByRole("link", { name: ENTRAR });
    sinDatos(c2);
    expect(window.location.pathname).toBe("/");
    expect(s.de("POST", "/api/v1/auth/logout")).toHaveLength(1);
  });
});

describe("C48 «Salir» falla sin red (B4)", () => {
  it("ofrece «Borrar los datos de este dispositivo» y al pulsarlo limpia y deja la entrada", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => {
        throw new TypeError("Failed to fetch");
      },
      "POST /api/v1/auth/logout": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    const { caches } = instalarEntorno(s.fetch);
    await caches.open("kairos-static-abc");
    localStorage.setItem(COPIA, copiaValida());
    const user = userEvent.setup();
    montarApp();
    await screen.findByText(/Sin conexión/);
    await esperarTablero();
    await salir(user);
    const borrar = await screen.findByRole("button", { name: /Borrar los datos de este dispositivo/ });
    await user.click(borrar);
    await screen.findByRole("link", { name: ENTRAR });
    expect(localStorage.getItem(COPIA)).toBeNull();
    expect(await caches.keys()).toEqual([]);
    sinDatos();
  });
});

describe("C49 preferencias de otra cuenta (B3)", () => {
  it("prefs de ana-dev con nombre «Ana» y board de otro-dev → saludo con otro-dev", async () => {
    localStorage.setItem(PREFS, JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana" }));
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo("otro-dev")) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText("Buenas tardes, otro-dev.");
    expect(document.body.textContent).not.toContain("Buenas tardes, Ana.");
  });
});

describe("L50 arranque con copia sin red (W25)", () => {
  it("network + copia guardada → sin_red con la copia", async () => {
    localStorage.setItem(COPIA, copiaValida("2026-12-16T15:00:00.000Z"));
    const s = servidorFalso({
      "GET /api/v1/board": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByText(/Sin conexión/);
    await esperarTablero();
    // 15:00 UTC = 09:00 local
    expect(document.body.textContent).toMatch(/16 dic.*09:00/);
  });

  it("401 + copia guardada → entrada y la copia borrada", async () => {
    localStorage.setItem(COPIA, copiaValida());
    const s = servidorFalso({ "GET /api/v1/board": no401 });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("link", { name: ENTRAR });
    await waitFor(() => expect(localStorage.getItem(COPIA)).toBeNull());
    sinDatos();
  });

  it.each([403, 429, 500])("%i + copia guardada → nunca usa la copia", async (status) => {
    localStorage.setItem(COPIA, copiaValida());
    const s = servidorFalso({ "GET /api/v1/board": () => json({ error: { code: "internal", message: "x" } }, status) });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("button", { name: /Reintentar/ });
    expect(document.body.textContent).not.toMatch(/Sin conexión/);
    sinDatos();
  });
});

describe("L52 (último punto) network + copia de 31 días", () => {
  it("la sesión queda en error, sin datos, y la copia se borra", async () => {
    const vieja = new Date(new Date("2026-12-16T21:00:00.000Z").getTime() - 31 * 86_400_000).toISOString();
    localStorage.setItem(COPIA, copiaValida(vieja));
    const s = servidorFalso({
      "GET /api/v1/board": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    instalarEntorno(s.fetch);
    montarApp();
    await screen.findByRole("button", { name: /Reintentar/ });
    expect(screen.getByText(/No se pudo (cargar el tablero|conectar con el servidor)/)).toBeTruthy();
    expect(document.body.textContent).not.toMatch(/Sin conexión/);
    sinDatos();
    expect(localStorage.getItem(COPIA)).toBeNull();
  });
});
