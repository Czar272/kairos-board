// POST /api/v1/snapshots (diseño h1-api.md §3.2, §4.5–§4.8 y casos S1–S34 de §9.1; H1-5, H1-9 y H1-11 de
// h1-api-seguridad.md). S35 (validador generado sin eval) está en test/node/generado.test.ts.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  AHORA,
  DB,
  cabecerasAccessControl,
  comprobarCabecerasJson,
  crearProyecto,
  crearUsuario,
  cuerpo,
  diasDe,
  enviar,
  errorDe,
  filaProyecto,
  limpiar,
  mutacion,
  pedir,
  snapshotS,
  tokenAleatorio,
  usuarioConSesion,
} from "./ayuda.js";

const MAX = 131_072;

let P: { id: string; token: string };
let userId: number;

beforeEach(async () => {
  await limpiar();
  userId = await crearUsuario(1, "demo");
  P = await crearProyecto(userId, { nombre: "Proyecto de ejemplo" });
});

const enSegundos = (s: number) => new Date(AHORA.getTime() + s * 1000);

/** Cuerpo con relleno de espacios al final hasta `n` bytes (sigue siendo JSON válido). */
function cuerpoDeBytes(n: number): string {
  const base = JSON.stringify(snapshotS());
  return base + " ".repeat(n - new TextEncoder().encode(base).length);
}

describe("S1–S5: guardado, idempotencia e historial (§4.6)", () => {
  it("S1: S válido con T → 201 created; latest_body idéntico byte a byte; 1 fila en project_days con day = S.today", async () => {
    const body = cuerpo();
    const res = await enviar(P.token, body, { projectId: P.id });
    expect(res.status).toBe(201);
    comprobarCabecerasJson(res);
    expect(await res.json()).toEqual({ status: "created", project_id: P.id, received_at: AHORA.toISOString() });
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBe(body);
    expect(fila!.latest_received_at).toBe(AHORA.toISOString());
    expect(fila!.last_seen_at).toBe(AHORA.toISOString());
    const dias = await diasDe(P.id);
    // S: today 2026-12-16, project.percent 17, weight_done 1, weight_total 6.
    expect(dias).toEqual([
      { project_id: P.id, day: "2026-12-16", percent: 17, weight_done: 1, weight_total: 6, received_at: AHORA.toISOString() },
    ]);
  });

  it("S2: el mismo cuerpo otra vez → 200 unchanged; latest_received_at igual; last_seen_at nuevo; sigue 1 fila", async () => {
    const body = cuerpo();
    expect((await enviar(P.token, body, { projectId: P.id })).status).toBe(201);
    const despues = enSegundos(60);
    const res = await enviar(P.token, body, { projectId: P.id, ahora: despues });
    expect(res.status).toBe(200);
    const j = (await res.json()) as Record<string, unknown>;
    expect(j["status"]).toBe("unchanged");
    expect(j["project_id"]).toBe(P.id);
    expect(typeof j["received_at"]).toBe("string");
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_received_at).toBe(AHORA.toISOString());
    expect(fila!.last_seen_at).toBe(despues.toISOString());
    const dias = await diasDe(P.id);
    expect(dias).toHaveLength(1);
    // §4.6: el upsert del día corre en los dos casos, con received_at = ahora.
    expect(dias[0]!.received_at).toBe(despues.toISOString());
  });

  it("S3: otro generated_at y otro commit → 200 unchanged; latest_body conserva el commit anterior", async () => {
    const primero = cuerpo();
    await enviar(P.token, primero, { projectId: P.id });
    const s = snapshotS();
    s.generated_at = "2026-12-16T11:30:00-06:00";
    s.commit = "b2c3d4e5f6";
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id, ahora: enSegundos(30) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { status: string }).status).toBe("unchanged");
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBe(primero);
    expect(fila!.latest_body).toContain('"commit": "a1b2c3d"');
  });

  it("S4: today del día siguiente con el mismo contenido → 200 unchanged; 2 filas en project_days", async () => {
    await enviar(P.token, cuerpo(), { projectId: P.id });
    const s = snapshotS();
    s.today = "2026-12-17";
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id, ahora: enSegundos(86_400) });
    expect(res.status).toBe(200);
    expect(((await res.json()) as { status: string }).status).toBe("unchanged");
    expect((await diasDe(P.id)).map((d) => d.day)).toEqual(["2026-12-16", "2026-12-17"]);
  });

  it("S5: una casilla más marcada → 201; latest_body nuevo; el día se actualiza con el nuevo %", async () => {
    await enviar(P.token, cuerpo(), { projectId: P.id });
    const s = snapshotS();
    // Se marca «Respuesta del cliente» (peso 1): H0 pasa a 2/5 (40 %); pista y proyecto a 2/6 = 33,3 → 33.
    s.project.percent = 33;
    s.project.weight_done = 2;
    s.tracks[0].percent = 33;
    s.tracks[0].weight_done = 2;
    s.tracks[0].milestones[0].done = 2;
    s.tracks[0].milestones[0].weight_done = 2;
    s.tracks[0].milestones[0].percent = 40;
    s.tracks[0].external_pending = [];
    const nuevo = cuerpo(s);
    const despues = enSegundos(120);
    const res = await enviar(P.token, nuevo, { projectId: P.id, ahora: despues });
    expect(res.status).toBe(201);
    expect(((await res.json()) as { status: string }).status).toBe("created");
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBe(nuevo);
    expect(fila!.latest_received_at).toBe(despues.toISOString());
    const dias = await diasDe(P.id);
    expect(dias).toHaveLength(1);
    expect(dias[0]).toMatchObject({ day: "2026-12-16", percent: 33, weight_done: 2, weight_total: 6 });
  });

  it("percent null del snapshot (weight_total 0) se guarda como NULL en project_days", async () => {
    const s = snapshotS();
    s.project.percent = null;
    s.project.weight_done = 0;
    s.project.weight_total = 0;
    expect((await enviar(P.token, cuerpo(s), { projectId: P.id })).status).toBe(201);
    expect(await diasDe(P.id)).toEqual([
      { project_id: P.id, day: "2026-12-16", percent: null, weight_done: 0, weight_total: 0, received_at: AHORA.toISOString() },
    ]);
  });
});

describe("S6–S11: validación contra kairos.snapshot/v1 (§4.5 pasos 10–11, §4.8)", () => {
  async function sinCambios(): Promise<void> {
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBeNull();
    expect(fila!.latest_hash).toBeNull();
    expect(fila!.last_seen_at).toBeNull();
    expect(await diasDe(P.id)).toEqual([]);
  }

  it("S6: clave extra «branch» en la raíz → 422 invalid_snapshot con details[0] exacto; nada cambia en D1", async () => {
    const res = await enviar(P.token, cuerpo({ ...snapshotS(), branch: "main" }), { projectId: P.id });
    expect(res.status).toBe(422);
    comprobarCabecerasJson(res);
    const e = await errorDe(res);
    expect(e.code).toBe("invalid_snapshot");
    expect(e.message).toBe("El snapshot no cumple kairos.snapshot/v1.");
    // §4.8: allErrors false → exactamente un detalle; en additionalProperties el path gana /<prop>.
    expect(e.details).toEqual([{ path: "/branch", message: "campo no permitido «branch»" }]);
    await sinCambios();
  });

  it("S7: schema kairos.snapshot/v2 → 422 unsupported_schema con el valor recibido en el mensaje y sin details", async () => {
    const res = await enviar(P.token, cuerpo({ ...snapshotS(), schema: "kairos.snapshot/v2" }), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("unsupported_schema");
    expect(e.message).toBe("Este servidor acepta kairos.snapshot/v1; recibió «kairos.snapshot/v2». Actualiza el CLI.");
    expect(e.details).toBeUndefined();
    await sinCambios();
  });

  it("S7b: un schema de más de 50 caracteres se recorta a 50 en el mensaje", async () => {
    const largo = "kairos.snapshot/" + "v".repeat(80);
    const res = await enviar(P.token, cuerpo({ ...snapshotS(), schema: largo }), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("unsupported_schema");
    expect(e.message).toBe(`Este servidor acepta kairos.snapshot/v1; recibió «${largo.slice(0, 50)}». Actualiza el CLI.`);
  });

  it("S8: sin schema → 422 invalid_snapshot; details[0] = falta «schema» en /schema", async () => {
    const s = snapshotS();
    delete s.schema;
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("invalid_snapshot");
    // §4.8: en required el path es instancePath ("") + /<propiedad>.
    expect(e.details).toEqual([{ path: "/schema", message: "falta «schema»" }]);
  });

  it("S9: detail summary con tasks en un hito → 422 invalid_snapshot (false schema)", async () => {
    const s = snapshotS();
    s.tracks[0].milestones[0].tasks = [];
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("invalid_snapshot");
    expect(e.details).toEqual([{ path: "/tracks/0/milestones/0/tasks", message: "no se permite con detail «summary»" }]);
  });

  it("S10: nombre de hito de 201 caracteres → 422; details[0].message = supera 200 caracteres", async () => {
    const s = snapshotS();
    s.tracks[0].milestones[0].name = "H".repeat(201);
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("invalid_snapshot");
    expect(e.details).toEqual([{ path: "/tracks/0/milestones/0/name", message: "supera 200 caracteres" }]);
  });

  it.each([["[]"], ["null"], ["1"]])("S11: cuerpo %s → 422 invalid_snapshot (debe ser objeto)", async (texto) => {
    const res = await enviar(P.token, texto, { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.code).toBe("invalid_snapshot");
    expect(e.details).toEqual([{ path: "", message: "debe ser objeto" }]);
  });

  it("type con varios tipos se une con « o » (percent de texto → debe ser entero o null)", async () => {
    const s = snapshotS();
    s.project.percent = "17";
    const res = await enviar(P.token, cuerpo(s), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    // El schema declara "type": ["integer", "null"] para percent.
    expect(e.details).toEqual([{ path: "/project/percent", message: "debe ser entero o null" }]);
  });

  it("H1-11: en details, <prop> y path se recortan a 100 caracteres", async () => {
    const prop = "x".repeat(150);
    const res = await enviar(P.token, cuerpo({ ...snapshotS(), [prop]: 1 }), { projectId: P.id });
    expect(res.status).toBe(422);
    const e = await errorDe(res);
    expect(e.details).toHaveLength(1);
    const d = e.details![0]!;
    expect(d.path.length).toBeLessThanOrEqual(100);
    expect(d.path.startsWith("/xxxx")).toBe(true);
    const enMensaje = /^campo no permitido «(x*)»$/.exec(d.message);
    expect(enMensaje, d.message).not.toBeNull();
    expect(enMensaje![1]!.length).toBeLessThanOrEqual(100);
    expect(enMensaje![1]!.length).toBeGreaterThan(0);
  });
});

describe("S12–S21: cuerpo, codificación, tamaño y cabeceras (§4.5 pasos 2–4 y 7–9)", () => {
  it("S12: cuerpo vacío → 400 invalid_json", async () => {
    const res = await enviar(P.token, "", { projectId: P.id });
    expect(res.status).toBe(400);
    const e = await errorDe(res);
    expect(e).toEqual({ code: "invalid_json", message: "El cuerpo no es JSON válido." });
  });

  it("S13: cuerpo «{» → 400 invalid_json", async () => {
    const res = await enviar(P.token, "{", { projectId: P.id });
    expect(res.status).toBe(400);
    expect((await errorDe(res)).code).toBe("invalid_json");
  });

  it("S14: BOM + S → 400 invalid_json (ignoreBOM: el BOM queda en el texto)", async () => {
    const res = await enviar(P.token, "﻿" + cuerpo(), { projectId: P.id });
    expect(res.status).toBe(400);
    expect((await errorDe(res)).code).toBe("invalid_json");
    expect((await filaProyecto(P.id))!.latest_body).toBeNull();
  });

  it("S15: bytes 0xFF 0xFE dentro de un texto → 400 invalid_encoding", async () => {
    const texto = cuerpo();
    const bytes = new TextEncoder().encode(texto);
    const marca = new TextEncoder().encode('"Mi proyecto"');
    let pos = -1;
    for (let i = 0; i < bytes.length - marca.length; i++) {
      if (marca.every((b, j) => bytes[i + j] === b)) {
        pos = i + 3; // dentro del texto, después de «"Mi»
        break;
      }
    }
    expect(pos).toBeGreaterThan(0);
    const malo = new Uint8Array(bytes.length + 2);
    malo.set(bytes.subarray(0, pos), 0);
    malo.set([0xff, 0xfe], pos);
    malo.set(bytes.subarray(pos), pos + 2);
    const res = await enviar(P.token, malo, { projectId: P.id });
    expect(res.status).toBe(400);
    expect(await errorDe(res)).toEqual({ code: "invalid_encoding", message: "El cuerpo no es UTF-8 válido." });
  });

  it("S16: 131 072 bytes válidos (relleno con espacios) → 201 y se guardan tal cual", async () => {
    const body = cuerpoDeBytes(MAX);
    expect(new TextEncoder().encode(body).length).toBe(MAX);
    const res = await enviar(P.token, body, { projectId: P.id });
    expect(res.status).toBe(201);
    expect((await filaProyecto(P.id))!.latest_body).toBe(body);
  });

  it("S17: 131 073 bytes con Content-Length correcto → 413 antes de autenticar (sin escrituras, ni el contador)", async () => {
    const body = cuerpoDeBytes(MAX + 1);
    const res = await enviar(P.token, body, { projectId: P.id, headers: { "Content-Length": String(MAX + 1) } });
    expect(res.status).toBe(413);
    expect(await errorDe(res)).toEqual({
      code: "payload_too_large",
      message: "El snapshot pesa más de 128 KiB; usa detail «summary».",
    });
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBeNull();
    // El paso 4 va antes del 6: el cupo no se toca.
    expect(fila!.rate_count).toBe(0);
    expect(fila!.rate_window_start).toBeNull();
  });

  it("S17b: Content-Length grande sin token → 413 (el paso 4 va antes del 5)", async () => {
    const res = await enviar(null, cuerpoDeBytes(MAX + 1), { headers: { "Content-Length": String(MAX + 1) } });
    expect(res.status).toBe(413);
  });

  it("S18: 131 073 bytes en stream, sin Content-Length → 413 y nada guardado", async () => {
    const bytes = new TextEncoder().encode(cuerpoDeBytes(MAX + 1));
    const stream = new ReadableStream<Uint8Array>({
      start(c) {
        for (let i = 0; i < bytes.length; i += 8192) c.enqueue(bytes.slice(i, i + 8192));
        c.close();
      },
    });
    const res = await enviar(P.token, stream, { projectId: P.id });
    expect(res.status).toBe(413);
    expect((await errorDe(res)).code).toBe("payload_too_large");
    expect((await filaProyecto(P.id))!.latest_body).toBeNull();
  });

  it("S19: Content-Type text/plain → 415 unsupported_media_type", async () => {
    const res = await enviar(P.token, cuerpo(), { projectId: P.id, headers: { "Content-Type": "text/plain" } });
    expect(res.status).toBe(415);
    expect(await errorDe(res)).toEqual({
      code: "unsupported_media_type",
      message: "Envía el snapshot con Content-Type: application/json.",
    });
  });

  it("S19b: text/plain sin token → 415 (el paso 2 va antes del 5)", async () => {
    const res = await enviar(null, cuerpo(), { headers: { "Content-Type": "text/plain" } });
    expect(res.status).toBe(415);
  });

  it("S20: Content-Type Application/JSON; charset=UTF-8 → 201", async () => {
    const res = await enviar(P.token, cuerpo(), { projectId: P.id, headers: { "Content-Type": "Application/JSON; charset=UTF-8" } });
    expect(res.status).toBe(201);
  });

  it("S21: Content-Encoding gzip → 415 unsupported_encoding", async () => {
    const res = await enviar(P.token, cuerpo(), { projectId: P.id, headers: { "Content-Encoding": "gzip" } });
    expect(res.status).toBe(415);
    expect(await errorDe(res)).toEqual({
      code: "unsupported_encoding",
      message: "No se acepta Content-Encoding; envía el JSON sin comprimir.",
    });
  });

  it("Content-Encoding identity se acepta → 201", async () => {
    const res = await enviar(P.token, cuerpo(), { projectId: P.id, headers: { "Content-Encoding": "identity" } });
    expect(res.status).toBe(201);
  });
});

describe("S22–S29: credenciales (§3.1, §3.2)", () => {
  async function es401(res: Response): Promise<void> {
    expect(res.status).toBe(401);
    expect(res.headers.get("www-authenticate")).toBe("Bearer");
    expect(await errorDe(res)).toEqual({ code: "unauthorized", message: "Falta el token del proyecto o no es válido." });
  }

  it("S22: sin Authorization → 401 unauthorized + WWW-Authenticate: Bearer", async () => {
    await es401(await enviar(null, cuerpo()));
  });

  it.each([
    ["Basic", "Basic ZGVtbzpkZW1v"],
    ["Bearer abc", "Bearer abc"],
    ["token de 42 caracteres", "Bearer kbt_" + "A".repeat(38)],
    ["token con un carácter fuera de base64url", "Bearer kbt_" + "A".repeat(42) + "="],
  ])("S23: Authorization %s → 401", async (_n, valor) => {
    await es401(await enviar(null, cuerpo(), { headers: { Authorization: valor } }));
  });

  it("«bearer» en minúsculas y varios espacios se aceptan (§3.2: sin distinguir mayúsculas, ^Bearer +)", async () => {
    const res = await enviar(null, cuerpo(), { headers: { Authorization: `bearer   ${P.token}` } });
    expect(res.status).toBe(201);
  });

  it("S24: token bien formado y desconocido → 401", async () => {
    await es401(await enviar(tokenAleatorio(), cuerpo()));
  });

  it("S25: tras rotar, el token viejo → 401 y el nuevo → 201", async () => {
    const { cookie, userId: u } = await usuarioConSesion(2, "otra");
    const Q = await crearProyecto(u, { nombre: "Rotable" });
    const rot = await pedir(`/projects/${Q.id}/token`, { method: "POST", headers: mutacion(cookie) });
    expect(rot.status).toBe(200);
    const { token: nuevo } = (await rot.json()) as { token: string };
    await es401(await enviar(Q.token, cuerpo()));
    expect((await enviar(nuevo, cuerpo())).status).toBe(201);
  });

  it("S26: token de un proyecto borrado → 401", async () => {
    const { cookie, userId: u } = await usuarioConSesion(2, "otra");
    const Q = await crearProyecto(u, { nombre: "Borrable" });
    const del = await pedir(`/projects/${Q.id}`, { method: "DELETE", headers: mutacion(cookie) });
    expect(del.status).toBe(204);
    await es401(await enviar(Q.token, cuerpo()));
  });

  it("S27: Kairos-Project de otro proyecto → 403 project_mismatch y no cuenta para el cupo (5b va antes del 6)", async () => {
    const otro = await crearProyecto(userId, { nombre: "Otro" });
    const res = await enviar(P.token, cuerpo(), { projectId: otro.id });
    expect(res.status).toBe(403);
    expect(await errorDe(res)).toEqual({ code: "project_mismatch", message: "El token es de otro proyecto." });
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBeNull();
    expect(fila!.rate_count).toBe(0);
  });

  it("S28: sin Kairos-Project → 201", async () => {
    expect((await enviar(P.token, cuerpo())).status).toBe(201);
  });

  it("S29: solo la cookie de sesión válida, sin Bearer → 401 (la cookie se ignora en este endpoint)", async () => {
    const { cookie } = await usuarioConSesion(3, "con-sesion");
    await es401(await enviar(null, cuerpo(), { headers: { Cookie: cookie } }));
  });
});

describe("S30–S32: cupo de 30 intentos por hora y proyecto (§4.7)", () => {
  async function fijarCupo(inicio: Date, cuenta: number): Promise<void> {
    await DB.prepare("UPDATE projects SET rate_window_start = ?1, rate_count = ?2 WHERE id = ?3")
      .bind(inicio.toISOString(), cuenta, P.id)
      .run();
  }

  it("S30: intento 31 dentro de la ventana → 429 rate_limited; Retry-After exacto; nada escrito ni el contador", async () => {
    const inicio = new Date(AHORA.getTime() - 100_000);
    await fijarCupo(inicio, 30);
    const res = await enviar(P.token, cuerpo(), { projectId: P.id });
    expect(res.status).toBe(429);
    // Retry-After = max(1, ceil(inicio + 3600 − ahora)) = 3600 − 100 = 3500 s; <n> = ceil(3500 / 60) = 59 min.
    expect(res.headers.get("retry-after")).toBe("3500");
    expect(await errorDe(res)).toEqual({
      code: "rate_limited",
      message: "Demasiados envíos para este proyecto; vuelve a intentar en 59 min.",
    });
    const fila = await filaProyecto(P.id);
    expect(fila!.latest_body).toBeNull();
    expect(fila!.rate_count).toBe(30);
    expect(fila!.rate_window_start).toBe(inicio.toISOString());
    expect(await diasDe(P.id)).toEqual([]);
  });

  it("S30b: 30 envíos reales y el 31.º en la misma hora → 429 con Retry-After entero ≥ 1", async () => {
    const body = cuerpo();
    for (let i = 0; i < 30; i++) {
      const r = await enviar(P.token, body, { projectId: P.id, ahora: enSegundos(i) });
      expect(r.status, `envío ${i + 1}`).toBe(i === 0 ? 201 : 200);
    }
    const res = await enviar(P.token, body, { projectId: P.id, ahora: enSegundos(30) });
    expect(res.status).toBe(429);
    const ra = Number(res.headers.get("retry-after"));
    expect(Number.isInteger(ra)).toBe(true);
    // Ventana abierta en AHORA: 3600 − 30 = 3570 s.
    expect(ra).toBe(3570);
  });

  it("Retry-After nunca baja de 1 (al final exacto de la ventana menos unos milisegundos)", async () => {
    await fijarCupo(new Date(AHORA.getTime() - 3_599_900), 30);
    const res = await enviar(P.token, cuerpo(), { projectId: P.id });
    expect(res.status).toBe(429);
    // ceil(0,1 s) = 1; max(1, 1) = 1 → «1 min».
    expect(res.headers.get("retry-after")).toBe("1");
    expect((await errorDe(res)).message).toBe("Demasiados envíos para este proyecto; vuelve a intentar en 1 min.");
  });

  it("S31: rate_window_start de hace 3600 s y rate_count 30 → 201; ventana nueva con rate_count 1", async () => {
    await fijarCupo(new Date(AHORA.getTime() - 3_600_000), 30);
    const res = await enviar(P.token, cuerpo(), { projectId: P.id });
    expect(res.status).toBe(201);
    const fila = await filaProyecto(P.id);
    expect(fila!.rate_count).toBe(1);
    expect(fila!.rate_window_start).toBe(AHORA.toISOString());
  });

  it("S32: 30 rechazos 422 y luego S válido → 429 (los 422 cuentan)", async () => {
    const malo = cuerpo({ ...snapshotS(), branch: "main" });
    for (let i = 0; i < 30; i++) {
      expect((await enviar(P.token, malo, { projectId: P.id, ahora: enSegundos(i) })).status).toBe(422);
    }
    const res = await enviar(P.token, cuerpo(), { projectId: P.id, ahora: enSegundos(31) });
    expect(res.status).toBe(429);
    expect((await filaProyecto(P.id))!.latest_body).toBeNull();
  });

  it("un 401 no toca el cupo de ningún proyecto", async () => {
    await enviar(tokenAleatorio(), cuerpo());
    expect((await filaProyecto(P.id))!.rate_count).toBe(0);
  });
});

describe("S33–S34: métodos y CORS (§4.1)", () => {
  it("S33: GET /api/v1/snapshots → 405 method_not_allowed + Allow: POST", async () => {
    const res = await pedir("/snapshots");
    expect(res.status).toBe(405);
    expect(res.headers.get("allow")).toBe("POST");
    expect((await errorDe(res)).code).toBe("method_not_allowed");
  });

  it("S34: OPTIONS con Origin ajeno → 405 y ninguna cabecera Access-Control-*", async () => {
    const res = await pedir("/snapshots", {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "POST" },
    });
    expect(res.status).toBe(405);
    expect(cabecerasAccessControl(res)).toEqual([]);
  });

  it("un 201 tampoco lleva Access-Control-* aunque llegue Origin ajeno", async () => {
    const res = await enviar(P.token, cuerpo(), { headers: { Origin: "https://evil.example" } });
    expect(res.status).toBe(201);
    expect(cabecerasAccessControl(res)).toEqual([]);
  });
});

describe("H1-5 y H1-9: cabeceras de seguridad y registros", () => {
  afterEach(() => vi.restoreAllMocks());

  it("H1-5: 201, 401, 413, 415 y 422 llevan CSP default-src 'none'; frame-ancestors 'none' y CORP same-origin", async () => {
    const respuestas = [
      await enviar(P.token, cuerpo()),
      await enviar(null, cuerpo()),
      await enviar(P.token, cuerpoDeBytes(MAX + 1), { headers: { "Content-Length": String(MAX + 1) } }),
      await enviar(P.token, cuerpo(), { headers: { "Content-Type": "text/plain" } }),
      await enviar(P.token, cuerpo({ ...snapshotS(), branch: "x" })),
    ];
    for (const r of respuestas) {
      expect(r.headers.get("content-security-policy"), `HTTP ${r.status}`).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(r.headers.get("cross-origin-resource-policy"), `HTTP ${r.status}`).toBe("same-origin");
      comprobarCabecerasJson(r);
    }
  });

  it("H1-9: los registros no llevan token, query, cuerpo, mensajes de parse ni cabeceras", async () => {
    const espias = (["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}));
    const desconocido = tokenAleatorio();
    await pedir("/snapshots?secreto=valor-en-la-query", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${P.token}`, "X-Cabecera": "cabecera-secreta" },
      body: '{"secreto-en-el-cuerpo": ',
    });
    await enviar(desconocido, cuerpo());
    await enviar(P.token, cuerpo({ ...snapshotS(), "clave-secreta-del-cuerpo": 1 }));
    await pedir("/nada?token=otro-secreto");
    const texto = espias
      .flatMap((e) => e.mock.calls)
      .map((args) => args.map((a) => (typeof a === "string" ? a : JSON.stringify(a) ?? String(a))).join(" "))
      .join("\n");
    for (const prohibido of [
      P.token,
      desconocido,
      "valor-en-la-query",
      "secreto=",
      "otro-secreto",
      "secreto-en-el-cuerpo",
      "clave-secreta-del-cuerpo",
      "cabecera-secreta",
      "Bearer",
      "JSON at position",
      "Unexpected",
    ]) {
      expect(texto, `los registros contienen «${prohibido}»`).not.toContain(prohibido);
    }
  });
});
