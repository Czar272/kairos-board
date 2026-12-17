// Auditoría: pruebas en rojo para los puntos 1–8 de .claude/disenos/h1-web-e1-correcciones.md
// (revisor + seguridad). Los esperados salen de esa lista, de h1-web.md (§4.4, §6.1, M1, B1, B2, B4),
// de las decisiones del orquestador y de spec/roadmap-v1.md §2.5. Datos de ejemplo; nada real.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { JSX } from "react";
import { describe, expect, it, vi } from "vitest";
import * as ModGestion from "../../src/componentes/config/GestionProyectos";
import { board, idDe, proyecto, REGEX_TOKEN, TOKEN_EJEMPLO } from "../datos/fabricas";
import { CanalFalso } from "../datos/falsos";
import { ID, riego, tableroEjemplo } from "../datos/tablero-ejemplo";
import { montarApp } from "./app";
import { COPIA, diferida, instalarEntorno, json, servidorFalso, vacio204 } from "./ayuda";

const modGestion = ModGestion as unknown as { GestionProyectos?: unknown; default?: unknown };
const GestionProyectos = (modGestion.GestionProyectos ?? modGestion.default) as (p: {
  proyectos: unknown[];
  api: unknown;
  despachar: (a: unknown) => void;
}) => JSX.Element;

const ENTRAR = /Entrar con GitHub/;
const SERVIDOR = "https://kairos-board.pages.dev/api";
const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s ]+/g, " ").trim();

const nuevo = proyecto({ id: idDe("nuevo"), name: "Proyecto Nuevo", snapshot: null });
const crearOk = () => json({ project: nuevo, token: TOKEN_EJEMPLO, setup: { server: SERVIDOR, project_id: nuevo.id } }, 201);

async function esperarTexto(t: string) {
  await waitFor(() => expect(document.body.textContent).toContain(t));
}

function dialogosAbiertos(): HTMLDialogElement[] {
  return [...document.querySelectorAll<HTMLDialogElement>("dialog")].filter((d) => d.open || d.hasAttribute("open"));
}

/** Simula Esc sobre un <dialog> modal: el navegador dispara «cancel» (cancelable) en el diálogo de arriba. */
function esc(d: HTMLDialogElement) {
  fireEvent(d, new Event("cancel", { cancelable: true }));
}

async function abrirConfig(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getAllByRole("button", { name: /Configura/i })[0]!);
  await waitFor(() => expect(dialogosAbiertos().length).toBeGreaterThan(0));
  return dialogosAbiertos()[0]!;
}

function apiFalsa(over: Record<string, unknown> = {}) {
  return {
    board: vi.fn(async () => ({ ok: false, error: { kind: "abortado" } })),
    history: vi.fn(),
    createProject: vi.fn(),
    renameProject: vi.fn(),
    deleteProject: vi.fn(),
    rotateToken: vi.fn(),
    logout: vi.fn(),
    ...over,
  };
}
const err = (status: number, code: string | null) => ({ ok: false, error: { kind: "http", status, code, message: "x", retryAfterSeconds: null } });

describe("corrección 1 · Esc en un diálogo anidado no cierra el cajón de configuración", () => {
  it("Esc con el token abierto → aparece la guarda «Ya lo guardé / Cerrar sin copiar» y el cajón sigue abierto", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()), "POST /api/v1/projects": crearOk });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    await esperarTexto("Riego Fino");
    const cajon = await abrirConfig(user);
    await user.type(within(cajon).getByRole("textbox", { name: /Nombre del proyecto nuevo/ }), "Proyecto Nuevo");
    await user.click(within(cajon).getByRole("button", { name: /^Crear proyecto$/ }));
    await esperarTexto(TOKEN_EJEMPLO);
    const delToken = dialogosAbiertos().filter((d) => d.textContent?.includes(TOKEN_EJEMPLO)).pop()!;
    expect(delToken).toBeTruthy();
    esc(delToken);
    await screen.findByRole("button", { name: /Cerrar sin copiar/ });
    expect(screen.getByRole("button", { name: /Ya lo guardé/ })).toBeTruthy();
    expect(cajon.isConnected).toBe(true);
    expect(dialogosAbiertos()).toContain(cajon);
  });

  it.each([
    ["rotación", /Rotar.*Riego Fino/],
    ["borrado", /Borrar.*Riego Fino/],
  ])("Esc en la confirmación de %s → se cierra solo esa confirmación y el cajón sigue abierto", async (_n, boton) => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    await esperarTexto("Riego Fino");
    const cajon = await abrirConfig(user);
    await user.click(within(cajon).getAllByRole("button", { name: boton })[0]!);
    await waitFor(() => expect(dialogosAbiertos().length).toBeGreaterThan(1));
    const confirmacion = dialogosAbiertos().filter((d) => d !== cajon).pop()!;
    esc(confirmacion);
    await waitFor(() => expect(dialogosAbiertos()).not.toContain(confirmacion));
    expect(cajon.isConnected).toBe(true);
    expect(dialogosAbiertos()).toContain(cajon);
  });
});

describe("corrección 2 · el nombre del hito ya trae el id (spec §2.5): nunca «H1 H1 Sensores»", () => {
  it("«Para hoy» dice exactamente «Riego Fino · H1 Sensores»", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarTexto("Calibrar el sensor de humedad");
    const h = screen.getByRole("heading", { name: /^Para hoy$/ });
    const seccion = (h.closest("section") ?? h.parentElement)!;
    expect(norm(seccion.textContent)).toContain("Riego Fino · H1 Sensores");
    expect(document.body.textContent).not.toMatch(/\b(H\d+) \1\b/);
  });

  it("el detalle muestra «H1 Sensores» una vez por hito, sin repetir el id", async () => {
    window.history.replaceState(null, "", `/proyecto/${ID.riego}`);
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarTexto("H2 Panel");
    expect(document.body.textContent).toContain("H1 Sensores");
    expect(document.body.textContent).not.toMatch(/\b(H\d+) \1\b/);
  });
});

describe("corrección 3 · «Borrar los datos de este dispositivo» no dice «Saliste de Kairos.» (B4)", () => {
  it("la entrada muestra la nota de borrado (la cookie puede seguir viva)", async () => {
    const s = servidorFalso({
      "GET /api/v1/board": () => {
        throw new TypeError("Failed to fetch");
      },
      "POST /api/v1/auth/logout": () => {
        throw new TypeError("Failed to fetch");
      },
    });
    instalarEntorno(s.fetch);
    localStorage.setItem(COPIA, JSON.stringify({ v: 1, guardadaEn: "2026-12-16T15:00:00.000Z", board: tableroEjemplo() }));
    const user = userEvent.setup();
    montarApp();
    await screen.findByText(/Sin conexión/);
    await user.click(screen.getAllByRole("button", { name: /Configura/i })[0]!);
    await user.click((await screen.findAllByRole("button", { name: /^Salir$/ }))[0]!);
    await user.click(await screen.findByRole("button", { name: /Borrar los datos de este dispositivo/ }));
    await screen.findByRole("link", { name: ENTRAR });
    expect(norm(document.body.textContent)).toContain(
      "Se borraron los datos guardados en este dispositivo. La sesión se cerrará del todo cuando vuelvas a pulsar «Salir» con conexión.",
    );
    expect(document.body.textContent).not.toContain("Saliste de Kairos.");
  });
});

describe("corrección 4 · crear el primer proyecto desde «Primeros pasos» muestra su token (W4)", () => {
  it("el token aparece una vez y, al cerrarlo, ya no está en el DOM", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(board([])), "POST /api/v1/projects": crearOk });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    const campo = await screen.findByRole("textbox", { name: /Nombre del proyecto/ });
    await user.type(campo, "Proyecto Nuevo");
    await user.click(screen.getByRole("button", { name: /^Crear proyecto$/ }));
    await waitFor(() => expect(s.de("POST", "/api/v1/projects")).toHaveLength(1));
    await esperarTexto(TOKEN_EJEMPLO);
    expect(document.body.textContent?.split(TOKEN_EJEMPLO).length).toBe(2);
    await user.click(screen.getByRole("button", { name: /^(Ya lo guardé|Cerrar)$/ }));
    const sinCopiar = screen.queryByRole("button", { name: /Cerrar sin copiar/ });
    if (sinCopiar) await user.click(sinCopiar);
    await waitFor(() => expect(document.documentElement.outerHTML).not.toMatch(REGEX_TOKEN));
  });
});

describe("corrección 5 · orden de «Salir» (M1): nada vuelve a guardar la copia durante la limpieza", () => {
  it("un PATCH diferido que se resuelve mientras se limpian las cachés no deja kairos.copia.v1", async () => {
    const patch = diferida<Response>();
    const s = servidorFalso({
      "GET /api/v1/board": () => json(tableroEjemplo()),
      [`PATCH /api/v1/projects/${ID.riego}`]: () => patch.promesa,
      "POST /api/v1/auth/logout": vacio204,
    });
    const { caches } = instalarEntorno(s.fetch);
    await caches.open("kairos-static-abc");
    // La limpieza resuelve el PATCH en medio de caches.keys() y sigue justo cuando React pintó el nombre nuevo
    // (MutationObserver: microtarea tras el commit), antes de que corran los efectos pasivos. Así el efecto que
    // guarda la copia, con la sesión todavía «dentro», corre después de removeItem(kairos.copia.v1).
    const keysOriginal = caches.keys.bind(caches);
    caches.keys = () =>
      new Promise<string[]>((res) => {
        const mo = new MutationObserver(() => {
          if (document.body.textContent?.includes("Riego Preciso")) {
            mo.disconnect();
            res(keysOriginal());
          }
        });
        mo.observe(document.body, { subtree: true, childList: true, characterData: true });
        patch.resolver(json({ project: { ...riego, name: "Riego Preciso" } }));
      });
    const user = userEvent.setup();
    montarApp();
    await esperarTexto("Riego Fino");
    const cajon = await abrirConfig(user);
    await user.click(within(cajon).getByRole("button", { name: /Renombrar.*Riego Fino/ }));
    const campo = await within(cajon).findByDisplayValue("Riego Fino");
    await user.clear(campo);
    await user.type(campo, "Riego Preciso");
    await user.click(within(cajon).getByRole("button", { name: /^Guardar$/ }));
    await waitFor(() => expect(s.de("PATCH", `/api/v1/projects/${ID.riego}`)).toHaveLength(1));
    await user.click(within(cajon).getAllByRole("button", { name: /^Salir$/ })[0]!);
    await screen.findByRole("link", { name: ENTRAR });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 30));
    });
    expect(localStorage.getItem(COPIA)).toBeNull();
    expect(document.body.textContent).not.toContain("Riego Preciso");
  });
});

describe("corrección 6 · un 404 al renombrar o rotar quita el proyecto del tablero (§3.1)", () => {
  it("404 al rotar → despacha proyecto_borrado", async () => {
    const api = apiFalsa({ rotateToken: vi.fn(async () => err(404, "not_found")) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getAllByRole("button", { name: /Rotar.*Riego Fino/ })[0]!);
    const d = dialogosAbiertos().pop()!;
    await user.click(within(d).getByRole("button", { name: /^Rotar token$/ }));
    await waitFor(() => expect(despachar).toHaveBeenCalledWith({ t: "proyecto_borrado", id: ID.riego }));
  });

  it("404 al renombrar → despacha proyecto_borrado", async () => {
    const api = apiFalsa({ renameProject: vi.fn(async () => err(404, "not_found")) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getByRole("button", { name: /Renombrar.*Riego Fino/ }));
    const campo = await screen.findByDisplayValue("Riego Fino");
    await user.clear(campo);
    await user.type(campo, "Riego Preciso");
    await user.click(screen.getByRole("button", { name: /^Guardar$/ }));
    await waitFor(() => expect(despachar).toHaveBeenCalledWith({ t: "proyecto_borrado", id: ID.riego }));
  });
});

describe("corrección 7 · un cierre sin «cancel» (segundo Esc, CloseWatcher) no deja el token oculto en el DOM", () => {
  it("dialog.close() del navegador sobre el diálogo del token → ningún diálogo cerrado conserva el token", async () => {
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()), "POST /api/v1/projects": crearOk });
    instalarEntorno(s.fetch);
    const user = userEvent.setup();
    montarApp();
    await esperarTexto("Riego Fino");
    const cajon = await abrirConfig(user);
    await user.type(within(cajon).getByRole("textbox", { name: /Nombre del proyecto nuevo/ }), "Proyecto Nuevo");
    await user.click(within(cajon).getByRole("button", { name: /^Crear proyecto$/ }));
    await esperarTexto(TOKEN_EJEMPLO);
    const delToken = dialogosAbiertos().filter((d) => d.textContent?.includes(TOKEN_EJEMPLO)).pop()!;
    act(() => {
      delToken.close();
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    const cerradosConToken = [...document.querySelectorAll<HTMLDialogElement>("dialog")].filter(
      (d) => !(d.open || d.hasAttribute("open")) && REGEX_TOKEN.test(d.textContent ?? ""),
    );
    expect(cerradosConToken).toHaveLength(0);
  });
});

describe("corrección 8 · la otra pestaña que recibe «salio» navega a / (B2)", () => {
  it("en /proyecto/<id>, el mensaje del canal deja la entrada con next=/ y la ruta en /", async () => {
    window.history.replaceState(null, "", `/proyecto/${ID.riego}`);
    const s = servidorFalso({ "GET /api/v1/board": () => json(tableroEjemplo()) });
    instalarEntorno(s.fetch);
    montarApp();
    await esperarTexto("Riego Fino");
    const otraPestana = new CanalFalso("kairos");
    await act(async () => {
      otraPestana.postMessage({ t: "salio" });
      await new Promise((r) => setTimeout(r, 10));
    });
    const enlace = await screen.findByRole("link", { name: ENTRAR });
    expect(window.location.pathname).toBe("/");
    // si el enrutador no se enteró del cambio, la entrada seguiría pidiendo volver a /proyecto/…
    expect(enlace.getAttribute("href")).toBe("/api/v1/auth/github/login?next=%2F");
    expect(s.de("POST", "/api/v1/auth/logout")).toHaveLength(0);
  });
});
