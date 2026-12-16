// kairos link <project_id> [--server <url>] (diseño h1-api.md §5.4; h1-api-seguridad.md H1-1).
// No contacta al servidor (D13) y el token nunca sale en un mensaje.
import { realpath, stat } from "node:fs/promises";
import { join, sep } from "node:path";
import type { Command } from "./args.js";
import { CONFIG_FILE, parseConfigObject, serializeConfigPreserving } from "./config.js";
import { consola } from "./consola.js";
import { CredentialsError, credentialKey, credentialsPath, saveToken } from "./credentials.js";
import { depsH1, type Deps } from "./deps.js";
import { findRoot, readConfigBytes, writeAtomic } from "./io.js";
import { DEFAULT_SERVER, PROJECT_TOKEN_RE, parseServer, serverOrigin } from "./server.js";
import { leerConfig } from "./snapshot-body.js";
import { sanitize } from "./text.js";

export const TOKEN_PROMPT = "Pega el token del proyecto (empieza con kbt_; no se mostrará): ";
const MAX_STDIN = 1024;

/** `~/…` si la ruta está en la carpeta personal (§5.4 paso 7). */
function conTilde(ruta: string, home: string): string {
  if (home !== "" && ruta.startsWith(home + sep)) return "~/" + ruta.slice(home.length + 1).split(sep).join("/");
  return ruta;
}

export async function runLink(cmd: Extract<Command, { kind: "link" }>, depsBase: Deps): Promise<number> {
  const deps = depsH1(depsBase);
  const c = consola(deps.stderr);

  // 2. Hace falta kairos.json en la raíz.
  const { root, configPath } = await findRoot(deps.cwd);
  if (configPath === null) {
    c.error(`no hay ${CONFIG_FILE}; corre «kairos init» primero.`);
    return 1;
  }
  const config = await leerConfig(c, root, configPath);
  if (!config.ok) return config.code;

  // 3. El servidor sale de --server o del de por defecto; nunca de kairos.json (H1-1).
  let server = DEFAULT_SERVER;
  if (cmd.server !== undefined) {
    const s = parseServer(cmd.server);
    if (!s.ok) {
      // args.ts ya lo valida; esto solo protege a quien llame a runLink directamente.
      c.uso("--server debe ser una URL https:// sin usuario, query ni fragmento (o http://localhost para pruebas).");
      return 2;
    }
    server = s.url;
  }
  const origin = serverOrigin(server);
  if (cmd.server === undefined && config.value.server !== undefined) {
    const delConfig = serverOrigin(config.value.server);
    if (delConfig !== origin) {
      c.error(
        `kairos.json apunta a «${sanitize(delConfig)}», pero el token es para «${origin}». Usa --server <url> si ese es tu servidor. No se guardó nada.`,
      );
      return 1;
    }
  }

  // 4. El token: sin eco con TTY, o de stdin (hasta 1 KiB).
  let token: string;
  if (deps.stdin.isTTY) {
    const leido = await deps.stdin.readSecret(TOKEN_PROMPT);
    if (leido === null) return 130;
    token = leido.trim();
  } else {
    token = (await deps.stdin.readAll(MAX_STDIN)).trim();
  }
  if (!PROJECT_TOKEN_RE.test(token)) {
    c.error("eso no parece un token de Kairos (empieza con «kbt_» y tiene 47 caracteres). No se guardó nada.");
    return 1;
  }

  // Lee kairos.json otra vez para conservar sus claves tal cual (la validación ya pasó).
  const leido = await readConfigBytes(root);
  if (!leido.ok) {
    c.error(`no se pudo leer ${CONFIG_FILE} otra vez; no se guardó nada.`);
    return 1;
  }
  const original = parseConfigObject(leido.bytes.toString("utf8"));

  // 5. credentials.json.
  let ruta: string;
  try {
    ruta = credentialsPath(deps.env, deps.platform, deps.homedir());
    const notas = await saveToken(ruta, credentialKey(origin, cmd.projectId), token, deps.platform);
    for (const n of notas) c.aviso(n);
  } catch (e) {
    if (!(e instanceof CredentialsError)) throw e;
    c.error(e.message);
    return 1;
  }

  // 6. kairos.json: project_id y, si se pasó --server, server (o se quita si es el de por defecto).
  const patch: { server?: string | null; project_id: string } = { project_id: cmd.projectId };
  if (cmd.server !== undefined) patch.server = server === DEFAULT_SERVER ? null : server;
  const destino = await realpath(join(root, CONFIG_FILE));
  const modo = (await stat(destino)).mode & 0o7777;
  await writeAtomic(destino, serializeConfigPreserving(original, patch), modo);
  const viejo = config.value.project_id;
  if (viejo !== undefined && viejo !== cmd.projectId) {
    c.aviso(`kairos.json apuntaba a «${sanitize(viejo)}»; ahora apunta a «${cmd.projectId}».`);
  }

  // 7. Resumen, sin el token.
  deps.stdout(
    `Listo: este proyecto envía a ${origin} como «${cmd.projectId}». El token quedó en ${sanitize(conTilde(ruta, deps.homedir()))}. Pruébalo con «kairos push».\n`,
  );
  return 0;
}
