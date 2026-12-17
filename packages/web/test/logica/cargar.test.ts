// L48, L49 y L53: carga del board y de los historiales (h1-web.md §4.2, W22, M1).
import { describe, expect, it, vi } from "vitest";
import { cargarTodo } from "../../src/estado/cargar";
import { board, dia, idDe, proyecto } from "../datos/fabricas";

type Api = Parameters<typeof cargarTodo>[0];
type Accion = Parameters<Parameters<typeof cargarTodo>[1]>[0];

function veinte() {
  // 20 proyectos, 18 con snapshot (los índices 5 y 12 sin envío)
  return Array.from({ length: 20 }, (_, i) =>
    proyecto({
      id: idDe("proy" + "abcdefghijklmnopqrstuvwxyz"[i]),
      name: `Proyecto ${i + 1}`,
      ...(i === 5 || i === 12 ? { snapshot: null } : {}),
    }),
  );
}

function apiFalsa(over: Partial<Record<keyof Api, unknown>> = {}): Api {
  const ps = veinte();
  return {
    board: vi.fn(async () => ({ ok: true, value: board(ps) })),
    history: vi.fn(async (id: string) => ({ ok: true, value: { project_id: id, days: [dia("2026-12-01", 1)] } })),
    createProject: vi.fn(),
    renameProject: vi.fn(),
    deleteProject: vi.fn(),
    rotateToken: vi.fn(),
    logout: vi.fn(),
    ...over,
  } as unknown as Api;
}

describe("L48 número de peticiones por apertura", () => {
  it("20 proyectos (18 con snapshot) → 1 board + 18 historiales; nunca más de 21", async () => {
    const api = apiFalsa();
    const despachadas: Accion[] = [];
    await cargarTodo(api, (a) => despachadas.push(a), new AbortController().signal);
    expect(api.board).toHaveBeenCalledTimes(1);
    expect(api.history).toHaveBeenCalledTimes(18);
    const total = (api.board as ReturnType<typeof vi.fn>).mock.calls.length + (api.history as ReturnType<typeof vi.fn>).mock.calls.length;
    expect(total).toBeLessThanOrEqual(21);
    // solo los que tienen snapshot
    const pedidos = (api.history as ReturnType<typeof vi.fn>).mock.calls.map((c) => c[0]);
    expect(pedidos).not.toContain(idDe("proyf"));
    expect(pedidos).not.toContain(idDe("proym"));
    // el board se despacha antes que cualquier historia
    expect(despachadas[0]?.t).toBe("board_ok");
    expect(despachadas.filter((a) => a.t === "historia_ok")).toHaveLength(18);
  });

  it("el board con error no pide historiales", async () => {
    const api = apiFalsa({ board: vi.fn(async () => ({ ok: false, error: { kind: "http", status: 500, code: "internal", message: "x", retryAfterSeconds: null } })) });
    const despachadas: Accion[] = [];
    await cargarTodo(api, (a) => despachadas.push(a), new AbortController().signal);
    expect(api.history).not.toHaveBeenCalled();
    expect(despachadas.map((a) => a.t)).toEqual(["board_error"]);
  });
});

describe("L49 un historial que falla", () => {
  it("historia_error solo para ese; el board intacto", async () => {
    const malo = idDe("proyc");
    const api = apiFalsa({
      history: vi.fn(async (id: string) =>
        id === malo
          ? { ok: false, error: { kind: "network" } }
          : { ok: true, value: { project_id: id, days: [dia("2026-12-01", 1)] } },
      ),
    });
    const despachadas: Accion[] = [];
    await cargarTodo(api, (a) => despachadas.push(a), new AbortController().signal);
    const errores = despachadas.filter((a) => a.t === "historia_error");
    expect(errores).toEqual([{ t: "historia_error", id: malo }]);
    expect(despachadas.filter((a) => a.t === "historia_ok")).toHaveLength(17);
    expect(despachadas.filter((a) => a.t === "board_ok")).toHaveLength(1);
    expect(despachadas.some((a) => a.t === "board_error")).toBe(false);
  });

  it("un historial que lanza (promesa rechazada) también da historia_error solo para ese", async () => {
    const malo = idDe("proyd");
    const api = apiFalsa({
      history: vi.fn(async (id: string) => {
        if (id === malo) throw new Error("explota");
        return { ok: true, value: { project_id: id, days: [] } };
      }),
    });
    const despachadas: Accion[] = [];
    await cargarTodo(api, (a) => despachadas.push(a), new AbortController().signal);
    expect(despachadas.filter((a) => a.t === "historia_error")).toEqual([{ t: "historia_error", id: malo }]);
  });
});

describe("L53 abortar mientras el board está pendiente (M1)", () => {
  it("no despacha nada después de abortar, aunque el board se resuelva después", async () => {
    let resolver!: (v: unknown) => void;
    const pendiente = new Promise((r) => (resolver = r));
    const api = apiFalsa({ board: vi.fn(() => pendiente) });
    const ctrl = new AbortController();
    const despachadas: Accion[] = [];
    const carga = cargarTodo(api, (a) => despachadas.push(a), ctrl.signal);
    ctrl.abort();
    resolver({ ok: true, value: board(veinte()) });
    await carga;
    expect(despachadas).toEqual([]);
    expect(api.history).not.toHaveBeenCalled();
  });

  it("el signal llega a la llamada del board", async () => {
    const api = apiFalsa();
    const ctrl = new AbortController();
    await cargarTodo(api, () => {}, ctrl.signal);
    const opciones = (api.board as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { signal?: AbortSignal } | undefined;
    expect(opciones?.signal).toBeInstanceOf(AbortSignal);
    ctrl.abort();
    expect(opciones!.signal!.aborted).toBe(true);
  });

  it("si el cliente devuelve «abortado», no se reporta como network ni como error", async () => {
    const ctrl = new AbortController();
    const api = apiFalsa({
      board: vi.fn(async () => {
        ctrl.abort();
        return { ok: false, error: { kind: "abortado" } };
      }),
    });
    const despachadas: Accion[] = [];
    await cargarTodo(api, (a) => despachadas.push(a), ctrl.signal);
    expect(despachadas).toEqual([]);
  });

  it("abortar con historiales en vuelo → no se despachan las historias tardías", async () => {
    const resolvers: ((v: unknown) => void)[] = [];
    const api = apiFalsa({ history: vi.fn(() => new Promise((r) => resolvers.push(r))) });
    const ctrl = new AbortController();
    const despachadas: Accion[] = [];
    const carga = cargarTodo(api, (a) => despachadas.push(a), ctrl.signal);
    await vi.waitFor(() => expect(resolvers.length).toBe(18));
    ctrl.abort();
    for (const r of resolvers) r({ ok: true, value: { project_id: "x", days: [] } });
    await carga;
    expect(despachadas.map((a) => a.t)).toEqual(["board_ok"]);
  });
});
