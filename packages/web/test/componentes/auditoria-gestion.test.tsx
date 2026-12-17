// Auditoría de la gestión de proyectos (W4–W7, §3.1, decisión 6). Esperados desde el diseño, no desde src/.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState, type JSX } from "react";
import { describe, expect, it, vi } from "vitest";
import * as ModGestion from "../../src/componentes/config/GestionProyectos";
import * as ModToken from "../../src/componentes/config/TokenUnaVez";
import { idDe, proyecto, REGEX_TOKEN, TOKEN_EJEMPLO } from "../datos/fabricas";
import { ID, riego, tienda } from "../datos/tablero-ejemplo";

// El diseño no fija si se exportan con nombre o por defecto: se aceptan las dos formas.
type PropsToken = { token: string; projectId: string; server: string | null; tipo: "nuevo" | "rotado"; onCerrar: () => void };
const modToken = ModToken as unknown as { TokenUnaVez?: unknown; default?: unknown };
const TokenUnaVez = (modToken.TokenUnaVez ?? modToken.default) as (p: PropsToken) => JSX.Element;
const modGestion = ModGestion as unknown as { GestionProyectos?: unknown; default?: unknown };
const GestionProyectos = (modGestion.GestionProyectos ?? modGestion.default) as (p: {
  proyectos: unknown[];
  api: unknown;
  despachar: (a: unknown) => void;
}) => JSX.Element;

const SERVIDOR = "https://kairos-board.pages.dev/api";
const TOKEN_ROTADO = "kbt_OtroTokenFicticioDeEjemplo_0123456789abcde";
const norm = (s: string | null | undefined) => (s ?? "").replace(/[\s ]+/g, " ").trim();

function Arnes(props: { token: string; server?: string | null; tipo?: "nuevo" | "rotado" }) {
  const [t, setT] = useState<string | null>(props.token);
  return t === null ? (
    <p>cerrado</p>
  ) : (
    <TokenUnaVez token={t} projectId={ID.riego} server={props.server ?? null} tipo={props.tipo ?? "nuevo"} onCerrar={() => setT(null)} />
  );
}

function botonCopiarToken(): HTMLElement {
  return screen.getByRole("button", { name: /^Copiar( el)?( token)?$/i });
}

async function cerrarToken(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole("button", { name: /^(Ya lo guardé|Cerrar)$/ }));
  // UX §12.4: si no se copió, aparece la guarda «Cerrar sin copiar».
  const sinCopiar = screen.queryByRole("button", { name: /Cerrar sin copiar/ });
  if (sinCopiar) await user.click(sinCopiar);
}

function volcarAlmacenamiento(s: Storage): string {
  const out: string[] = [];
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i)!;
    out.push(k, s.getItem(k) ?? "");
  }
  return out.join("\n");
}

function sinRastroDelToken(token: string) {
  expect(document.body.textContent).not.toContain(token);
  expect(document.documentElement.outerHTML).not.toMatch(REGEX_TOKEN);
  expect(volcarAlmacenamiento(localStorage)).not.toContain(token);
  expect(volcarAlmacenamiento(sessionStorage)).not.toContain(token);
  expect(window.location.href).not.toContain(token);
  expect(JSON.stringify(window.history.state ?? null)).not.toContain(token);
}

function ponerPortapapeles(writeText: (t: string) => Promise<void>) {
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
}

function apiFalsa(over: Record<string, unknown> = {}) {
  return {
    board: vi.fn(),
    history: vi.fn(),
    createProject: vi.fn(),
    renameProject: vi.fn(),
    deleteProject: vi.fn(),
    rotateToken: vi.fn(),
    logout: vi.fn(),
    ...over,
  };
}

function errorHttp(status: number, code: string | null, message: string | null, retryAfterSeconds: number | null = null) {
  return { ok: false, error: { kind: "http", status, code, message, retryAfterSeconds } };
}

function dialogoAbierto(): HTMLElement {
  const d = document.querySelector("dialog[open]");
  if (!d) throw new Error("no hay un <dialog open>");
  return d as HTMLElement;
}


describe("auditoría · nombre del proyecto nuevo (decisión 6 + limpieza de h1-web-e1-correcciones: ≤ 100 puntos de código, control = error en el campo)", () => {
  function montar(createProject = vi.fn(async () => errorHttp(500, null, null))) {
    const api = apiFalsa({ createProject });
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={vi.fn()} />);
    return api;
  }
  const campo = () => screen.getByRole("textbox", { name: /Nombre del proyecto nuevo/ }) as HTMLInputElement;
  const crear = () => fireEvent.click(screen.getByRole("button", { name: /^Crear proyecto$/ }));

  it("un carácter de control → error en el campo y no se pide nada", async () => {
    const api = montar();
    fireEvent.change(campo(), { target: { value: "Tienda\u0007" } });
    crear();
    await waitFor(() => expect(campo().getAttribute("aria-invalid")).toBe("true"));
    expect(api.createProject).not.toHaveBeenCalled();
  });

  it("101 puntos de código → error en el campo y no se pide nada", async () => {
    const api = montar();
    fireEvent.change(campo(), { target: { value: "a".repeat(101) } });
    crear();
    await waitFor(() => expect(campo().getAttribute("aria-invalid")).toBe("true"));
    expect(api.createProject).not.toHaveBeenCalled();
  });

  it("100 puntos de código astrales (200 unidades UTF-16) caben: maxlength coherente y sí se pide", async () => {
    const api = montar();
    const nombre = "𝒜".repeat(100);
    // maxlength cuenta unidades UTF-16: para admitir 100 puntos de código astrales tiene que ser ≥ 200 (o no estar)
    const ml = campo().maxLength;
    expect(ml === -1 || ml >= 200).toBe(true);
    fireEvent.change(campo(), { target: { value: nombre } });
    crear();
    await waitFor(() => expect(api.createProject).toHaveBeenCalledTimes(1));
    expect(api.createProject).toHaveBeenCalledWith(nombre);
  });

  it("solo espacios → no se pide nada", async () => {
    const api = montar();
    fireEvent.change(campo(), { target: { value: "    " } });
    crear();
    await new Promise((r) => setTimeout(r, 10));
    expect(api.createProject).not.toHaveBeenCalled();
  });
});

describe("auditoría · errores de gestión (§3.1)", () => {
  it.skip("404 al borrar (decidido: un 404 al borrar es éxito, ver h1-web-e1-correcciones.md) → «Ese proyecto ya no existe. El tablero se actualizó.»", async () => {
    const api = apiFalsa({ deleteProject: vi.fn(async () => errorHttp(404, "not_found", "No existe.")), board: vi.fn(async () => ({ ok: false, error: { kind: "abortado" } })) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getAllByRole("button", { name: /Borrar.*Riego Fino/ })[0]!);
    await user.click(within(dialogoAbierto()).getByRole("button", { name: /Borrar.*Riego Fino/ }));
    await waitFor(() => {
      const enDom = norm(document.body.textContent).includes("Ese proyecto ya no existe. El tablero se actualizó.");
      const enAlmacen = despachar.mock.calls.some(([a]) => norm((a as { texto?: string }).texto).includes("Ese proyecto ya no existe"));
      expect(enDom || enAlmacen).toBe(true);
    });
  });

  it("404 al rotar → el aviso de §3.1 y ningún token", async () => {
    const api = apiFalsa({ rotateToken: vi.fn(async () => errorHttp(404, "not_found", "No existe.")), board: vi.fn(async () => ({ ok: false, error: { kind: "abortado" } })) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getAllByRole("button", { name: /Rotar.*Riego Fino/ })[0]!);
    await user.click(within(dialogoAbierto()).getByRole("button", { name: /^Rotar token$/ }));
    await waitFor(() => {
      const enDom = norm(document.body.textContent).includes("Ese proyecto ya no existe. El tablero se actualizó.");
      const enAlmacen = despachar.mock.calls.some(([a]) => norm((a as { texto?: string }).texto).includes("Ese proyecto ya no existe"));
      expect(enDom || enAlmacen).toBe(true);
    });
    expect(document.body.textContent).not.toMatch(REGEX_TOKEN);
  });

  it("500 al borrar → no despacha proyecto_borrado", async () => {
    const api = apiFalsa({ deleteProject: vi.fn(async () => errorHttp(500, "internal", "x")) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getAllByRole("button", { name: /Borrar.*Riego Fino/ })[0]!);
    await user.click(within(dialogoAbierto()).getByRole("button", { name: /Borrar.*Riego Fino/ }));
    await waitFor(() => expect(api.deleteProject).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    expect(despachar).not.toHaveBeenCalledWith({ t: "proyecto_borrado", id: ID.riego });
  });

  it("500 al rotar → ningún token en el DOM ni token_rotado", async () => {
    const api = apiFalsa({ rotateToken: vi.fn(async () => errorHttp(500, "internal", "x")) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getAllByRole("button", { name: /Rotar.*Riego Fino/ })[0]!);
    await user.click(within(dialogoAbierto()).getByRole("button", { name: /^Rotar token$/ }));
    await waitFor(() => expect(api.rotateToken).toHaveBeenCalled());
    await new Promise((r) => setTimeout(r, 10));
    expect(despachar).not.toHaveBeenCalledWith(expect.objectContaining({ t: "token_rotado" }));
    expect(document.body.textContent).not.toMatch(REGEX_TOKEN);
  });

  it("doble clic en «Crear proyecto» → una sola petición", async () => {
    let resolver!: (v: unknown) => void;
    const api = apiFalsa({ createProject: vi.fn(() => new Promise((r) => (resolver = r))) });
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={vi.fn()} />);
    fireEvent.change(screen.getByRole("textbox", { name: /Nombre del proyecto nuevo/ }), { target: { value: "Proyecto de ejemplo" } });
    const b = screen.getByRole("button", { name: /^Crear proyecto$/ });
    fireEvent.click(b);
    fireEvent.click(b);
    await new Promise((r) => setTimeout(r, 10));
    expect(api.createProject).toHaveBeenCalledTimes(1);
    resolver(errorHttp(500, null, null));
  });
});
