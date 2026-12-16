// credentials.json: dónde vive, lectura segura y escritura atómica (diseño h1-api.md §5.3; H1-6; cli-h0-seguridad §2).
// El token nunca aparece en un mensaje: los errores de JSON dan solo línea y columna.
import { mkdir, open, rm, stat } from "node:fs/promises";
import { dirname, posix, win32 } from "node:path";
import { readRegularFile, writeAtomic } from "./io.js";
import { jsonErrorOffset, lineColumn } from "./json.js";
import { sanitize } from "./text.js";

export const MAX_CREDENTIALS_BYTES = 64 * 1024;

/** No se pudo leer o escribir credentials.json. El mensaje va sin «Error: » y ya saneado. */
export class CredentialsError extends Error {
  override name = "CredentialsError";
}

/**
 * Ruta de credentials.json (§5.3 y H1-6). Windows: `%APPDATA%\kairos\credentials.json` si APPDATA es absoluta; si
 * no, `<home>\AppData\Roaming\kairos\credentials.json`. En los demás: `$XDG_CONFIG_HOME/kairos/credentials.json` si
 * es absoluta; si no, `~/.config/kairos/credentials.json` (también en macOS).
 */
export function credentialsPath(env: Record<string, string | undefined>, platform: NodeJS.Platform, home: string): string {
  if (platform === "win32") {
    const appdata = env["APPDATA"];
    if (appdata !== undefined && appdata !== "" && win32.isAbsolute(appdata)) return win32.join(appdata, "kairos", "credentials.json");
    if (home === "" || !win32.isAbsolute(home)) {
      throw new CredentialsError("no se encontró la carpeta personal para guardar credentials.json; define APPDATA con una ruta absoluta.");
    }
    return win32.join(home, "AppData", "Roaming", "kairos", "credentials.json");
  }
  const xdg = env["XDG_CONFIG_HOME"];
  if (xdg !== undefined && xdg !== "" && posix.isAbsolute(xdg)) return posix.join(xdg, "kairos", "credentials.json");
  if (home === "" || !posix.isAbsolute(home)) {
    throw new CredentialsError("no se encontró la carpeta personal para guardar credentials.json; define XDG_CONFIG_HOME con una ruta absoluta.");
  }
  return posix.join(home, ".config", "kairos", "credentials.json");
}

export function credentialKey(origin: string, projectId: string): string {
  return `${origin}#${projectId}`;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Interpreta el texto de credentials.json, puro. `ruta` ya va saneada. */
export function parseCredentials(texto: string, ruta: string): { ok: true; tokens: Record<string, string> } | { ok: false; message: string } {
  let dato: unknown;
  try {
    dato = JSON.parse(texto);
  } catch {
    const { line, column } = lineColumn(texto, jsonErrorOffset(texto) ?? 0);
    return { ok: false, message: `${ruta} no es JSON válido (línea ${line}, columna ${column}).` };
  }
  const formato = { ok: false as const, message: `${ruta} tiene un formato que esta versión del CLI no entiende.` };
  if (!esObjeto(dato) || dato["version"] !== 1 || !esObjeto(dato["tokens"])) return formato;
  const tokens: Record<string, string> = {};
  for (const [k, v] of Object.entries(dato["tokens"])) {
    if (typeof v !== "string") return formato;
    tokens[k] = v;
  }
  return { ok: true, tokens };
}

/**
 * Lee credentials.json. Si no existe, es ok con `{}`. Debe ser un archivo regular, no un enlace, de 64 KiB o menos.
 * En POSIX avisa si el archivo o su carpeta los pueden leer otros usuarios (`notes`, sin «Aviso: »).
 */
export async function readCredentials(
  path: string,
  platform: NodeJS.Platform = process.platform,
): Promise<{ ok: true; tokens: Record<string, string>; notes: string[] } | { ok: false; message: string }> {
  const ruta = sanitize(path);
  const r = await readRegularFile(path, MAX_CREDENTIALS_BYTES);
  if (!r.ok) {
    if (r.reason === "missing") return { ok: true, tokens: {}, notes: [] };
    if (r.reason === "read") return { ok: false, message: `no se pudo leer ${ruta}: ${sanitize(r.detail)}.` };
    return { ok: false, message: `${ruta} no es un archivo normal; Kairos no lo usa.` };
  }
  const p = parseCredentials(r.bytes.toString("utf8").replace(/^\uFEFF/, ""), ruta);
  if (!p.ok) return p;

  const notes: string[] = [];
  if (platform !== "win32") {
    if ((r.mode & 0o077) !== 0) notes.push(`${ruta} lo pueden leer otros usuarios; corrígelo con «chmod 600 ${ruta}».`);
    const carpeta = dirname(path);
    try {
      if (((await stat(carpeta)).mode & 0o077) !== 0) {
        const c = sanitize(carpeta);
        notes.push(`${c} lo pueden leer otros usuarios; corrígelo con «chmod 700 ${c}».`);
      }
    } catch {
      // Sin carpeta legible no hay nada que avisar: el archivo ya se leyó.
    }
  }
  return { ok: true, tokens: p.tokens, notes };
}

export function serializeCredentials(tokens: Record<string, string>): string {
  return JSON.stringify({ version: 1, tokens }, null, 2) + "\n";
}

/** Decisión 2 de h1-revision.md: candado de escritura de credentials.json. */
const ESPERA_CANDADO_MS = 2000;
const PAUSA_CANDADO_MS = 50;
const CANDADO_ABANDONADO_MS = 30_000;
const CANDADO_OCUPADO = "otro kairos está escribiendo las credenciales; inténtalo de nuevo.";

const codigo = (e: unknown): string | undefined =>
  typeof e === "object" && e !== null && "code" in e && typeof e.code === "string" ? e.code : undefined;

/**
 * Crea `<ruta>.lock` con `wx`, reintentando hasta ~2 s. Un candado de más de 30 s se da por abandonado y se
 * reemplaza. Devuelve la función que lo suelta; lanza CredentialsError si otro proceso lo tiene.
 */
async function tomarCandado(path: string): Promise<() => Promise<void>> {
  const candado = `${path}.lock`;
  const limite = Date.now() + ESPERA_CANDADO_MS;
  for (;;) {
    try {
      const fh = await open(candado, "wx", 0o600);
      await fh.close();
      return () => rm(candado, { force: true });
    } catch (e) {
      if (codigo(e) !== "EEXIST") {
        const detalle = (e instanceof Error ? e.message : String(e)).replace(/\.$/, "");
        throw new CredentialsError(`no se pudo guardar ${sanitize(path)}: ${sanitize(detalle)}.`);
      }
    }
    try {
      if (Date.now() - (await stat(candado)).mtimeMs > CANDADO_ABANDONADO_MS) {
        await rm(candado, { force: true });
        continue;
      }
    } catch {
      // Se soltó entre el intento y el stat: se reintenta enseguida.
      continue;
    }
    if (Date.now() >= limite) throw new CredentialsError(CANDADO_OCUPADO);
    await new Promise((ok) => setTimeout(ok, PAUSA_CANDADO_MS));
  }
}

/**
 * Guarda el token con la clave dada y conserva las demás entradas. Carpeta con modo 0700 y archivo 0600, reemplazado
 * de forma atómica, todo bajo el candado `credentials.json.lock` (lectura incluida, para no perder entradas de otro
 * `link` simultáneo). Devuelve los avisos de la lectura previa. Lanza CredentialsError si el archivo actual no se
 * puede usar (por ejemplo, si es un enlace) o si otro proceso tiene el candado.
 */
export async function saveToken(path: string, key: string, token: string, platform: NodeJS.Platform = process.platform): Promise<string[]> {
  try {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  } catch (e) {
    const detalle = (e instanceof Error ? e.message : String(e)).replace(/\.$/, "");
    throw new CredentialsError(`no se pudo guardar ${sanitize(path)}: ${sanitize(detalle)}.`);
  }
  const soltar = await tomarCandado(path);
  try {
    const previo = await readCredentials(path, platform);
    if (!previo.ok) throw new CredentialsError(previo.message);
    const tokens = { ...previo.tokens, [key]: token };
    try {
      await writeAtomic(path, serializeCredentials(tokens), 0o600);
    } catch (e) {
      const detalle = (e instanceof Error ? e.message : String(e)).replace(/\.$/, "");
      throw new CredentialsError(`no se pudo guardar ${sanitize(path)}: ${sanitize(detalle)}.`);
    }
    return previo.notes;
  } finally {
    await soltar();
  }
}
