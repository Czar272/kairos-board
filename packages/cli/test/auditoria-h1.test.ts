// Auditoría de H1 del CLI (kairos-tester, modo 2): fallos encontrados atacando `kairos push` desde fuera.
// Fuente de verdad: .claude/disenos/h1-api.md §5.5 y h1-api-seguridad.md. No se leyó src/ para decidir el esperado.
import { afterEach, describe, expect, it } from "vitest";
import { lineas, limpiarTemporales } from "./ayuda.js";
import { ID, TOKEN, ejecutarH1, escuchar, guardarCredenciales, homeTemporal, proyecto } from "./ayuda-h1.js";

afterEach(async () => {
  await limpiarTemporales();
});

describe("auditoría: servidor que envía las cabeceras y nunca termina el cuerpo", () => {
  // §5.5 paso 8: el envío lleva `signal: AbortSignal.timeout(15000)` (5000 con --hook), y la tabla de respuestas
  // dice «tiempo agotado → salida 3, `Error: <origin> no respondió en <15|5> s.`». D15: el hook «no cuelga».
  // Con el CLI compilado contra un servidor local que responde `201` y deja el cuerpo abierto, `kairos push` no
  // termina nunca (se mató a los 90 s), mientras que `kairos push --hook` sí termina a los 5 s. Un proxy o un
  // servidor colgado deja colgado al usuario (y a un job de CI) sin límite.
  // Decisión 5 de h1-revision.md: con cabeceras 2xx recibidas, el tiempo agotado es un aviso con salida 0.
  it("push sin --hook termina a los 15 s (salida 0, aviso de decisión 5) aunque el cuerpo de la respuesta no llegue a cerrarse", async () => {
    const s = await escuchar((q, res) => {
      q.resume();
      res.writeHead(201, { "Content-Type": "application/json; charset=utf-8" });
      res.write('{"status":"created"'); // y nunca se cierra
    });
    try {
      const server = `http://127.0.0.1:${s.puerto}/api`;
      const dir = await proyecto({ version: 1, project_id: ID, server });
      const home = await homeTemporal();
      await guardarCredenciales(home, { [`http://127.0.0.1:${s.puerto}#${ID}`]: TOKEN });
      const t0 = Date.now();
      const r = await Promise.race([
        ejecutarH1(["push"], dir, { home, fetch: globalThis.fetch }),
        new Promise<"colgado">((ok) => setTimeout(() => ok("colgado"), 25_000)),
      ]);
      expect(r, "kairos push siguió esperando más de 25 s").not.toBe("colgado");
      if (r === "colgado") return;
      expect(Date.now() - t0).toBeLessThan(20_000);
      expect(r.code).toBe(0);
      expect(lineas(r.stderr)).toContain(`Aviso: http://127.0.0.1:${s.puerto} aceptó el envío pero no terminó de responder en 15 s.`);
    } finally {
      s.server.closeAllConnections();
      await s.cerrar();
    }
  }, 40_000);
});
