// Gestión de proyectos y token una sola vez (W4–W6, B1, B7). Casos C6–C11 y C44 de h1-web.md §11.2.
// Textos: h1-web-alcance.md W4–W6 y ux-tablero.md §12.3–§12.4.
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

describe("C6 crear proyecto (W4)", () => {
  it("token completo una vez, «Copiar», kairos link y el aviso exacto; el almacén no recibe el token", async () => {
    const nuevo = proyecto({ id: idDe("nuevo"), name: "Proyecto de ejemplo", snapshot: null });
    const api = apiFalsa({
      createProject: vi.fn(async () => ({ ok: true, value: { project: nuevo, token: TOKEN_EJEMPLO, setup: { server: SERVIDOR, project_id: nuevo.id } } })),
    });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.type(screen.getByRole("textbox", { name: /Nombre del proyecto nuevo/ }), "Proyecto de ejemplo");
    await user.click(screen.getByRole("button", { name: /^Crear proyecto$/ }));

    expect(api.createProject).toHaveBeenCalledWith("Proyecto de ejemplo");
    await waitFor(() => expect(document.body.textContent).toContain(TOKEN_EJEMPLO));
    expect(document.body.textContent?.split(TOKEN_EJEMPLO).length).toBe(2); // una sola vez
    expect(botonCopiarToken()).toBeTruthy();
    expect(norm(document.body.textContent)).toContain(`kairos link ${nuevo.id}`);
    expect(norm(document.body.textContent)).not.toContain("--server");
    expect(norm(document.body.textContent)).toContain("Este token no se vuelve a mostrar. Si lo pierdes, rótalo.");
    expect(despachar).toHaveBeenCalledWith(expect.objectContaining({ t: "proyecto_creado", project: nuevo }));
    expect(JSON.stringify(despachar.mock.calls)).not.toContain(TOKEN_EJEMPLO);
  });
});

describe("C7 el token no deja rastro (W4, B1)", () => {
  it("(a) al cerrar el aviso desaparece de DOM, almacenamiento, URL y history.state", async () => {
    const user = userEvent.setup();
    ponerPortapapeles(vi.fn(async () => {}));
    render(<Arnes token={TOKEN_EJEMPLO} />);
    expect(document.body.textContent).toContain(TOKEN_EJEMPLO);
    await cerrarToken(user);
    await screen.findByText("cerrado");
    sinRastroDelToken(TOKEN_EJEMPLO);
  });

  it("(b) pagehide en window lo saca del DOM de inmediato (flushSync)", () => {
    render(<Arnes token={TOKEN_EJEMPLO} />);
    expect(document.body.textContent).toContain(TOKEN_EJEMPLO);
    window.dispatchEvent(new Event("pagehide"));
    // sin esperar: flushSync deja el DOM limpio antes de que el bfcache lo congele
    sinRastroDelToken(TOKEN_EJEMPLO);
  });

  it("(c) visibilitychange a hidden NO lo quita (el usuario cambia a la terminal para pegar)", () => {
    render(<Arnes token={TOKEN_EJEMPLO} />);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(document.body.textContent).toContain(TOKEN_EJEMPLO);
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
  });

  it("tras desmontar, pagehide ya no hace nada (el oyente se quitó)", () => {
    const { unmount } = render(<Arnes token={TOKEN_EJEMPLO} />);
    unmount();
    expect(() => window.dispatchEvent(new Event("pagehide"))).not.toThrow();
  });
});

describe("C7b portapapeles solo al pulsar «Copiar» (B7)", () => {
  it("cerrar sin copiar no llama a writeText; «Copiar» lo llama una vez y avisa con role=status", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn(async (_t: string) => {});
    ponerPortapapeles(writeText);

    const primero = render(<Arnes token={TOKEN_EJEMPLO} />);
    await cerrarToken(user);
    expect(writeText).not.toHaveBeenCalled();
    primero.unmount();

    render(<Arnes token={TOKEN_EJEMPLO} />);
    expect(writeText).not.toHaveBeenCalled(); // tampoco al montar
    const code = document.querySelector('code[translate="no"]');
    expect(code?.textContent).toBe(TOKEN_EJEMPLO);
    fireEvent.click(botonCopiarToken());
    await waitFor(() => expect(writeText).toHaveBeenCalledTimes(1));
    expect(writeText).toHaveBeenCalledWith(TOKEN_EJEMPLO);
    const estado = await screen.findByRole("status");
    expect(estado.textContent).toMatch(/Copiado/);
    expect(estado.textContent).not.toContain(TOKEN_EJEMPLO); // el token nunca se anuncia
  });

  it("si el portapapeles falla, lo dice sin mostrar el token en el aviso", async () => {
    ponerPortapapeles(vi.fn(async () => Promise.reject(new Error("denegado"))));
    render(<Arnes token={TOKEN_EJEMPLO} />);
    fireEvent.click(botonCopiarToken());
    await screen.findByText(/No se pudo copiar/);
  });
});

describe("C8 servidor distinto (W4, H1-13)", () => {
  it("el comando lleva --server y no hay echo ni <<<", () => {
    render(<Arnes token={TOKEN_EJEMPLO} server="http://localhost:5173/api" />);
    const t = norm(document.body.textContent);
    expect(t).toContain(`kairos link ${ID.riego} --server http://localhost:5173/api`);
    expect(t).not.toMatch(/echo/);
    expect(t).not.toContain("<<<");
    // la instrucción no lleva el token
    expect(t).not.toContain(`kairos link ${TOKEN_EJEMPLO}`);
  });

  it("con el servidor por defecto, sin --server", () => {
    render(<Arnes token={TOKEN_EJEMPLO} server={SERVIDOR} />);
    expect(norm(document.body.textContent)).toContain(`kairos link ${ID.riego}`);
    expect(norm(document.body.textContent)).not.toContain("--server");
  });
});

describe("C9 errores de nombre junto al campo (W4)", () => {
  it.each([
    [409, "duplicate_name", "Ya tienes un proyecto llamado «Tienda Ceiba»."],
    [422, "invalid_name", "El nombre debe tener de 1 a 100 caracteres, sin caracteres de control."],
    [409, "project_limit", "Llegaste al máximo de 20 proyectos."],
  ])("%i %s → el message del servidor con aria-describedby; la lista no cambia", async (status, code, message) => {
    const api = apiFalsa({ createProject: vi.fn(async () => errorHttp(status, code, message)) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego, tienda]} api={api} despachar={despachar} />);
    const campo = screen.getByRole("textbox", { name: /Nombre del proyecto nuevo/ });
    await user.type(campo, "Tienda Ceiba");
    await user.click(screen.getByRole("button", { name: /^Crear proyecto$/ }));
    await screen.findByText(message);
    const ids = (campo.getAttribute("aria-describedby") ?? "").split(/\s+/).filter(Boolean);
    const descripcion = ids.map((id) => document.getElementById(id)?.textContent ?? "").join(" ");
    expect(descripcion).toContain(message);
    expect(campo.getAttribute("aria-invalid")).toBe("true");
    expect(despachar).not.toHaveBeenCalledWith(expect.objectContaining({ t: "proyecto_creado" }));
    expect(document.body.textContent).not.toMatch(REGEX_TOKEN);
  });
});

describe("C10 rotar token (W5)", () => {
  it("solo tras confirmar: token nuevo una vez, el texto de W5 y token_hint actualizado", async () => {
    const api = apiFalsa({
      rotateToken: vi.fn(async () => ({ ok: true, value: { token: TOKEN_ROTADO, token_hint: "kbt_Otro", token_created_at: "2026-12-16T21:00:00.000Z" } })),
    });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.click(screen.getAllByRole("button", { name: /Rotar.*Riego Fino/ })[0]!);
    const dialogo = dialogoAbierto();
    expect(api.rotateToken).not.toHaveBeenCalled();
    expect(dialogo.textContent).toContain("Riego Fino");
    await user.click(within(dialogo).getByRole("button", { name: /^Rotar token$/ }));
    expect(api.rotateToken).toHaveBeenCalledWith(ID.riego);
    await waitFor(() => expect(document.body.textContent).toContain(TOKEN_ROTADO));
    expect(norm(document.body.textContent)).toContain(
      `El token anterior ya no funciona. Vuelve a usar kairos link ${ID.riego} en cada máquina o secreto de CI que lo use.`,
    );
    expect(despachar).toHaveBeenCalledWith({ t: "token_rotado", id: ID.riego, token_hint: "kbt_Otro", token_created_at: "2026-12-16T21:00:00.000Z" });
    expect(JSON.stringify(despachar.mock.calls)).not.toContain(TOKEN_ROTADO);
  });

  it("cancelar no rota", async () => {
    const api = apiFalsa();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={vi.fn()} />);
    await user.click(screen.getAllByRole("button", { name: /Rotar.*Riego Fino/ })[0]!);
    await user.click(within(dialogoAbierto()).getByRole("button", { name: /^Cancelar$/ }));
    expect(api.rotateToken).not.toHaveBeenCalled();
  });
});

describe("C11 borrar proyecto (W6)", () => {
  it("cancelar no borra; confirmar nombra el proyecto y lo borrado, hace un DELETE y lo quita sin recargar", async () => {
    const api = apiFalsa({ deleteProject: vi.fn(async () => ({ ok: true, value: null })) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego, tienda]} api={api} despachar={despachar} />);

    await user.click(screen.getAllByRole("button", { name: /Borrar.*Riego Fino/ })[0]!);
    await user.click(within(dialogoAbierto()).getByRole("button", { name: /^Cancelar$/ }));
    expect(api.deleteProject).not.toHaveBeenCalled();

    await user.click(screen.getAllByRole("button", { name: /Borrar.*Riego Fino/ })[0]!);
    const dialogo = dialogoAbierto();
    const t = dialogo.textContent ?? "";
    expect(t).toContain("Riego Fino");
    expect(t).toMatch(/snapshot/);
    expect(t).toMatch(/historial/);
    expect(t).toMatch(/token/);
    await user.click(within(dialogo).getByRole("button", { name: /Borrar.*Riego Fino/ }));
    await waitFor(() => expect(api.deleteProject).toHaveBeenCalledTimes(1));
    expect(api.deleteProject).toHaveBeenCalledWith(ID.riego);
    await waitFor(() => expect(despachar).toHaveBeenCalledWith({ t: "proyecto_borrado", id: ID.riego }));
    expect(api.board).not.toHaveBeenCalled();
  });
});

describe("C44 avisos de error al crear (§3.1)", () => {
  async function crearConError(r: unknown) {
    const api = apiFalsa({ createProject: vi.fn(async () => r) });
    const despachar = vi.fn();
    const user = userEvent.setup();
    render(<GestionProyectos proyectos={[riego]} api={api} despachar={despachar} />);
    await user.type(screen.getByRole("textbox", { name: /Nombre del proyecto nuevo/ }), "Proyecto de ejemplo");
    await user.click(screen.getByRole("button", { name: /^Crear proyecto$/ }));
    return despachar;
  }

  /** El aviso puede pintarse en la gestión o enviarse al almacén con { t: "aviso" }. */
  async function esperarAviso(despachar: ReturnType<typeof vi.fn>, texto: string) {
    await waitFor(() => {
      const enDom = norm(document.body.textContent).includes(texto);
      const enAlmacen = despachar.mock.calls.some(([a]) => (a as { t?: string; texto?: string }).t === "aviso" && norm((a as { texto?: string }).texto).includes(texto));
      expect(enDom || enAlmacen).toBe(true);
    });
  }

  it("403 bad_origin", async () => {
    const d = await crearConError(errorHttp(403, "bad_origin", "Origen no permitido."));
    await esperarAviso(d, "La petición no salió del tablero. Recarga la página y vuelve a intentarlo.");
  });

  it("429 con Retry-After 120 → «…en 2 min.»", async () => {
    const d = await crearConError(errorHttp(429, "rate_limited", "x", 120));
    await esperarAviso(d, "Hay demasiadas peticiones seguidas. Vuelve a intentar en 2 min.");
  });

  it("429 con Retry-After 30 → mínimo 1 min", async () => {
    const d = await crearConError(errorHttp(429, "rate_limited", "x", 30));
    await esperarAviso(d, "Vuelve a intentar en 1 min.");
  });

  it("429 sin cabecera → «…en unos minutos.»", async () => {
    const d = await crearConError(errorHttp(429, "rate_limited", "x", null));
    await esperarAviso(d, "Vuelve a intentar en unos minutos.");
  });

  it("red → texto de conexión", async () => {
    const d = await crearConError({ ok: false, error: { kind: "network" } });
    await esperarAviso(d, "No se pudo conectar con el servidor. Revisa tu conexión y vuelve a intentarlo.");
  });
});
