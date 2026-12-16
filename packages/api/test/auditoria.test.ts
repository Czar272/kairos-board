// Auditoría de H1 (kairos-tester, modo 2): fallos encontrados atacando la API desde fuera.
// Fuente de verdad: .claude/disenos/h1-api.md, h1-api-seguridad.md y h1-decisiones.md. No se leyó src/ para decidir
// ningún esperado. Cada caso cita la sección que se incumple.
import { beforeEach, describe, expect, it } from "vitest";
import {
  DB,
  crearProyecto,
  crearUsuario,
  cuerpo,
  diasDe,
  entorno,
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

describe("auditoría: borrar un proyecto con un push en vuelo", () => {
  // §4.5: «El primer fallo responde y no se escribe nada»; S26 (§9.1): el token de un proyecto borrado → 401.
  // §4.1: 500 `internal` es solo para errores internos. Que el usuario borre el proyecto mientras su CLI envía
  // no es un error interno: el CLI trata un 5xx como transitorio (§5.5, salida 3, «Vuelve a intentarlo») y el
  // reintento daría 401 igual. Reproducido contra `wrangler dev`: 20 pushes concurrentes con un DELETE a los 3 ms
  // dieron 6 × 201 y 14 × 500.
  //
  // Para hacerlo determinista se simula la carrera: el DELETE (§4.3, mismas sentencias del diseño) entra justo
  // antes del `db.batch` con el que el push guarda (§4.6: «En un db.batch (transacción)»), es decir, después de
  // validar el token y tomar el cupo.
  it("un push cuyo proyecto se borra entre la autenticación y el guardado no responde 500", async () => {
    const userId = await crearUsuario(1, "demo");
    const P = await crearProyecto(userId, { nombre: "Proyecto de ejemplo" });

    let borrado = false;
    const dbConCarrera = new Proxy(DB, {
      get(destino, prop, receptor) {
        if (prop === "batch") {
          return async (sentencias: D1PreparedStatement[]) => {
            if (!borrado) {
              borrado = true;
              await destino.batch([
                destino.prepare("DELETE FROM project_days WHERE project_id = ?1").bind(P.id),
                destino.prepare("DELETE FROM projects WHERE id = ?1 AND user_id = ?2").bind(P.id, userId),
              ]);
            }
            return destino.batch(sentencias);
          };
        }
        const v = Reflect.get(destino, prop, receptor);
        return typeof v === "function" ? v.bind(destino) : v;
      },
    });

    const res = await pedir("/snapshots", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${P.token}` },
      body: cuerpo(),
      envCompleto: entorno({ DB: dbConCarrera as D1Database }),
    });

    expect(borrado).toBe(true);
    expect(res.status).not.toBe(500);
    // Lo coherente con S26: el token ya no corresponde a ningún proyecto.
    expect(res.status).toBe(401);
    expect((await errorDe(res)).code).toBe("unauthorized");
    // Y no queda nada huérfano (§2.2: «Al borrar un proyecto se borra todo lo suyo»).
    expect(await filaProyecto(P.id)).toBeNull();
    expect(await diasDe(P.id)).toEqual([]);
  });
});

describe("auditoría: nombres con sustitutos UTF-16 sueltos", () => {
  // §4.3 «Nombre válido» y decisión 1 de h1-decisiones.md: el nombre se recorta y se guarda; el objeto proyecto
  // devuelve `name`. Decisión 3: el nombre que se muestra es el enviado, ya recortado.
  // `"a\ud800"` es JSON válido. El servidor lo acepta con 201, pero devuelve y guarda `"a\ufffd\ufffd\ufffd"`
  // (D1 no conserva un sustituto suelto). Con `"a\udc00"` y `"a\ud801"` crea otros dos proyectos con el mismo
  // nombre visible, aunque §4.3 exige nombres únicos por usuario. Contra `wrangler dev`: tres 201 y tres
  // proyectos «a\ufffd\ufffd\ufffd» en el board.
  //
  // El arreglo admite dos salidas (ver ambigüedad en el reporte): rechazarlo con 422 `invalid_name` o guardarlo
  // intacto. Lo que no puede pasar es aceptar un nombre y devolver otro.
  it("un nombre aceptado se devuelve igual al enviado (o se rechaza con 422 invalid_name)", async () => {
    const { cookie } = await usuarioConSesion();
    const res = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: '{"name":"a\\ud800"}' });
    if (res.status === 422) {
      expect((await errorDe(res)).code).toBe("invalid_name");
      return;
    }
    expect(res.status).toBe(201);
    const creado = (await res.json()) as { project: { id: string; name: string } };
    // Se compara como JSON escapado: un sustituto suelto en el mensaje de fallo rompe el canal del pool de workerd.
    expect(JSON.stringify(creado.project.name)).toBe('"a\\ud800"');

    const board = (await (await pedir("/board", { headers: { Cookie: cookie } })).json()) as { projects: { name: string }[] };
    expect(JSON.stringify(board.projects[0]!.name)).toBe('"a\\ud800"');
  });

  it("dos nombres con sustitutos sueltos distintos no producen dos proyectos con el mismo nombre visible", async () => {
    const { cookie } = await usuarioConSesion();
    const estados: number[] = [];
    for (const raw of ['{"name":"a\\ud800"}', '{"name":"a\\udc00"}']) {
      const r = await pedir("/projects", { method: "POST", headers: mutacion(cookie), body: raw });
      estados.push(r.status);
    }
    const board = (await (await pedir("/board", { headers: { Cookie: cookie } })).json()) as { projects: { name: string }[] };
    const nombres = board.projects.map((p) => p.name);
    // §4.3: «único por usuario». Si se guardaron los dos, sus nombres deben distinguirse.
    expect(new Set(nombres).size).toBe(nombres.length);
    expect(estados.every((s) => s === 201 || s === 422)).toBe(true);
  });
});
