// kairos hook install | uninstall (diseño h1-api.md §5.6; h1-api-seguridad.md H1-3 y «Hook»).
// Lo puro primero: el bloque y cómo se agrega o se quita. Después, la parte con git y el disco.
import { mkdir, realpath, unlink } from "node:fs/promises";
import { basename, dirname, isAbsolute, join, relative, sep } from "node:path";
import type { Command } from "./args.js";
import { CONFIG_FILE } from "./config.js";
import { consola } from "./consola.js";
import { credentialsPath, readCredentials } from "./credentials.js";
import { depsH1, type Deps, type DepsH1 } from "./deps.js";
import { findRoot, readRegularFile, writeAtomic } from "./io.js";
import { DEFAULT_SERVER } from "./server.js";
import { leerConfig } from "./snapshot-body.js";
import { CONTROL, sanitize } from "./text.js";
import { resolveToken } from "./token.js";

export const HOOK_START = "# >>> kairos-board >>>";
export const HOOK_END = "# <<< kairos-board <<<";

const SHEBANGS = new Set(["#!/bin/sh", "#!/usr/bin/env sh", "#!/bin/bash", "#!/usr/bin/env bash", "#!/bin/dash"]);
const LINEA_PROYECTO = /^ {4}kairos push --hook(?: --dir '([^'\\\x00-\x1f]+)')? \|\| true$/;
/** Un post-commit de más de 1 MiB no es algo que Kairos deba reescribir. */
const MAX_HOOK_BYTES = 1024 * 1024;

/** `.` primero y las demás en orden, sin repetir. */
function ordenar(dirs: string[]): string[] {
  const unicas = [...new Set(dirs)];
  const otras = unicas.filter((d) => d !== ".").sort();
  return unicas.includes(".") ? [".", ...otras] : otras;
}

/** Línea de push para una dir, citada con comillas simples (la dir ya se revisó: sin `'`, `\` ni control). */
export function hookCommand(dir: string): string {
  return dir === "." ? "kairos push --hook || true" : `kairos push --hook --dir '${dir}' || true`;
}

/** Líneas del bloque de §5.6 para las dirs en el orden dado, sin salto final. */
function lineasDelBloque(dirs: string[]): string[] {
  return [
    HOOK_START,
    "# Lo instaló «kairos hook install»; quítalo con «kairos hook uninstall». Nunca bloquea el commit.",
    'if [ "${KAIROS_SKIP_HOOK:-}" != "1" ]; then',
    "  if command -v kairos >/dev/null 2>&1; then",
    ...dirs.map((d) => `    ${hookCommand(d)}`),
    "  else",
    '    echo "Aviso: no se encontró «kairos» en el PATH; el avance no se envió." >&2',
    "  fi",
    "fi",
    HOOK_END,
  ];
}

/** Bloque de §5.6 con las dirs ordenadas; termina con salto de línea (decisión 5). */
export function renderHookBlock(dirs: string[]): string {
  return lineasDelBloque(ordenar(dirs)).join("\n") + "\n";
}

export type HookParse =
  | { kind: "none" }
  | { kind: "ours"; dirs: string[]; before: string; after: string }
  | { kind: "malformed" };

/**
 * Busca el bloque de Kairos: ninguno, uno bien formado, o mal formado (inicio sin fin, fin sin inicio, dos, o un
 * interior que no es exactamente el de la plantilla: decisión 3 de h1-revision.md, incluidas las líneas vacías).
 */
export function parseHook(text: string): HookParse {
  const lineas = text.split("\n");
  const inicios: number[] = [];
  const fines: number[] = [];
  lineas.forEach((l, i) => {
    const t = l.trim();
    if (t === HOOK_START) inicios.push(i);
    else if (t === HOOK_END) fines.push(i);
  });
  if (inicios.length === 0 && fines.length === 0) return { kind: "none" };
  const [ini] = inicios;
  const [fin] = fines;
  if (inicios.length !== 1 || fines.length !== 1 || ini === undefined || fin === undefined || fin < ini) return { kind: "malformed" };

  const interior = lineas.slice(ini + 1, fin).map((l) => l.replace(/\r$/, ""));
  const dirs: string[] = [];
  for (const l of interior) {
    const m = LINEA_PROYECTO.exec(l);
    if (m !== null) dirs.push(m[1] ?? ".");
  }
  const esperado = lineasDelBloque(dirs).slice(1, -1);
  if (interior.length !== esperado.length || interior.some((l, i) => l !== esperado[i])) return { kind: "malformed" };
  const before = lineas.slice(0, ini).map((l) => l + "\n").join("");
  const after = lineas.slice(fin + 1).join("\n");
  return { kind: "ours", dirs, before, after };
}

function primeraLinea(text: string): string {
  return (text.split("\n")[0] ?? "").replace(/\r$/, "").trimEnd();
}

/** true si alguna línea es un `exit` (el bloque, al final, podría no ejecutarse). */
export function hasExit(text: string): boolean {
  return text.split("\n").some((l) => /^\s*exit\b/.test(l));
}

export function addToHook(
  text: string | null,
  dir: string,
): { text: string; result: "created" | "appended" | "already" } | { error: "crlf" | "not_sh" | "malformed" } {
  if (text === null) return { text: "#!/bin/sh\n" + renderHookBlock([dir]), result: "created" };
  // Decisión 4: con CRLF en la primera línea git no puede ejecutar el script.
  if ((text.split("\n")[0] ?? "").endsWith("\r")) return { error: "crlf" };
  if (!SHEBANGS.has(primeraLinea(text))) return { error: "not_sh" };
  const p = parseHook(text);
  if (p.kind === "malformed") return { error: "malformed" };
  if (p.kind === "ours") {
    if (p.dirs.includes(dir)) return { text, result: "already" };
    return { text: p.before + renderHookBlock([...p.dirs, dir]) + p.after, result: "appended" };
  }
  const base = text.endsWith("\n") ? text : text + "\n";
  return { text: base + "\n" + renderHookBlock([dir]), result: "appended" };
}

export function removeFromHook(
  text: string,
  dir: string,
): { text: string | null; result: "removed" | "deleted" | "absent" } | { error: "malformed" } {
  const p = parseHook(text);
  if (p.kind === "malformed") return { error: "malformed" };
  if (p.kind === "none" || !p.dirs.includes(dir)) return { text, result: "absent" };
  const quedan = p.dirs.filter((d) => d !== dir);
  if (quedan.length > 0) return { text: p.before + renderHookBlock(quedan) + p.after, result: "removed" };

  // Sin líneas: fuera el bloque entero y la línea vacía justo anterior, si existe.
  const antes = p.before.endsWith("\n\n") ? p.before.slice(0, -1) : p.before;
  const nuevo = antes + p.after;
  if (/^(#![^\n]*)?\s*$/.test(nuevo)) return { text: null, result: "deleted" };
  return { text: nuevo, result: "removed" };
}

// --- Parte con git y el disco ---

const SIN_GIT = "esta carpeta no está en un repo git; el hook necesita git. Usa «kairos push» a mano o desde tu CI.";
const INCOMPLETO = (ruta: string) => `el bloque de Kairos en ${ruta} está incompleto; corrígelo o bórralo a mano.`;

/** Salida de git sin el salto final (las rutas pueden tener espacios al final, así que no se usa trim). */
const linea = (s: string | null): string | null => {
  if (s === null) return null;
  const l = s.replace(/\r?\n$/, "");
  return l === "" ? null : l;
};

async function realOFalla(ruta: string): Promise<string | null> {
  try {
    return await realpath(ruta);
  } catch {
    return null;
  }
}

/** `~/…` si la ruta está en la carpeta personal. */
function conTilde(ruta: string, home: string): string {
  if (home !== "" && (ruta === home || ruta.startsWith(home + sep))) return "~" + ruta.slice(home.length).split(sep).join("/");
  return ruta;
}

interface Repo {
  top: string;
  common: string;
  hooksDir: string;
}

/** Los tres `rev-parse` de §5.6, con el GitRunner de H0 (-C, cwd seguro, sin GIT_*). Nunca status ni diff. */
async function leerRepo(deps: DepsH1, root: string): Promise<Repo | null> {
  const top = linea(await deps.git(["rev-parse", "--show-toplevel"], root));
  if (top === null) return null;
  const common = linea(await deps.git(["rev-parse", "--path-format=absolute", "--git-common-dir"], root));
  const hooksDir = linea(await deps.git(["rev-parse", "--path-format=absolute", "--git-path", "hooks"], root));
  if (common === null || hooksDir === null || !isAbsolute(common) || !isAbsolute(hooksDir)) return null;
  return { top, common, hooksDir };
}

/**
 * H1-3: la carpeta de hooks debe ser exactamente `realpath(common)/hooks`, sin comparar prefijos. Si todavía no
 * existe, se resuelve su carpeta padre. Devuelve la ruta real, o null si queda fuera (core.hooksPath, husky…).
 */
async function hooksDentroDeGit(repo: Repo): Promise<string | null> {
  const common = await realOFalla(repo.common);
  if (common === null) return null;
  const esperado = join(common, "hooks");
  let real = await realOFalla(repo.hooksDir);
  if (real === null) {
    const padre = await realOFalla(dirname(repo.hooksDir));
    if (padre === null) return null;
    real = join(padre, basename(repo.hooksDir));
  }
  return real === esperado ? real : null;
}

export async function runHook(cmd: Extract<Command, { kind: "hook" }>, depsBase: Deps): Promise<number> {
  const deps = depsH1(depsBase);
  const c = consola(deps.stderr);
  const { root, configPath } = await findRoot(deps.cwd);

  const repo = await leerRepo(deps, root);
  if (repo === null) {
    c.error(SIN_GIT);
    return 1;
  }
  const realTop = await realOFalla(repo.top);
  const realRoot = await realOFalla(root);
  if (realTop === null || realRoot === null) {
    c.error(SIN_GIT);
    return 1;
  }
  const rel = relative(realTop, realRoot);
  if (rel.startsWith("..") || isAbsolute(rel)) {
    c.error(SIN_GIT);
    return 1;
  }
  const dir = rel === "" ? "." : rel.split(sep).join("/");
  const home = deps.homedir();

  // install exige un proyecto vinculado; uninstall solo necesita saber qué línea quitar.
  let projectId: string | undefined;
  let server = DEFAULT_SERVER;
  if (cmd.action === "install") {
    if (configPath === null) {
      c.error(`no hay ${CONFIG_FILE}; corre «kairos init» primero.`);
      return 1;
    }
    const config = await leerConfig(c, root, configPath);
    if (!config.ok) return config.code;
    if (config.value.project_id === undefined) {
      c.error("este proyecto no está vinculado; usa «kairos link <id>» antes de instalar el hook.");
      return 1;
    }
    projectId = config.value.project_id;
    server = config.value.server ?? DEFAULT_SERVER;
  }

  // R5: la línea manual solo se muestra si la ruta se puede citar; si no, se omite entera.
  const citable = !(dir.includes("'") || dir.includes("\\") || CONTROL.test(dir));
  const manual = citable ? `kairos push --hook${dir === "." ? "" : ` --dir '${sanitize(dir)}'`} || true` : null;
  const hooksDir = await hooksDentroDeGit(repo);
  if (hooksDir === null) {
    if (cmd.action === "uninstall") {
      // Kairos nunca instala fuera de .git: no hay nada suyo que quitar ahí.
      deps.stdout("No hay hook de Kairos para este proyecto en este repo.\n");
      return 0;
    }
    c.error(
      `los hooks de este repo están en «${sanitize(conTilde(repo.hooksDir, home))}» (core.hooksPath), fuera de .git; ` +
        `Kairos no instala hooks ahí.${manual !== null ? ` Agrega a mano a tu post-commit: ${manual}` : ""}`,
    );
    return 1;
  }

  if (cmd.action === "install" && !citable) {
    c.error("la ruta del proyecto tiene caracteres que el hook no puede citar.");
    return 1;
  }

  const archivo = join(hooksDir, "post-commit");
  const relArchivo = relative(realTop, archivo);
  const mostrado = sanitize(
    relArchivo.startsWith("..") || isAbsolute(relArchivo) ? conTilde(archivo, home) : relArchivo.split(sep).join("/"),
  );

  const leido = await readRegularFile(archivo, MAX_HOOK_BYTES);
  let texto: string | null = null;
  let modo = 0o755;
  if (!leido.ok) {
    switch (leido.reason) {
      case "missing":
        break;
      case "symlink":
        c.error(`${mostrado} es un enlace simbólico; Kairos no lo modifica.`);
        return 1;
      case "not-file":
        c.error(`${mostrado} no es un archivo; Kairos no lo modifica.`);
        return 1;
      case "too-big":
        c.error(`${mostrado} pesa más de 1 MiB; Kairos no lo modifica.`);
        return 1;
      case "read":
        c.error(`no se pudo leer ${mostrado}: ${sanitize(leido.detail)}.`);
        return 1;
    }
  } else {
    texto = leido.bytes.toString("utf8");
    modo = leido.mode & 0o7777;
  }

  if (cmd.action === "uninstall") {
    if (texto === null) {
      deps.stdout("No hay hook de Kairos para este proyecto en este repo.\n");
      return 0;
    }
    const r = removeFromHook(texto, dir);
    if ("error" in r) {
      c.error(INCOMPLETO(mostrado));
      return 1;
    }
    if (r.result === "absent") {
      deps.stdout("No hay hook de Kairos para este proyecto en este repo.\n");
      return 0;
    }
    if (r.text === null) {
      await unlink(archivo);
      deps.stdout(`Hook de Kairos quitado; ${mostrado} se borró porque solo tenía el bloque de Kairos.\n`);
      return 0;
    }
    await writeAtomic(archivo, r.text, modo);
    deps.stdout(`Hook de Kairos quitado de ${mostrado}.\n`);
    return 0;
  }

  // install
  if (texto !== null && deps.platform !== "win32" && (modo & 0o100) === 0) {
    c.error(
      `${mostrado} existe pero no es ejecutable (git lo ignora); Kairos no lo activa por ti. Hazlo ejecutable o bórralo y vuelve a intentarlo.`,
    );
    return 1;
  }
  const r = addToHook(texto, dir);
  if ("error" in r) {
    if (r.error === "crlf") c.error(`${mostrado} tiene finales de línea CRLF; git no puede ejecutarlo. Conviértelo a LF.`);
    else if (r.error === "not_sh") c.error(`${mostrado} no es un script de sh${manual !== null ? `; agrega a mano: ${manual}` : "."}`);
    else c.error(INCOMPLETO(mostrado));
    return 1;
  }

  if (r.result === "already") {
    deps.stdout("El hook ya estaba instalado para este proyecto.\n");
    return 0;
  }
  if (r.result === "created") {
    await mkdir(hooksDir, { recursive: true });
    await writeAtomic(archivo, r.text, 0o755);
  } else {
    await writeAtomic(archivo, r.text, modo);
  }

  if (r.result === "appended" && texto !== null && parseHook(texto).kind === "none" && hasExit(texto)) {
    c.aviso("tu post-commit tiene «exit»; si se ejecuta antes del bloque de Kairos, el avance no se enviará.");
  }
  if (projectId !== undefined && !(await hayToken(deps, server, projectId))) {
    c.aviso("no hay token para este proyecto en esta máquina; el hook no enviará nada hasta que uses «kairos link».");
  }
  deps.stdout(
    r.result === "created"
      ? `Hook instalado en ${mostrado}. Cada commit enviará el avance de «${projectId ?? ""}» sin bloquear el commit. Quítalo con «kairos hook uninstall».\n`
      : "Hook agregado al post-commit existente; tu contenido no se tocó.\n",
  );
  return 0;
}

/** true si push encontraría un token (KAIROS_TOKEN atado a este servidor o la entrada exacta en credentials.json). */
async function hayToken(deps: DepsH1, server: string, projectId: string): Promise<boolean> {
  let tokens: Record<string, string> = {};
  const delEntorno = deps.env["KAIROS_TOKEN"];
  if (delEntorno === undefined || delEntorno === "") {
    try {
      const leidas = await readCredentials(credentialsPath(deps.env, deps.platform, deps.homedir()), deps.platform);
      if (leidas.ok) tokens = leidas.tokens;
    } catch {
      return false;
    }
  }
  return resolveToken({ server, projectId, env: deps.env, tokens }).ok;
}
