// De dónde sale el token, puro (diseño h1-api.md §5.3; cli-h0-seguridad.md §2). Nunca se imprime el token.
import { credentialKey } from "./credentials.js";
import { DEFAULT_SERVER, PROJECT_TOKEN_RE, parseServer, serverOrigin } from "./server.js";

export type TokenResult = { ok: true; token: string; source: "env" | "file" } | { ok: false; message: string };

/**
 * Orden de §5.3: KAIROS_TOKEN (atado al servidor por defecto o a KAIROS_SERVER) y después credentials.json con la
 * clave exacta `<origin>#<project_id>`. Los mensajes van sin «Error: ».
 */
export function resolveToken(a: {
  server: string;
  projectId?: string;
  env: Record<string, string | undefined>;
  tokens: Record<string, string>;
}): TokenResult {
  const origin = serverOrigin(a.server);
  const delEntorno = a.env["KAIROS_TOKEN"];
  if (delEntorno !== undefined && delEntorno !== "") {
    if (!PROJECT_TOKEN_RE.test(delEntorno)) {
      return { ok: false, message: "KAIROS_TOKEN no tiene el formato de un token de Kairos. No se envió nada." };
    }
    const crudo = a.env["KAIROS_SERVER"];
    let servidorDelToken = DEFAULT_SERVER;
    if (crudo !== undefined && crudo !== "") {
      const s = parseServer(crudo);
      if (!s.ok) {
        return {
          ok: false,
          message:
            "KAIROS_SERVER debe ser una URL https:// sin usuario, query ni fragmento (o http://localhost para pruebas). No se envió nada.",
        };
      }
      servidorDelToken = s.url;
    }
    const originDelToken = serverOrigin(servidorDelToken);
    if (originDelToken !== origin) {
      return {
        ok: false,
        message: `kairos.json apunta a «${origin}», pero KAIROS_TOKEN es para «${originDelToken}». No se envió nada.`,
      };
    }
    return { ok: true, token: delEntorno, source: "env" };
  }

  if (a.projectId !== undefined) {
    const clave = credentialKey(origin, a.projectId);
    const guardado = Object.hasOwn(a.tokens, clave) ? a.tokens[clave] : undefined;
    if (guardado !== undefined) return { ok: true, token: guardado, source: "file" };
  }
  const id = a.projectId ?? "<id>";
  return {
    ok: false,
    message: `no hay token para el proyecto «${id}» en ${origin}. Usa «kairos link ${id}» o define KAIROS_TOKEN. No se envió nada.`,
  };
}
