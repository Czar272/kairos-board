// L38, L39 y L51: reductor puro del almacén (h1-web.md §4.3, M1).
import { describe, expect, it } from "vitest";
import { reducir } from "../../src/estado/almacen";
import { board, dia, idDe, proyecto, TOKEN_EJEMPLO } from "../datos/fabricas";

type Estado = Parameters<typeof reducir>[0];
type Accion = Parameters<typeof reducir>[1];

const P = proyecto({ id: idDe("uno"), name: "Tienda Ceiba" });
const B = board([P]);

const dentro: Estado = {
  sesion: "dentro",
  board: B,
  copiaGuardadaEn: null,
  historias: { [P.id]: { estado: "lista", days: [dia("2026-12-01", 1)] } },
  error: null,
  aviso: null,
};

const anon: Estado = { sesion: "anon", board: null, copiaGuardadaEn: null, historias: {}, error: null, aviso: null };

describe("L38 salio y no_autorizado", () => {
  it.each([{ t: "salio" }, { t: "no_autorizado" }] as Accion[])("$t deja board null, historias vacías y sesión anon", (a) => {
    const e = reducir(dentro, a);
    expect(e.sesion).toBe("anon");
    expect(e.board).toBeNull();
    expect(e.historias).toEqual({});
  });

  it("también desde sin_red", () => {
    const e = reducir({ ...dentro, sesion: "sin_red", copiaGuardadaEn: "2026-12-16T21:04:00.000Z" }, { t: "salio" });
    expect(e).toMatchObject({ sesion: "anon", board: null, historias: {} });
  });

  it("es pura: no muta el estado anterior", () => {
    const antes = JSON.stringify(dentro);
    reducir(dentro, { t: "salio" });
    expect(JSON.stringify(dentro)).toBe(antes);
  });
});

describe("L39 proyecto_creado no guarda el token", () => {
  it("el estado serializado no contiene kbt_", () => {
    const nuevo = proyecto({ id: idDe("nuevo"), name: "Proyecto de ejemplo", snapshot: null });
    // Aunque alguien pase de más la respuesta completa, el reductor solo debe tomar `project`.
    const accion = { t: "proyecto_creado", project: nuevo, token: TOKEN_EJEMPLO } as unknown as Accion;
    const e = reducir(dentro, accion);
    expect(e.board?.projects.map((p) => p.id)).toContain(nuevo.id);
    expect(JSON.stringify(e)).not.toContain("kbt_E");
    expect(JSON.stringify(e)).not.toMatch(/kbt_[A-Za-z0-9_-]{43}/);
  });

  it("proyecto_borrado quita el proyecto y su historia", () => {
    const e = reducir(dentro, { t: "proyecto_borrado", id: P.id });
    expect(e.board?.projects).toEqual([]);
    expect(e.historias[P.id]).toBeUndefined();
  });

  it("proyecto_renombrado cambia el nombre", () => {
    const e = reducir(dentro, { t: "proyecto_renombrado", project: { ...P, name: "Tienda Ceiba 2" } });
    expect(e.board?.projects[0]?.name).toBe("Tienda Ceiba 2");
  });

  it("token_rotado actualiza la pista del token sin guardar el token", () => {
    const e = reducir(dentro, { t: "token_rotado", id: P.id, token_hint: "kbt_Zr2P", token_created_at: "2026-12-16T21:00:00.000Z" });
    expect(e.board?.projects[0]).toMatchObject({ token_hint: "kbt_Zr2P", token_created_at: "2026-12-16T21:00:00.000Z" });
  });
});

describe("L51 anon es pegajoso en el reductor (M1)", () => {
  const acciones: Accion[] = [
    { t: "board_ok", board: B },
    { t: "sin_red", board: B, guardadaEn: "2026-12-16T21:04:00.000Z" },
    { t: "historia_ok", id: P.id, days: [dia("2026-12-01", 1)] },
    { t: "historia_error", id: P.id },
    { t: "board_error", error: { kind: "network" } },
    { t: "proyecto_creado", project: P },
    { t: "proyecto_renombrado", project: P },
    { t: "proyecto_borrado", id: P.id },
    { t: "token_rotado", id: P.id, token_hint: "kbt_Zr2P", token_created_at: "2026-12-16T21:00:00.000Z" },
  ];

  it.each(acciones)("$t no cambia el estado anon", (a) => {
    const e = reducir(anon, a);
    expect(e).toEqual(anon);
    expect(e.sesion).toBe("anon");
    expect(e.board).toBeNull();
    expect(e.historias).toEqual({});
  });

  it("aviso sí cambia en anon", () => {
    const e = reducir(anon, { t: "aviso", texto: "Hola" });
    expect(e.aviso).toBe("Hola");
    expect(e.sesion).toBe("anon");
  });
});

describe("transiciones básicas", () => {
  it("comprobando + board_ok → dentro con el board", () => {
    const e = reducir({ ...anon, sesion: "comprobando" }, { t: "board_ok", board: B });
    expect(e.sesion).toBe("dentro");
    expect(e.board).toEqual(B);
  });

  it("historia_ok e historia_error guardan el estado de cada historia", () => {
    let e = reducir(dentro, { t: "historia_ok", id: P.id, days: [dia("2026-12-10", 2)] });
    expect(e.historias[P.id]).toEqual({ estado: "lista", days: [dia("2026-12-10", 2)] });
    e = reducir(e, { t: "historia_error", id: P.id });
    expect(e.historias[P.id]).toEqual({ estado: "error" });
  });
});
