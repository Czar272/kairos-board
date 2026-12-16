// kairos push (diseño h1-api.md §5.1–§5.5 y casos U1–U28 y K1–K8 de §9.4; N10–N11 de §9.5;
// H1-12 de h1-api-seguridad.md: el CLI lee como máximo 64 KiB de la respuesta).
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { CLI_VERSION } from "../src/version.js";
import { AHORA, ejecutar, lineas, limpiarTemporales } from "./ayuda.js";
import {
  ID,
  ORIGEN,
  SERVIDOR,
  SIMPLE,
  TOKEN,
  TOKEN_ENV,
  creado,
  ejecutarH1,
  errorDeRed,
  errorDeTiempo,
  errorJson,
  escuchar,
  fetchFalso,
  git,
  gitReal,
  guardarCredenciales,
  homeTemporal,
  proyecto,
  repo,
  sinCambios,
  vinculado,
} from "./ayuda-h1.js";

afterEach(limpiarTemporales);

const ENDPOINT = `${SERVIDOR}/v1/snapshots`;
const NO_VINCULADO =
  "Error: este proyecto no está vinculado a un tablero. Crea el proyecto en el tablero y usa «kairos link <id>». No se envió nada.";

/** Cuerpo que daría `kairos status --dry-run` en la misma carpeta y el mismo instante (C8). */
async function cuerpoDeStatus(dir: string): Promise<string> {
  const r = await ejecutar(["status", "--dry-run"], dir);
  expect(r.code, r.stderr).toBe(0);
  return r.stdout;
}

/** Comprueba que stderr es exactamente una línea de aviso del hook (§5.5 --hook). */
function unaLineaDeHook(stderr: string): string {
  const ls = lineas(stderr);
  expect(ls, stderr).toHaveLength(1);
  expect(ls[0]!.startsWith("Aviso: kairos no envió el avance: ")).toBe(true);
  expect(ls[0]!.endsWith("El commit sí quedó; reintenta con «kairos push».")).toBe(true);
  return ls[0]!;
}

describe("U1–U5: envío, --dry-run y vinculación", () => {
  it("U1: vinculado con token en credentials.json; 201 → salida 0, cuerpo === status --dry-run, cabeceras de §5.5", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso(() => creado());
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones).toHaveLength(1);
    const p = srv.peticiones[0]!;
    expect(p.url).toBe(ENDPOINT);
    expect(p.method).toBe("POST");
    expect(p.body).toBe(await cuerpoDeStatus(dir));
    expect(p.headers.get("authorization")).toBe(`Bearer ${TOKEN}`);
    expect(p.headers.get("kairos-project")).toBe(ID);
    expect(p.headers.get("content-type")).toBe("application/json");
    expect(p.headers.get("user-agent")).toBe(`kairos-board/${CLI_VERSION}`);
    expect(p.init.redirect).toBe("error");
    expect(p.init.signal).toBeInstanceOf(AbortSignal);
    // SIMPLE: «Demo», 1 de 2 casillas = 50 %.
    expect(r.stdout).toBe(`Enviado a ${ORIGEN}: «Demo» 50 %.\n`);
  });

  it("201 con percent null → «sin casillas»", async () => {
    const { dir, home } = await vinculado(undefined, { "ROADMAP.md": "---\nproyecto: Vacío\n---\n## H0 — Base\n" });
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso().fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(r.stdout).toBe(`Enviado a ${ORIGEN}: «Vacío» sin casillas.\n`);
  });

  it("U2: push --dry-run → stdout === status --dry-run; stderr con destino y token presente; fetch no se llama", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--dry-run"], dir, { home });
    expect(r.code).toBe(0);
    expect(r.fetchLlamado).toBe(0);
    expect(r.stdout).toBe(await cuerpoDeStatus(dir));
    expect(lineas(r.stderr)).toContain(`Se enviaría a ${ORIGEN} · proyecto ${ID} · token: presente`);
    expect(r.stderr).not.toContain(TOKEN);
  });

  it("U3: push --dry-run sin project_id ni token → salida 0, «proyecto sin vincular · token: ausente»", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["push", "--dry-run"], dir, { home });
    expect(r.code).toBe(0);
    expect(r.fetchLlamado).toBe(0);
    expect(r.stdout).toBe(await cuerpoDeStatus(dir));
    expect(lineas(r.stderr)).toContain(`Se enviaría a ${ORIGEN} · proyecto sin vincular · token: ausente`);
  });

  it("U4: push sin project_id → salida 1 con el mensaje de §5.5 paso 3; fetch no se llama", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(lineas(r.stderr)).toContain(NO_VINCULADO);
    expect(r.stdout).toBe("");
  });

  it("U5: sin token en el archivo ni en el entorno → salida 1, «no hay token para el proyecto…»; fetch no se llama", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(r.stderr).toContain(`Error: no hay token para el proyecto «${ID}» en ${ORIGEN}.`);
    expect(r.stderr).toContain("No se envió nada.");
  });
});

describe("U6–U13: token del entorno y server", () => {
  it("U6: KAIROS_TOKEN válido con server por defecto → se envía con el token del entorno", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso();
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch, env: { KAIROS_TOKEN: TOKEN_ENV } });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones[0]!.headers.get("authorization")).toBe(`Bearer ${TOKEN_ENV}`);
  });

  it("U7: KAIROS_TOKEN con server de otro origen y sin KAIROS_SERVER → salida 1 con el mensaje exacto", async () => {
    const dir = await proyecto({ version: 1, project_id: ID, server: "https://otro.example/api" });
    const home = await homeTemporal();
    const r = await ejecutarH1(["push"], dir, { home, env: { KAIROS_TOKEN: TOKEN_ENV } });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(lineas(r.stderr)).toContain(
      "Error: kairos.json apunta a «https://otro.example», pero KAIROS_TOKEN es para «https://kairos-board.pages.dev». No se envió nada.",
    );
  });

  it("U8: lo mismo con KAIROS_SERVER=https://otro.example/api → envía a https://otro.example/api/v1/snapshots", async () => {
    const dir = await proyecto({ version: 1, project_id: ID, server: "https://otro.example/api" });
    const home = await homeTemporal();
    const srv = fetchFalso();
    const r = await ejecutarH1(["push"], dir, {
      home,
      fetch: srv.fetch,
      env: { KAIROS_TOKEN: TOKEN_ENV, KAIROS_SERVER: "https://otro.example/api" },
    });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones[0]!.url).toBe("https://otro.example/api/v1/snapshots");
  });

  it("U9: KAIROS_TOKEN=abc → salida 1 con el mensaje de formato", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, env: { KAIROS_TOKEN: "abc" } });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(lineas(r.stderr)).toContain("Error: KAIROS_TOKEN no tiene el formato de un token de Kairos. No se envió nada.");
  });

  it("U10: credentials.json con la entrada de otro origen para el mismo project_id → como U5", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    await guardarCredenciales(home, { [`https://otro.example#${ID}`]: TOKEN });
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(r.stderr).toContain(`Error: no hay token para el proyecto «${ID}» en ${ORIGEN}.`);
  });

  it("U11: server http://example.com/api → salida 1 con el error de server", async () => {
    const { dir, home } = await vinculado({ version: 1, project_id: ID, server: "http://example.com/api" });
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(r.stderr).toContain(
      "«server» en kairos.json debe ser una URL https:// sin usuario, query ni fragmento (o http://localhost para pruebas).",
    );
  });

  it("U12: server http://localhost:8787/api es válido y se usa su clave de credenciales", async () => {
    const dir = await proyecto({ version: 1, project_id: ID, server: "http://localhost:8787/api" });
    const home = await homeTemporal();
    await guardarCredenciales(home, { [`http://localhost:8787#${ID}`]: TOKEN });
    const srv = fetchFalso();
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones[0]!.url).toBe("http://localhost:8787/api/v1/snapshots");
    expect(r.stdout).toBe("Enviado a http://localhost:8787: «Demo» 50 %.\n");
  });

  it.each([["https://u:p@x.example/api"], ["https://x.example/api?a=1"]])("U13: server %s → salida 1", async (server) => {
    const { dir, home } = await vinculado({ version: 1, project_id: ID, server });
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
  });

  it("status también valida server (§5.2: la validación entra en parseConfig)", async () => {
    const dir = await proyecto({ version: 1, server: "http://example.com/api" });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
  });
});

describe("U14–U21: respuestas del servidor y fallos de red (§5.5)", () => {
  it("U14: servidor real en 127.0.0.1 que responde 302 a otro puerto → salida 1; el segundo puerto no recibe nada", async () => {
    let recibidasB = 0;
    const b = await escuchar((_q, res) => {
      recibidasB++;
      res.writeHead(201, { "Content-Type": "application/json" }).end('{"status":"created"}');
    });
    const a = await escuchar((_q, res) => {
      res.writeHead(302, { Location: `http://127.0.0.1:${b.puerto}/api/v1/snapshots` }).end();
    });
    try {
      const server = `http://127.0.0.1:${a.puerto}/api`;
      const dir = await proyecto({ version: 1, project_id: ID, server });
      const home = await homeTemporal();
      await guardarCredenciales(home, { [`http://127.0.0.1:${a.puerto}#${ID}`]: TOKEN });
      const r = await ejecutarH1(["push"], dir, { home, fetch: globalThis.fetch });
      expect(r.code).toBe(1);
      expect(lineas(r.stderr)).toContain(
        "Error: el servidor respondió con una redirección y Kairos no la sigue; revisa «server» en kairos.json. El token no salió hacia otro sitio.",
      );
      expect(recibidasB).toBe(0);
    } finally {
      await a.cerrar();
      await b.cerrar();
    }
  });

  it("U15: 200 unchanged → salida 0, «Sin cambios desde el último envío…»", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => sinCambios()).fetch });
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("Sin cambios desde el último envío; el tablero lo marca como confirmado.\n");
  });

  it("2xx sin JSON válido → salida 0, «Enviado a <origin>.»", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => new Response("ok", { status: 201 })).fetch });
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`Enviado a ${ORIGEN}.\n`);
  });

  it("U16: 401 → salida 1 con el mensaje de 401", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso(() => errorJson(401, "unauthorized", "Falta el token del proyecto o no es válido.", {}, { "WWW-Authenticate": "Bearer" }));
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Error: el servidor rechazó el token (401). Si lo rotaste, vuelve a usar «kairos link");
  });

  it("403 project_mismatch → salida 1 con el mensaje exacto", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => errorJson(403, "project_mismatch", "El token es de otro proyecto.")).fetch });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain(`Error: el token es de otro proyecto, no de «${ID}». Revisa KAIROS_TOKEN o usa «kairos link».`);
  });

  it("413 → salida 1, «rechazó el snapshot por tamaño: <message>»", async () => {
    const { dir, home } = await vinculado();
    const msg = "El snapshot pesa más de 128 KiB; usa detail «summary».";
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => errorJson(413, "payload_too_large", msg)).fetch });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain(`Error: el servidor rechazó el snapshot por tamaño: ${msg}`);
  });

  it("422 unsupported_schema → salida 1 con el mensaje y la línea para actualizar el CLI", async () => {
    const { dir, home } = await vinculado();
    const msg = "Este servidor acepta kairos.snapshot/v1; recibió «kairos.snapshot/v2». Actualiza el CLI.";
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => errorJson(422, "unsupported_schema", msg)).fetch });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain(`Error: el servidor rechazó el snapshot: ${msg}`);
    expect(r.stderr).toContain("Actualiza el CLI: npm i -g kairos-board@latest");
  });

  it("U17: 422 con 2 details, uno con \\x1b[31m → salida 1; 2 líneas «  /path: …»; ningún byte 0x1B", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso(() =>
      errorJson(422, "invalid_snapshot", "El snapshot no cumple kairos.snapshot/v1.", {
        details: [
          { path: "/branch", message: "campo no permitido «branch»" },
          { path: "/x", message: "\u001b[31mrojo\u001b[0m" },
        ],
      }),
    );
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code).toBe(1);
    const ls = lineas(r.stderr);
    expect(ls).toContain("Error: el servidor rechazó el snapshot: El snapshot no cumple kairos.snapshot/v1.");
    expect(ls).toContain("  /branch: campo no permitido «branch»");
    expect(ls.filter((l) => l.startsWith("  /"))).toHaveLength(2);
    expect(r.stderr).not.toContain("\u001b");
  });

  it("422 con 12 details → como máximo 10 líneas de detalle", async () => {
    const { dir, home } = await vinculado();
    const details = Array.from({ length: 12 }, (_, i) => ({ path: `/d${i}`, message: "valor no permitido" }));
    const r = await ejecutarH1(["push"], dir, {
      home,
      fetch: fetchFalso(() => errorJson(422, "invalid_snapshot", "El snapshot no cumple kairos.snapshot/v1.", { details })).fetch,
    });
    expect(lineas(r.stderr).filter((l) => l.startsWith("  /"))).toHaveLength(10);
  });

  it("el texto del servidor se recorta a 300 caracteres", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => errorJson(404, "not_found", "x".repeat(1000))).fetch });
    expect(r.code).toBe(1);
    const tramo = /x+/.exec(r.stderr)?.[0] ?? "";
    expect(tramo.length).toBeGreaterThan(0);
    expect(tramo.length).toBeLessThanOrEqual(300);
  });

  it("otro 4xx sin JSON → salida 1, «respondió HTTP 404: sin detalle»", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => new Response("no", { status: 404 })).fetch });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain("Error: el servidor respondió HTTP 404: sin detalle");
  });

  it("U18: 429 con Retry-After: 61 → salida 3, «esperar 2 min»", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso(() =>
      errorJson(429, "rate_limited", "Demasiados envíos para este proyecto; vuelve a intentar en 2 min.", {}, { "Retry-After": "61" }),
    );
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code).toBe(3);
    // ceil(61 / 60) = 2
    expect(lineas(r.stderr)).toContain(
      "Error: demasiados envíos; el servidor pide esperar 2 min. El tablero conserva tu último envío aceptado.",
    );
  });

  it("U19: 503 → salida 3", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => new Response("caído", { status: 503 })).fetch });
    expect(r.code).toBe(3);
    expect(lineas(r.stderr)).toContain("Error: el servidor no respondió bien (HTTP 503). Vuelve a intentarlo más tarde.");
  });

  it("U20 (S1): tiempo agotado sin respuesta → salida 3, «no respondió en 15 s; no se sabe si recibió el envío»", async () => {
    // El fetch falso imita lo que hace fetch cuando vence AbortSignal.timeout: rechaza con TimeoutError.
    const { dir, home } = await vinculado();
    const srv = fetchFalso(() => Promise.reject(errorDeTiempo()));
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code).toBe(3);
    expect(srv.peticiones[0]!.init.signal).toBeInstanceOf(AbortSignal);
    // S1 de h1-revision.md: nunca «No se envió nada»; el servidor pudo haberlo recibido.
    expect(lineas(r.stderr)).toContain(`Error: ${ORIGEN} no respondió en 15 s; no se sabe si recibió el envío.`);
    expect(r.stderr).not.toContain("No se envió nada");
  });

  it("U21: fetch lanza ECONNREFUSED → salida 3, «(ECONNREFUSED)»", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso(() => Promise.reject(errorDeRed("ECONNREFUSED"))).fetch });
    expect(r.code).toBe(3);
    expect(lineas(r.stderr)).toContain(`Error: no se pudo conectar con ${ORIGEN} (ECONNREFUSED).`);
  });

  it("H1-12: el CLI lee como máximo 64 KiB de la respuesta (un cuerpo infinito no lo cuelga)", async () => {
    const { dir, home } = await vinculado();
    let leidos = 0;
    const trozo = new Uint8Array(16 * 1024).fill(0x20);
    const srv = fetchFalso(
      () =>
        new Response(
          new ReadableStream<Uint8Array>({
            pull(c) {
              leidos += trozo.length;
              if (leidos > 4 * 1024 * 1024) {
                c.close();
                return;
              }
              c.enqueue(trozo);
            },
          }),
          { status: 201, headers: { "Content-Type": "application/json" } },
        ),
    );
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    // Solo espacios: no es JSON válido → «2xx sin JSON válido».
    expect(r.code).toBe(0);
    expect(r.stdout).toBe(`Enviado a ${ORIGEN}.\n`);
    // 64 KiB más el margen de lectura anticipada del stream (unos pocos trozos de 16 KiB).
    expect(leidos).toBeLessThanOrEqual(64 * 1024 + 4 * trozo.length);
  });
});

describe("U22–U28: tamaño, opciones, commit y secretos", () => {
  it("U22: snapshot de más de 128 KiB → salida 1 con el peso en KiB; fetch no se llama; --dry-run solo avisa", async () => {
    // 300 tareas de ~445 caracteres en detail full ≈ 150 KB.
    const tareas = Array.from({ length: 300 }, (_, i) => `- [ ] ${"t".repeat(440)} ${i}`).join("\n");
    const { dir, home } = await vinculado({ version: 1, project_id: ID, detail: "full" }, { "ROADMAP.md": `## H0 — Base\n${tareas}\n` });
    const cuerpo = await cuerpoDeStatus(dir);
    const bytes = Buffer.byteLength(cuerpo, "utf8");
    expect(bytes).toBeGreaterThan(131_072);
    const kib = Math.ceil(bytes / 1024);
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(lineas(r.stderr)).toContain(
      `Error: el snapshot pesa ${kib} KiB y el servidor acepta hasta 128 KiB; usa detail «summary». No se envió nada.`,
    );
    const seco = await ejecutarH1(["push", "--dry-run"], dir, { home });
    expect(seco.code).toBe(0);
    expect(seco.stdout).toBe(cuerpo);
    expect(lineas(seco.stderr)).toContain(`Aviso: el snapshot pesa ${kib} KiB; el servidor acepta hasta 128 KiB y lo rechazaría.`);
  });

  it.each([[["push", "--today", "2027-01-01"], "--today"], [["push", "--detail", "full"], "--detail"]])(
    "U23: %j → salida 2, opción desconocida",
    async (argv, opcion) => {
      const { dir, home } = await vinculado();
      const r = await ejecutarH1(argv, dir, { home });
      expect(r.code).toBe(2);
      expect(r.fetchLlamado).toBe(0);
      expect(lineas(r.stderr)[0]).toBe(`Error: opción desconocida «${opcion}».`);
    },
  );

  it("U24: carpeta sin git, vinculada → 201 y el cuerpo no tiene commit (C11)", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso();
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect("commit" in JSON.parse(srv.peticiones[0]!.body)).toBe(false);
  });

  it("U25: push --quiet con éxito y un aviso del lector → stdout y stderr vacíos", async () => {
    // Fecha imposible en la etiqueta de límite: el lector emite un aviso (roadmap-v1 §2.5).
    const roadmap = "---\nproyecto: Demo\n---\n## H0 — Base [límite 2027-02-30]\n- [x] Hecha\n- [ ] Pendiente\n";
    const { dir, home } = await vinculado(undefined, { "ROADMAP.md": roadmap });
    const control = await ejecutar(["status"], dir);
    expect(control.stderr, "el ROADMAP debía producir un aviso").toContain("Aviso:");
    const r = await ejecutarH1(["push", "--quiet"], dir, { home, fetch: fetchFalso().fetch });
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("");
    expect(r.stderr).toBe("");
  });

  it("--quiet no calla los errores", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--quiet"], dir, { home, fetch: fetchFalso(() => new Response("", { status: 503 })).fetch });
    expect(r.code).toBe(3);
    expect(r.stderr).toContain("HTTP 503");
  });

  it("U26: KAIROS_DEBUG=1 y error de red → el token no aparece en stdout ni stderr", async () => {
    const { dir, home } = await vinculado();
    for (const env of [{ KAIROS_DEBUG: "1" }, { KAIROS_DEBUG: "1", KAIROS_TOKEN: TOKEN_ENV }]) {
      const r = await ejecutarH1(["push"], dir, { home, env, fetch: fetchFalso(() => Promise.reject(errorDeRed("ENOTFOUND"))).fetch });
      expect(r.code).toBe(3);
      for (const t of [TOKEN, TOKEN_ENV]) {
        expect(r.stdout).not.toContain(t);
        expect(r.stderr).not.toContain(t);
      }
    }
  });

  it.each([["../x"], ["/tmp"]])("U27: push --dir %s → salida 2", async (d) => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--dir", d], dir, { home });
    expect(r.code).toBe(2);
    expect(r.fetchLlamado).toBe(0);
    expect(lineas(r.stderr)).toContain("Error: --dir debe ser una ruta dentro de la carpeta actual.");
  });

  it("push --dir app usa la configuración de app/", async () => {
    const raiz = await proyecto(null, {
      "app/kairos.json": JSON.stringify({ version: 1, project_id: ID }),
      "app/ROADMAP.md": SIMPLE,
    });
    const home = await homeTemporal();
    await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN });
    const srv = fetchFalso();
    const r = await ejecutarH1(["push", "--dir", "app"], raiz, { home, fetch: srv.fetch });
    expect(r.code, r.stderr).toBe(0);
    expect(srv.peticiones[0]!.body).toBe(await cuerpoDeStatus(join(raiz, "app")));
  });

  it("U28: status con project_id «p1» → salida 1 (cambio de C15)", async () => {
    const dir = await proyecto({ version: 1, project_id: "p1" });
    const r = await ejecutar(["status"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("«project_id» en kairos.json no es válido");
  });
});

describe("N10–N11: lectura de credentials.json al hacer push (§5.3, H1-6)", () => {
  it("N10: credentials.json con modo 0644 → aviso chmod 600 y el push sigue", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN }, { modo: 0o644 });
    const srv = fetchFalso();
    const r = await ejecutarH1(["push"], dir, { home, fetch: srv.fetch });
    expect(r.code).toBe(0);
    expect(srv.peticiones).toHaveLength(1);
    expect(r.stderr).toContain("lo pueden leer otros usuarios; corrígelo con «chmod 600 ");
  });

  it("carpeta de credenciales con modo 0755 → aviso chmod 700 y el push sigue", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN }, { modoCarpeta: 0o755 });
    const r = await ejecutarH1(["push"], dir, { home, fetch: fetchFalso().fetch });
    expect(r.code).toBe(0);
    expect(r.stderr).toContain("lo pueden leer otros usuarios; corrígelo con «chmod 700 ");
  });

  it("N11: credentials.json con JSON roto que contiene un token → línea y columna, sin «kbt_»", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    await guardarCredenciales(home, {}, { texto: `{"version":1,"tokens":{"${ORIGEN}#${ID}":"${TOKEN}",}}` });
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.fetchLlamado).toBe(0);
    expect(r.stderr).toMatch(/no es JSON válido \(línea \d+, columna \d+\)\./);
    expect(r.stderr).not.toContain("kbt_");
  });

  it("credentials.json con version 2 → «tiene un formato que esta versión del CLI no entiende»", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    await guardarCredenciales(home, {}, { texto: '{"version":2,"tokens":{}}\n' });
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("tiene un formato que esta versión del CLI no entiende.");
  });

  it("credentials.json de más de 64 KiB → «no es un archivo normal»", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    await guardarCredenciales(home, {}, { texto: JSON.stringify({ version: 1, tokens: { relleno: "x".repeat(70_000) } }) });
    const r = await ejecutarH1(["push"], dir, { home });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("no es un archivo normal; Kairos no lo usa.");
  });
});

describe("K1–K8: push --hook (§5.5)", () => {
  it("K1: 201 → salida 0; stdout y stderr vacíos", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--hook"], dir, { home, fetch: fetchFalso().fetch });
    expect(r).toMatchObject({ code: 0, stdout: "", stderr: "" });
    expect(r.fetchLlamado).toBe(1);
  });

  it("K2: error de red → salida 0; stderr = exactamente 1 línea de aviso", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--hook"], dir, { home, fetch: fetchFalso(() => Promise.reject(errorDeRed("ECONNREFUSED"))).fetch });
    expect(r.code).toBe(0);
    expect(r.stdout).toBe("");
    const l = unaLineaDeHook(r.stderr);
    expect(l).toContain("no se pudo conectar con");
    expect(l).not.toContain("Error: ");
  });

  it("K3: sin kairos.json → salida 0; stderr vacío; fetch no se llama", async () => {
    const dir = await proyecto(null);
    const home = await homeTemporal();
    const r = await ejecutarH1(["push", "--hook"], dir, { home });
    expect(r).toMatchObject({ code: 0, stdout: "", stderr: "", fetchLlamado: 0 });
  });

  it("K4: KAIROS_SKIP_HOOK=1 → salida 0, silencio, sin fetch", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--hook"], dir, { home, env: { KAIROS_SKIP_HOOK: "1" } });
    expect(r).toMatchObject({ code: 0, stdout: "", stderr: "", fetchLlamado: 0 });
  });

  it("K5: existe <gitdir>/rebase-merge → salida 0, silencio, sin fetch", async () => {
    const { dir, home } = await repo();
    await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(join(dir, "kairos.json"), JSON.stringify({ version: 1, project_id: ID }));
    await writeFile(join(dir, "ROADMAP.md"), SIMPLE);
    await mkdir(join(dir, ".git", "rebase-merge"));
    const r = await ejecutarH1(["push", "--hook"], dir, { home, git: gitReal(home) });
    expect(r).toMatchObject({ code: 0, stdout: "", stderr: "", fetchLlamado: 0 });
  });

  it("K5b: existe <gitdir>/rebase-apply → salida 0, silencio, sin fetch", async () => {
    const { dir, home } = await repo();
    await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(join(dir, "kairos.json"), JSON.stringify({ version: 1, project_id: ID }));
    await writeFile(join(dir, "ROADMAP.md"), SIMPLE);
    await mkdir(join(dir, ".git", "rebase-apply"));
    const r = await ejecutarH1(["push", "--hook"], dir, { home, git: gitReal(home) });
    expect(r).toMatchObject({ code: 0, stdout: "", stderr: "", fetchLlamado: 0 });
  });

  it("control de K5: el mismo repo sin rebase sí envía", async () => {
    const { dir, home } = await repo();
    await guardarCredenciales(home, { [`${ORIGEN}#${ID}`]: TOKEN });
    const { writeFile } = await import("node:fs/promises");
    await writeFile(join(dir, "kairos.json"), JSON.stringify({ version: 1, project_id: ID }));
    await writeFile(join(dir, "ROADMAP.md"), SIMPLE);
    git(["add", "-A"], dir, home);
    git(["commit", "-q", "-m", "inicio"], dir, home);
    const r = await ejecutarH1(["push", "--hook"], dir, { home, git: gitReal(home), fetch: fetchFalso().fetch });
    expect(r).toMatchObject({ code: 0, stderr: "", fetchLlamado: 1 });
  });

  it("K6: ROADMAP con 3 avisos del lector; 201 → stderr vacío", async () => {
    const roadmap = [
      "---",
      "proyecto: Demo",
      "---",
      "## H0 — Base [límite 2027-02-30]",
      "- [x] Hecha",
      "## H1 — Otra [límite 2027-13-01]",
      "- [ ] Pendiente",
      "## H2 — Más [límite 2027-04-31]",
      "- [ ] Otra",
      "",
    ].join("\n");
    const { dir, home } = await vinculado(undefined, { "ROADMAP.md": roadmap });
    const control = await ejecutar(["status"], dir);
    expect(lineas(control.stderr).filter((l) => l.startsWith("Aviso:")).length, control.stderr).toBeGreaterThanOrEqual(3);
    const r = await ejecutarH1(["push", "--hook"], dir, { home, fetch: fetchFalso().fetch });
    expect(r).toMatchObject({ code: 0, stdout: "", stderr: "" });
  });

  it("K7 (S1): tiempo agotado → «no respondió en 5 s; no se sabe si recibió el envío»; salida 0; 1 línea", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--hook"], dir, { home, fetch: fetchFalso(() => Promise.reject(errorDeTiempo())).fetch });
    expect(r.code).toBe(0);
    // <motivo> = mensaje de S1 sin «Error: » ni el punto final.
    expect(unaLineaDeHook(r.stderr)).toContain(`${ORIGEN} no respondió en 5 s; no se sabe si recibió el envío.`);
    expect(r.stderr).not.toContain("No se envió nada");
  });

  it("K8: --dir app inexistente → salida 0; 1 línea con «no existe la carpeta «app»»", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--hook", "--dir", "app"], dir, { home });
    expect(r.code).toBe(0);
    expect(r.fetchLlamado).toBe(0);
    expect(unaLineaDeHook(r.stderr)).toContain("no existe la carpeta «app»");
  });

  it("--hook con 401 → salida 0 y una línea (siempre 0 con --hook)", async () => {
    const { dir, home } = await vinculado();
    const r = await ejecutarH1(["push", "--hook"], dir, { home, fetch: fetchFalso(() => errorJson(401, "unauthorized", "x")).fetch });
    expect(r.code).toBe(0);
    expect(unaLineaDeHook(r.stderr)).toContain("el servidor rechazó el token (401)");
  });

  it("--hook sin token → salida 0 y una línea, sin fetch", async () => {
    const dir = await proyecto();
    const home = await homeTemporal();
    const r = await ejecutarH1(["push", "--hook"], dir, { home });
    expect(r.code).toBe(0);
    expect(r.fetchLlamado).toBe(0);
    expect(unaLineaDeHook(r.stderr)).toContain("no hay token para el proyecto");
  });

  it("el envío del hook usa el mismo cuerpo que status --dry-run", async () => {
    const { dir, home } = await vinculado();
    const srv = fetchFalso();
    await ejecutarH1(["push", "--hook"], dir, { home, fetch: srv.fetch, now: AHORA });
    expect(srv.peticiones[0]!.body).toBe(await cuerpoDeStatus(dir));
  });
});
