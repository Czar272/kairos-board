// Ronda de correcciones de H1 antes del commit (kairos-tester, modo 1).
// Fuente de verdad: .claude/disenos/h1-revision.md (manda sobre h1-api.md). No se leyó src/ para decidir esperados.
// - R2: proyecto borrado entre la autenticación y el cupo → 401 `unauthorized`, no 429.
// - R3: `snapshot.today` a más de 2 días de la fecha UTC del servidor → se guarda como último, sin fila en project_days.
// - Decisión 1: nombre con sustituto UTF-16 suelto → 422 `invalid_name`; sin NFC; invisibles permitidos; recorte igual.
// - Decisión 8: `rate_window_start` en el futuro (reloj hacia atrás) → la ventana se reinicia; Retry-After ≤ 3600.
import { beforeEach, describe, expect, it } from "vitest";
import {
  AHORA,
  DB,
  DIA_MS,
  crearProyecto,
  crearUsuario,
  crearSesion,
  cuerpo,
  diasDe,
  entorno,
  enviar,
  errorDe,
  filaProyecto,
  limpiar,
  mutacion,
  pedir,
  snapshotS,
  usuarioConSesion,
} from "./ayuda.js";

beforeEach(async () => {
  await limpiar();
});

// --- R2 ---

describe("R2: proyecto borrado entre la autenticación y el cupo", () => {
  // Se simula la carrera de forma determinista: en cuanto la consulta que busca el proyecto por token_hash
  // (la autenticación, paso 5 de §4.5) devuelve su fila, el proyecto se borra con las sentencias de §4.3.
  // Así el cupo (paso 6) ya no encuentra el proyecto: `actual` null → 401, no 429.
  it("el cupo no encuentra el proyecto → 401 unauthorized con WWW-Authenticate: Bearer (no 429)", async () => {
    const userId = await crearUsuario(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Proyecto de ejemplo" });

    let borrado = false;
    const borrar = async () => {
      if (borrado) return;
      borrado = true;
      await DB.batch([
        DB.prepare("DELETE FROM project_days WHERE project_id = ?1").bind(P.id),
        DB.prepare("DELETE FROM projects WHERE id = ?1 AND user_id = ?2").bind(P.id, userId),
      ]);
    };
    const esLectura = (p: PropertyKey) => p === "first" || p === "all" || p === "raw" || p === "run";
    // Envuelve la sentencia de autenticación: tras leer la fila, borra el proyecto.
    const envolver = (stmt: D1PreparedStatement): D1PreparedStatement =>
      new Proxy(stmt, {
        get(destino, prop) {
          if (prop === "bind") return (...a: unknown[]) => envolver(destino.bind(...a));
          const v = Reflect.get(destino, prop, destino);
          if (esLectura(prop) && typeof v === "function") {
            return async (...a: unknown[]) => {
              const r = await (v as (...x: unknown[]) => Promise<unknown>).apply(destino, a);
              await borrar();
              return r;
            };
          }
          return typeof v === "function" ? v.bind(destino) : v;
        },
      });
    const dbConCarrera = new Proxy(DB, {
      get(destino, prop) {
        if (prop === "prepare") {
          return (sql: string) => {
            const stmt = destino.prepare(sql);
            const esAutenticacion = /token_hash/i.test(sql) && /^\s*SELECT/i.test(sql) && !borrado;
            return esAutenticacion ? envolver(stmt) : stmt;
          };
        }
        const v = Reflect.get(destino, prop, destino);
        return typeof v === "function" ? v.bind(destino) : v;
      },
    });

    const res = await pedir("/snapshots", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${P.token}`, "Kairos-Project": P.id },
      body: cuerpo(),
      envCompleto: entorno({ DB: dbConCarrera as D1Database }),
    });

    expect(borrado, "la simulación no llegó a borrar el proyecto tras la autenticación").toBe(true);
    expect(res.status).not.toBe(429);
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    expect((await errorDe(res)).code).toBe("unauthorized");
    expect(await filaProyecto(P.id)).toBeNull();
    expect(await diasDe(P.id)).toEqual([]);
  });
});

// --- R3 ---

describe("R3: historial con relojes desfasados (más de 2 días entre snapshot.today y la fecha UTC del servidor)", () => {
  /** Fecha AAAA-MM-DD a `dias` de la fecha UTC de `base`. */
  const fechaUTC = (base: Date, dias: number) => new Date(base.getTime() + dias * DIA_MS).toISOString().slice(0, 10);

  async function pushConToday(today: string, ahora: Date = AHORA) {
    const userId = await crearUsuario(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const { cookie } = await crearSesion(userId);
    const s = snapshotS();
    s.today = today;
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id, ahora });
    return { P, cookie, res };
  }

  async function snapshotDelBoard(cookie: string): Promise<{ today: string } | null> {
    const board = (await (await pedir("/board", { headers: { Cookie: cookie } })).json()) as {
      projects: { snapshot: { today: string } | null }[];
    };
    return board.projects[0]?.snapshot ?? null;
  }

  // AHORA = 2026-12-16T18:00Z → fecha UTC del servidor 2026-12-16.
  it.each([
    ["+3 días", 3],
    ["−3 días", -3],
    ["+30 días", 30],
  ])("today a %s → 201 created, el board muestra el snapshot, pero project_days no gana fila", async (_n, dias) => {
    const today = fechaUTC(AHORA, dias);
    const { P, cookie, res } = await pushConToday(today);
    // «La respuesta no cambia»: 201 created como cualquier primer envío.
    expect(res.status).toBe(201);
    expect(((await res.json()) as { status: string }).status).toBe("created");
    expect(await diasDe(P.id)).toEqual([]);
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBe(cuerpo({ ...snapshotS(), today }));
    expect((await snapshotDelBoard(cookie))?.today).toBe(today);
  });

  it.each([
    ["+2 días", 2],
    ["−2 días", -2],
    ["+1 día", 1],
    ["el mismo día", 0],
  ])("today a %s (dentro del margen) → 201 y una fila en project_days con day = today", async (_n, dias) => {
    const today = fechaUTC(AHORA, dias);
    const { P, res } = await pushConToday(today);
    expect(res.status).toBe(201);
    const filas = await diasDe(P.id);
    expect(filas.map((f) => f.day)).toEqual([today]);
  });

  it("el margen se mide contra la fecha UTC, no contra 48 h: a las 23:59Z, today = fecha UTC + 2 días entra", async () => {
    // Servidor 2026-12-16T23:59:00Z → fecha UTC 2026-12-16; today 2026-12-18 → diferencia de 2 días → entra.
    const ahora = new Date("2026-12-16T23:59:00.000Z");
    const { P, res } = await pushConToday("2026-12-18", ahora);
    expect(res.status).toBe(201);
    expect((await diasDe(P.id)).map((f) => f.day)).toEqual(["2026-12-18"]);
  });

  it("a las 00:00Z, today = fecha UTC + 3 días no entra aunque falten menos de 72 h", async () => {
    // Servidor 2026-12-16T00:00:00Z; today 2026-12-19 → 3 días de diferencia → sin fila.
    const ahora = new Date("2026-12-16T00:00:00.000Z");
    const { P, res } = await pushConToday("2026-12-19", ahora);
    expect(res.status).toBe(201);
    expect(await diasDe(P.id)).toEqual([]);
  });

  it("un envío desfasado no borra ni pisa las filas que ya había", async () => {
    const userId = await crearUsuario(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const bien = snapshotS(); // today 2026-12-16
    expect((await enviar(P.token, cuerpo(bien), { projectId: P.id })).status).toBe(201);
    const antes = await diasDe(P.id);
    expect(antes).toHaveLength(1);

    const desfasado = snapshotS();
    desfasado.today = "2026-12-20"; // +4 días
    desfasado.project.name = "Otro nombre"; // contenido distinto → created
    const res = await enviar(P.token, cuerpo(desfasado), { projectId: P.id, ahora: new Date(AHORA.getTime() + 60_000) });
    expect(res.status).toBe(201);
    expect(await diasDe(P.id)).toEqual(antes);
  });
});

// --- Decisión 1: nombres ---

describe("decisión 1: nombre del proyecto en Unicode bien formado", () => {
  // Los cuerpos se escriben a mano como JSON con escapes: `"a\ud800"` es JSON válido con un sustituto suelto.
  it.each([
    ["sustituto alto suelto al final", '{"name":"a\\ud800"}'],
    ["sustituto bajo suelto", '{"name":"a\\udc00"}'],
    ["sustitutos invertidos (bajo + alto)", '{"name":"x\\udc00\\ud800y"}'],
    ["solo un sustituto", '{"name":"\\ud801"}'],
  ])("POST /projects con %s → 422 invalid_name; no se crea nada", async (_n, raw) => {
    const { cookie } = await usuarioConSesion();
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: raw });
    expect(res.status).toBe(422);
    expect((await errorDe(res)).code).toBe("invalid_name");
    const n = await DB.prepare("SELECT COUNT(*) AS n FROM projects").first<{ n: number }>();
    expect(n!.n).toBe(0);
  });

  it("PATCH /projects/:id con un sustituto suelto → 422 invalid_name; el nombre no cambia", async () => {
    const { userId, cookie } = await usuarioConSesion();
    const P = await crearProyecto(userId, { nombre: "Demo" });
    const res = await pedir(`/projects/${P.id}`, { method: "PATCH", headers: mutacion(cookie), body: '{"name":"Demo\\ud800"}' });
    expect(res.status).toBe(422);
    expect((await errorDe(res)).code).toBe("invalid_name");
    expect((await filaProyecto(P.id))!.name).toBe("Demo");
  });

  it("un par de sustitutos bien formado (emoji) se acepta y se devuelve igual", async () => {
    const { cookie } = await usuarioConSesion();
    // "🚀" = U+1F680 (cohete), par válido.
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: '{"name":"Lanzamiento \\ud83d\\ude80"}' });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { project: { name: string } }).project.name).toBe("Lanzamiento \u{1F680}");
  });

  it("no se normaliza a NFC: «e» + acento combinante se devuelve tal cual", async () => {
    const { cookie } = await usuarioConSesion();
    const nfd = "Café";
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: JSON.stringify({ name: nfd }) });
    expect(res.status).toBe(201);
    const nombre = ((await res.json()) as { project: { name: string } }).project.name;
    expect(nombre).toBe(nfd);
    expect(nombre).not.toBe(nfd.normalize("NFC"));
    expect((await DB.prepare("SELECT name FROM projects").first<{ name: string }>())!.name).toBe(nfd);
  });

  it("los invisibles (U+200B) se permiten y el recorte de los lados se mantiene", async () => {
    const { cookie } = await usuarioConSesion();
    // "  Demo​  " → recorte de espacios → "Demo​" (U+200B no es espacio para String.prototype.trim).
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: JSON.stringify({ name: "  Demo​  " }) });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { project: { name: string } }).project.name).toBe("Demo​");
  });
});

// --- Decisión 8: reloj del servidor hacia atrás ---

describe("decisión 8: rate_window_start en el futuro reinicia la ventana; Retry-After ≤ 3600", () => {
  async function proyectoConCupo(inicio: Date, cuenta: number) {
    const userId = await crearUsuario(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Demo" });
    await DB.prepare("UPDATE projects SET rate_window_start = ?1, rate_count = ?2 WHERE id = ?3")
      .bind(inicio.toISOString(), cuenta, P.id)
      .run();
    return P;
  }

  it.each([
    ["1 ms en el futuro", 1],
    ["10 min en el futuro", 600_000],
    ["2 h en el futuro", 7_200_000],
  ])("ventana que empieza %s con rate_count 30 → 201; rate_window_start = ahora y rate_count = 1", async (_n, ms) => {
    const P = await proyectoConCupo(new Date(AHORA.getTime() + ms), 30);
    const res = await enviar(P.token, cuerpo(), { projectId: P.id });
    expect(res.status).toBe(201);
    const fila = await filaProyecto(P.id);
    expect(fila!.rate_count).toBe(1);
    expect(fila!.rate_window_start).toBe(AHORA.toISOString());
  });

  it("ventana futura con rate_count 5 → se reinicia a 1 (no sube a 6)", async () => {
    const P = await proyectoConCupo(new Date(AHORA.getTime() + 7_200_000), 5);
    expect((await enviar(P.token, cuerpo(), { projectId: P.id })).status).toBe(201);
    expect((await filaProyecto(P.id))!.rate_count).toBe(1);
  });

  it("el reloj retrocede 10 min entre dos envíos → el segundo abre ventana nueva en su propio «ahora»", async () => {
    const userId = await crearUsuario(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Demo" });
    expect((await enviar(P.token, cuerpo(), { projectId: P.id })).status).toBe(201);
    const antes = new Date(AHORA.getTime() - 600_000);
    const res = await enviar(P.token, cuerpo(), { projectId: P.id, ahora: antes });
    expect(res.status).toBe(200); // mismo contenido → unchanged
    const fila = await filaProyecto(P.id);
    expect(fila!.rate_window_start).toBe(antes.toISOString());
    expect(fila!.rate_count).toBe(1);
  });

  it("ventana que empieza justo ahora y llena → 429 con Retry-After = 3600 (el máximo)", async () => {
    // max(1, ceil(ahora + 3600 − ahora)) = 3600; <n> = ceil(3600 / 60) = 60 min.
    const P = await proyectoConCupo(AHORA, 30);
    const res = await enviar(P.token, cuerpo(), { projectId: P.id });
    expect(res.status).toBe(429);
    const ra = Number(res.headers.get("retry-after"));
    expect(ra).toBe(3600);
    expect(ra).toBeLessThanOrEqual(3600);
    expect((await errorDe(res)).message).toBe("Demasiados envíos para este proyecto; vuelve a intentar en 60 min.");
  });
});
