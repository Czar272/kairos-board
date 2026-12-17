// Auditoría de la web H1/E1: casos de borde derivados del diseño (h1-web.md §3–§5, decisiones y alcance W1–W25).
// Los esperados se calculan a mano desde el diseño; nunca desde src/.
// TZ = America/Guatemala (UTC−6, sin horario de verano).
import { describe, expect, it } from "vitest";
import { diaLocalDeInstante, diasEntre, sumarDias } from "../../src/logica/fechas";
import { edadDias, frescura } from "../../src/logica/frescura";
import { diasQuieto, contextoNota } from "../../src/logica/quietud";
import { esRiesgoAnticipado, riesgoDeFila } from "../../src/logica/riesgo";
import { planificar } from "../../src/logica/urgencia";
import { resumir } from "../../src/logica/resumen";
import { coloresPorDefecto, resolverColores } from "../../src/logica/colores";
import { formatoPeso, monograma, haceDias, tituloFecha } from "../../src/logica/formato";
import { saludo } from "../../src/logica/saludo";
import { safeHref, safeNextCliente } from "../../src/logica/seguridad";
import { leerPrefs, normalizarNombre } from "../../src/prefs/prefs";
import { crearClienteApi, isBoard } from "../../src/api/cliente";
import { resolverRuta } from "../../src/enrutador";
import { loginErrorTexto, textoErrorApi } from "../../src/textos";
import { esMensajeSalida } from "../../src/estado/salir";
import { board, dia, HOY, hito, idDe, pista, proyecto, snapshot } from "../datos/fabricas";
import { StorageEnMemoria } from "../datos/falsos";

const GENERICO_LOGIN = loginErrorTexto("codigo_que_no_existe");

describe("auditoría · fechas y frescura en cambios de mes y año (W11, §5.5)", () => {
  it("23:59 local del 31 dic (05:59Z del 1 ene) y hoy 8 ene → edad 8, aging", () => {
    // 2027-01-01T05:59Z − 6 h = 2026-12-31 23:59 local; del 31 dic al 8 ene = 8 días
    expect(diaLocalDeInstante("2027-01-01T05:59:00.000Z")).toBe("2026-12-31");
    const e = edadDias("2027-01-01T05:59:00.000Z", "2027-01-08");
    expect(e).toBe(8);
    expect(frescura(e, false)).toBe("aging");
  });

  it("06:00Z del 1 ene ya es el 1 local → edad 7, fresh", () => {
    const e = edadDias("2027-01-01T06:00:00.000Z", "2027-01-08");
    expect(e).toBe(7);
    expect(frescura(e, false)).toBe("fresh");
  });

  it("14 → aging y 15 → old cruzando el año", () => {
    // 2026-12-25 12:00 local → 2027-01-08 = 14; → 2027-01-09 = 15
    expect(frescura(edadDias("2026-12-25T18:00:00.000Z", "2027-01-08"), false)).toBe("aging");
    expect(frescura(edadDias("2026-12-25T18:00:00.000Z", "2027-01-09"), false)).toBe("old");
  });

  it("un instante con desfase distinto de Z se convierte al día local", () => {
    // 2026-12-16T01:00+09:00 = 2026-12-15T16:00Z = 10:00 del 15 en UTC−6
    expect(diaLocalDeInstante("2026-12-16T01:00:00+09:00")).toBe("2026-12-15");
  });

  it("inactivo siempre old, aunque el dato sea de hoy", () => {
    expect(frescura(0, true)).toBe("old");
  });

  it("diasEntre y sumarDias atraviesan el 29 de febrero", () => {
    expect(diasEntre("2028-02-28", "2028-03-01")).toBe(2);
    expect(diasEntre("2027-02-28", "2027-03-01")).toBe(1);
    expect(sumarDias("2028-02-29", 365)).toBe("2029-02-28");
  });

  it("título del último día del año", () => {
    expect(tituloFecha("2026-12-31")).toBe("Jueves 31 de diciembre");
  });

  it("haceDias con valores negativos → «hoy» (≤ 0)", () => {
    expect(haceDias(-3)).toBe("hoy");
  });
});

describe("auditoría · quietud con cambio de año y bisiesto (W15, §5.7)", () => {
  it("último avance 22 dic; hoy 31 dic → 9; hoy 1 ene → 10", () => {
    const d = [dia("2026-12-01", 1), dia("2026-12-22", 2)];
    expect(diasQuieto(d, "2026-12-31")).toBe(9);
    expect(diasQuieto(d, "2027-01-01")).toBe(10);
  });

  it("21 feb → 1 mar: 9 días en bisiesto (2028), 8 en no bisiesto (2027)", () => {
    expect(diasQuieto([dia("2028-02-20", 1), dia("2028-02-21", 2)], "2028-03-01")).toBe(9);
    expect(diasQuieto([dia("2027-02-20", 1), dia("2027-02-21", 2)], "2027-03-01")).toBe(8);
  });

  it("contextoNota: dato de 7 días → la siguiente tarea; de 8 días → el dato viejo (> 7)", () => {
    const mk = (n: number) =>
      planificar(
        [
          proyecto({
            id: idDe("quieto"),
            name: "Quieto",
            last_seen_at: new Date(Date.UTC(2026, 11, 16, 18) - n * 86_400_000).toISOString(),
            snapshot: snapshot({ tracks: [pista({ task: "Pulir la portada" })] }),
          }),
        ],
        HOY,
      ).activos[0]!;
    expect(contextoNota(mk(7)) ?? "").toContain("Pulir la portada");
    const viejo = contextoNota(mk(8)) ?? "";
    expect(viejo).not.toContain("Pulir la portada");
    expect(viejo).toMatch(/8 días/);
  });
});

describe("auditoría · riesgo anticipado en el borde de 14 días (W18, §5.6)", () => {
  const firme = (fecha: string, extra: Partial<Parameters<typeof hito>[0]> = {}) =>
    hito({ fecha, firm: true, percent: 30, status: "on_time", ...extra });

  it("15 feb → 1 mar 2027: 14 días → sí", () => {
    // 2027 no es bisiesto: 13 días de febrero (16..28) + 1 = 14
    expect(esRiesgoAnticipado(firme("2027-03-01"), "2027-02-15")).toBe(true);
  });

  it("15 feb → 1 mar 2028: 15 días (bisiesto) → no", () => {
    expect(esRiesgoAnticipado(firme("2028-03-01"), "2028-02-15")).toBe(false);
  });

  it("vence hoy (0 días) → sí; vence ayer → no", () => {
    expect(esRiesgoAnticipado(firme(HOY), HOY)).toBe(true);
    expect(esRiesgoAnticipado(firme("2026-12-15"), HOY)).toBe(false);
  });

  it("usa la fecha del navegador, no snapshot.today", () => {
    // el snapshot de fábrica es del 15 dic; con hoy 2026-12-16, 2026-12-30 está a 14 días
    expect(esRiesgoAnticipado(firme("2026-12-30"), HOY)).toBe(true);
    expect(esRiesgoAnticipado(firme("2026-12-31"), HOY)).toBe(false);
  });

  it("una pista pausada dentro de un proyecto activo no aporta riesgo", () => {
    const p = proyecto({
      id: idDe("mix"),
      snapshot: snapshot({
        tracks: [
          pista({ name: "Web", milestones: [hito({ fecha: "2027-02-01" })] }),
          pista({ name: "Pagos", status: "paused", milestones: [firme("2026-12-20")] }),
        ],
      }),
    });
    const f = planificar([p], HOY).activos[0]!;
    expect(riesgoDeFila(f, HOY)).toBeNull();
  });
});

describe("auditoría · urgencia (C13, §5.3)", () => {
  it("la primera fecha es on_time y una posterior at_risk → grupo 2 (manda la primera), salud risk", () => {
    const p = proyecto({
      id: idDe("raro"),
      snapshot: snapshot({
        tracks: [
          pista({
            milestones: [
              hito({ id: "H0", fecha: "2026-12-20", status: "on_time" }),
              hito({ id: "H1", fecha: "2026-12-25", status: "at_risk" }),
            ],
          }),
        ],
      }),
    });
    const f = planificar([p], HOY).activos[0]!;
    expect(f.grupo).toBe(2);
    expect(f.motivo).toMatchObject({ k: "upcoming", hito: "H0", dleft: 4 });
    expect(f.salud).toBe("risk");
  });

  it("empate en grupo 0 con los mismos días de retraso → orden del board", () => {
    const mk = (n: string) =>
      proyecto({ id: idDe(n), name: n, snapshot: snapshot({ tracks: [pista({ milestones: [hito({ fecha: "2026-12-10", status: "overdue" })] })] }) });
    const ids = ["zeta", "alfa", "beta"].map((n) => mk(n));
    expect(planificar(ids, HOY).activos.map((f) => f.proyecto.id)).toEqual(ids.map((p) => p.id));
  });

  it("empate en grupo 1 con el mismo dleft → orden del board", () => {
    const mk = (n: string) =>
      proyecto({ id: idDe(n), name: n, snapshot: snapshot({ tracks: [pista({ milestones: [hito({ fecha: "2026-12-20", status: "at_risk" })] })] }) });
    const ps = ["uno", "dos", "tres"].map(mk);
    const r = planificar(ps, HOY).activos;
    expect(r.map((f) => f.grupo)).toEqual([1, 1, 1]);
    expect(r.map((f) => f.proyecto.id)).toEqual(ps.map((p) => p.id));
  });

  it("20 proyectos idénticos: orden estable = orden del board", () => {
    const ps = Array.from({ length: 20 }, (_, i) =>
      proyecto({ id: idDe("p" + "abcdefghijklmnopqrst"[i]), name: `Proyecto ${i + 1}`, snapshot: snapshot({ tracks: [pista({ milestones: [hito()] })] }) }),
    );
    expect(planificar(ps, HOY).activos.map((f) => f.proyecto.id)).toEqual(ps.map((p) => p.id));
  });

  it("percent null en el proyecto no rompe planificar ni se recalcula", () => {
    const p = proyecto({ id: idDe("nulo"), snapshot: snapshot({ percent: null, weight_total: 0, tracks: [pista({ percent: null, milestones: [hito({ percent: null, weight_total: 0 })] })] }) });
    const f = planificar([p], HOY).activos[0]!;
    expect(f.proyecto.snapshot.project.percent).toBeNull();
  });
});

describe("auditoría · mini resumen: próxima fecha firme (§5.8)", () => {
  it("ignora la firme de una pista pausada y la firme vencida; cuenta la que vence hoy", () => {
    const p = proyecto({
      id: idDe("res"),
      name: "Resumen Uno",
      snapshot: snapshot({
        tracks: [
          pista({
            name: "Web",
            milestones: [
              hito({ id: "H0", fecha: "2026-12-10", firm: true, status: "overdue" }),
              hito({ id: "H1", fecha: HOY, firm: true, status: "on_time" }),
            ],
          }),
          pista({ name: "Pagos", status: "paused", milestones: [hito({ id: "H2", fecha: "2026-12-01", firm: true })] }),
        ],
      }),
    });
    const r = resumir(planificar([p], HOY), {}, HOY);
    expect(r.proximaFirme).toEqual({ fecha: HOY, proyecto: "Resumen Uno" });
  });

  it("(decisión 14) un historial de un solo día dentro de la semana no cuenta como avance", () => {
    const p = proyecto({ id: idDe("nuevo"), name: "Nuevo", snapshot: snapshot() });
    const r = resumir(planificar([p], HOY), { [p.id]: { estado: "lista", days: [dia(HOY, 5)] } }, HOY);
    expect(r.avanceSemana).toEqual([]);
  });
});

describe("auditoría · colores con 20 proyectos y prefs corruptas (W16, §5.9, B9)", () => {
  const ids = Array.from({ length: 20 }, (_, i) => idDe("c" + "abcdefghijklmnopqrst"[i] + "x"));

  it("con 20 ids, cada bloque de 8 en orden del board no repite color", () => {
    const c = coloresPorDefecto(ids);
    for (const bloque of [ids.slice(0, 8), ids.slice(8, 16), ids.slice(16)]) {
      const vals = bloque.map((id) => c[id]);
      expect(new Set(vals).size).toBe(bloque.length);
      for (const v of vals) expect(v).toBeGreaterThanOrEqual(1);
    }
  });

  it.each([["3"], [0], [9], [1.5], [Number.NaN], [true], [null], ["1); background: red"], [-1]])("elegido %j → el por defecto", (malo) => {
    const def = coloresPorDefecto(ids.slice(0, 4));
    const r = resolverColores(ids.slice(0, 4), { [ids[0]!]: malo } as never);
    expect(r[ids[0]!]).toBe(def[ids[0]!]);
  });
});

describe("auditoría · preferencias corruptas (§4.5, decisión 13, decisión 6)", () => {
  const conPrefs = (v: string) => {
    const s = new StorageEnMemoria();
    s.setItem("kairos.prefs.v1", v);
    return s;
  };

  it.each(["null", "[]", '"texto"', "42", "true", "{"])("%s → {v:1, login}", (crudo) => {
    expect(leerPrefs(conPrefs(crudo), "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });

  it("colores como lista o notasVistas como texto no llegan; el nombre válido sí", () => {
    const p = leerPrefs(conPrefs(JSON.stringify({ v: 1, login: "ana-dev", nombre: "Ana", colores: [1, 2], notasVistas: "p_x:2026-12-01" })), "ana-dev");
    expect(p.nombre).toBe("Ana");
    expect(Array.isArray(p.colores)).toBe(false);
    expect(typeof p.notasVistas === "string").toBe(false);
  });

  it("notasVistas con elementos que no son texto → solo los textos", () => {
    const p = leerPrefs(conPrefs(JSON.stringify({ v: 1, login: "ana-dev", notasVistas: ["p_a:2026-12-01", 3, null, { x: 1 }] })), "ana-dev");
    expect(p.notasVistas ?? []).toEqual(["p_a:2026-12-01"]);
  });

  it("(decisión 6) un nombre guardado con carácter de control no llega", () => {
    const p = leerPrefs(conPrefs(JSON.stringify({ v: 1, login: "ana-dev", nombre: "An\u0007a" })), "ana-dev");
    expect(p.nombre).toBeUndefined();
  });

  it("(decisión 6) normalizarNombre rechaza (null) un nombre con control en lugar de quitarlo en silencio", () => {
    expect(normalizarNombre("An\u0007a")).toBeNull();
  });

  it.each([["DEL", "Ana\u007f"], ["NEL (C1)", "Ana\u0085"], ["APC (C1)", "Ana\u009f"]])("normalizarNombre con %s (Cc) → null", (_n, raw) => {
    expect(normalizarNombre(raw)).toBeNull();
  });

  it("si getItem lanza (almacenamiento bloqueado), leerPrefs devuelve lo predeterminado", () => {
    const s = new StorageEnMemoria();
    s.getItem = () => {
      throw new DOMException("bloqueado", "SecurityError");
    };
    expect(leerPrefs(s, "ana-dev")).toEqual({ v: 1, login: "ana-dev" });
  });
});

describe("auditoría · rutas y navegación segura (§4.7, §5.12, h1-api §3.5)", () => {
  it.each([
    "/proyecto/p_abcdefghijklmnop//",
    "/proyecto/p_abcdefghijklmno1", // 1 no está en base32 [a-z2-7]
    "/proyecto/p_abcdefghijklmnopq", // 17 caracteres
    "/proyecto/p_abcdefghijklmno", // 15 caracteres
    "/proyecto/p_abcdefghijklmnop/extra",
    "//",
    "/proyecto//p_abcdefghijklmnop",
  ])("%s → no_encontrada", (p) => {
    expect(resolverRuta(p).nombre).toBe("no_encontrada");
  });

  it.each(["/a\u007f", "/a\u0085", "/a b", "/a b"])("safeNextCliente(%j) → / (control o espacio)", (p) => {
    expect(safeNextCliente(p)).toBe("/");
  });

  it.each(["/a\u007f", "/a\u0085", "/a b"])("safeHref(%j) → null", (p) => {
    expect(safeHref(p)).toBeNull();
  });
});

describe("auditoría · errores de login (§3.2, decisión 1)", () => {
  it.each(["constructor", "__proto__", "toString", "hasOwnProperty", "valueOf", "GITHUB_DENIED", " github_denied", ""])(
    "%j → el texto genérico",
    (raw) => {
      expect(loginErrorTexto(raw)).toBe(GENERICO_LOGIN);
    },
  );

  it("el genérico es «No se pudo completar la entrada» (decisión 1)", () => {
    expect(GENERICO_LOGIN ?? "").toContain("No se pudo completar la entrada");
  });
});

describe("auditoría · cliente y textos de error (§3, §3.1)", () => {
  it("ids inválidos no hacen petición y dan 404 not_found", async () => {
    let llamadas = 0;
    const api = crearClienteApi({
      fetch: (async () => {
        llamadas++;
        return new Response("{}");
      }) as typeof fetch,
      onUnauthorized: () => {},
    });
    for (const id of ["../board", "p_ABCDEFGHIJKLMNOP", "p_abcdefghijklmnop/../x", "p_abcdefghijklmnop%2F", ""]) {
      const r1 = await api.history(id);
      const r2 = await api.deleteProject(id);
      const r3 = await api.rotateToken(id);
      const r4 = await api.renameProject(id, "Nuevo");
      for (const r of [r1, r2, r3, r4]) {
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.error).toMatchObject({ kind: "http", status: 404, code: "not_found" });
      }
    }
    expect(llamadas).toBe(0);
  });

  it.each([
    ["-5", null],
    ["abc", null],
    ["Wed, 21 Oct 2015 07:28:00 GMT", null],
    ["0", 0],
    ["120", 120],
  ])("Retry-After %j → retryAfterSeconds %j", async (cab, esperado) => {
    const api = crearClienteApi({
      fetch: (async () =>
        new Response(JSON.stringify({ error: { code: "rate_limited", message: "Demasiadas." } }), {
          status: 429,
          headers: { "Content-Type": "application/json", "Retry-After": cab },
        })) as typeof fetch,
      onUnauthorized: () => {},
    });
    const r = await api.board();
    expect(r.ok).toBe(false);
    if (!r.ok && r.error.kind === "http") expect(r.error.retryAfterSeconds).toBe(esperado);
  });

  const e429 = (s: number | null) => ({ kind: "http" as const, status: 429, code: "rate_limited" as const, message: null, retryAfterSeconds: s });
  it.each([
    [0, "1 min"], // ceil(0/60) = 0 → mínimo 1
    [60, "1 min"],
    [61, "2 min"],
    [3600, "60 min"],
  ])("429 con Retry-After %d → «…en %s.»", (s, n) => {
    expect(textoErrorApi(e429(s))).toContain(`en ${n}.`);
  });

  it("403 que no es bad_origin → el texto de 5xx", () => {
    const t5 = textoErrorApi({ kind: "http", status: 503, code: null, message: null, retryAfterSeconds: null });
    expect(t5).toBe("El servidor tuvo un problema. Vuelve a intentarlo en un momento.");
    expect(textoErrorApi({ kind: "http", status: 403, code: "unauthorized", message: null, retryAfterSeconds: null })).toBe(t5);
  });

  it("isBoard rechaza formas rotas", () => {
    expect(isBoard(board([proyecto()]))).toBe(true);
    expect(isBoard({ user: null, server_time: "x", projects: [] })).toBe(false);
    expect(isBoard({ user: { login: 1 }, server_time: "x", projects: [] })).toBe(false);
    expect(isBoard({ user: { login: "a" }, server_time: "x", projects: {} })).toBe(false);
    expect(isBoard({ user: { login: "a" }, server_time: "x", projects: [{ id: "p_x" }] })).toBe(false);
    expect(isBoard({ user: { login: "a" }, server_time: "x", projects: [null] })).toBe(false);
    expect(isBoard({ user: { login: "a" }, server_time: 5, projects: [] })).toBe(false);
  });
});

describe("auditoría · formato, monograma y saludo (§5.1, §5.2, §6.2)", () => {
  it.each([
    [0, "Buenos días"],
    [11, "Buenos días"],
    [12, "Buenas tardes"],
    [18, "Buenas tardes"],
    [19, "Buenas noches"],
    [23, "Buenas noches"],
  ])("hora %d → %s", (h, t) => {
    expect(saludo(h, null, "ana-dev")).toBe(`${t}, ana-dev.`);
  });

  it("formatoPeso sin agrupar miles y con máximo 2 decimales", () => {
    expect(formatoPeso(1234.5)).toBe("1234,5");
    expect(formatoPeso(1000000)).toBe("1000000");
    expect(formatoPeso(0)).toBe("0");
  });

  it.each([
    ["ñandú", "ÑA"],
    ["árbol de pan", "ÁD"],
    ["  dos   espacios  ", "DE"],
    ["𝒜lfa", "𝒜L"],
    ["x", "X"],
    ["ítem", "ÍT"],
  ])("monograma(%j) → %j", (n, m) => {
    expect(monograma(n)).toBe(m);
  });
});

describe("auditoría · mensaje del canal entre pestañas (§4.4 B2)", () => {
  it.each([[null], ["salio"], [{ t: "SALIO" }], [{ tipo: "salio" }], [[{ t: "salio" }]], [undefined], [42]])("%j no es salida", (d) => {
    expect(esMensajeSalida(d)).toBe(false);
  });
  it("{ t: \"salio\" } sí", () => {
    expect(esMensajeSalida({ t: "salio" })).toBe(true);
  });
});
