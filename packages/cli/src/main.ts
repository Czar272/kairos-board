// Orquesta los comandos. Recibe todo lo externo en `deps`; solo cli.ts conecta esto con `process`.
import { lstat, rm, stat, writeFile } from "node:fs/promises";
import { basename, join, resolve } from "node:path";
import type { Detail, Snapshot } from "@kairos-board/roadmap";
import { parseCommand, UsageError, type Command } from "./args.js";
import { CONFIG_FILE, ConfigError, DEFAULT_CONFIG, MAX_TRACKS, normalizeTrackPath, parseConfig, serializeConfig, type KairosConfig } from "./config.js";
import {
  findConfigDir,
  findRoot,
  gitCommit,
  hasGit,
  readConfigBytes,
  readTracks,
  TrackReadError,
  trackProblemMessage,
  type GitRunner,
  type TrackRead,
} from "./io.js";
import { checkSnapshot } from "./limits.js";
import { renderInitReport, renderMismatch, renderProblems, renderSnapshotJson, renderStatus } from "./render.js";
import { buildSnapshot, type TrackSource } from "./snapshot.js";
import { sanitize, sanitizeLines } from "./text.js";
import { localDate } from "./time.js";
import { roadmapTemplate, validateProjectName } from "./template.js";
import { CLI_VERSION } from "./version.js";

export interface Deps {
  cwd: string;
  now: () => Date;
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  git: GitRunner;
  env: Record<string, string | undefined>;
}

const LINEA_AYUDA = "Usa «kairos --help» para ver las opciones.";

const AYUDA = `kairos: calcula el avance de tus ROADMAP.md y te muestra lo que se enviaría a tu tablero.

Uso:
  kairos init [--project <nombre>] [--detail summary|full] [--track <ruta>]...
      Crea ROADMAP.md (si falta) y kairos.json en la carpeta actual.
  kairos status [--dry-run] [--detail summary|full] [--today AAAA-MM-DD]
      Muestra el avance. Con --dry-run imprime el JSON exacto que se enviaría.
  kairos --help | -h
  kairos --version | -v

Formato del ROADMAP: https://github.com/Czar272/kairos-board/blob/main/spec/roadmap-v1.md
`;

/** Salida de un paso: o sigue con un valor, o termina con un código (los mensajes ya se imprimieron). */
type Paso<T> = { ok: true; value: T } | { ok: false; code: number };
const salir = (code: number): { ok: false; code: number } => ({ ok: false, code });

/**
 * Escritor de stderr: pone los prefijos (decisión 7) y sanea otra vez lo que se imprime (seguridad §4). Los valores
 * del usuario ya llegan saneados con `sanitize` (B1); `sanitizeLines` solo respeta los saltos que pone el CLI.
 */
function consola(deps: Deps) {
  const escribir = (s: string) => deps.stderr(sanitizeLines(s));
  return {
    error: (m: string) => escribir(`Error: ${m}\n`),
    aviso: (m: string) => escribir(`Aviso: ${m}\n`),
    crudo: escribir,
    uso: (m: string) => escribir(`Error: ${m}\n${LINEA_AYUDA}\n`),
  };
}
type Consola = ReturnType<typeof consola>;

/** Desfase local en minutos al este de UTC. Sale de `now.getTimezoneOffset()` (decisión 5): la zona la fija TZ. */
const desfase = (now: Date) => -now.getTimezoneOffset();

export async function main(argv: string[], deps: Deps): Promise<number> {
  const c = consola(deps);
  let cmd: Command;
  try {
    cmd = parseCommand(argv);
  } catch (e) {
    if (e instanceof UsageError) {
      c.uso(e.message);
      return 2;
    }
    throw e;
  }

  try {
    switch (cmd.kind) {
      case "help":
        deps.stdout(AYUDA);
        return 0;
      case "version":
        deps.stdout(`kairos-board ${CLI_VERSION}\n`);
        return 0;
      case "init":
        return await runInit(cmd, deps);
      case "status":
        return await runStatus(cmd, deps);
    }
  } catch (e) {
    if (e instanceof UsageError) {
      c.uso(e.message);
      return 2;
    }
    const m = sanitize((e instanceof Error ? e.message : String(e)).replace(/\.$/, ""));
    c.crudo(`Error inesperado: ${m}.\n`);
    if (deps.env["KAIROS_DEBUG"] === "1" && e instanceof Error && e.stack) c.crudo(e.stack + "\n");
    return 1;
  }
}

// --- Piezas compartidas por init y status ---

/**
 * Lee las pistas. Dos rutas al mismo archivo salen con 1 si vienen de kairos.json y con 2 (error de uso, con la
 * línea de ayuda) si vienen de --track (auditoría, ambigüedad 1).
 */
async function leerPistas(
  c: Consola,
  root: string,
  files: string[],
  missing: (f: string) => string,
  origen: "config" | "opcion",
): Promise<Paso<TrackRead[]>> {
  try {
    return { ok: true, value: await readTracks(root, files) };
  } catch (e) {
    if (!(e instanceof TrackReadError)) throw e;
    for (const p of e.problems) c.error(trackProblemMessage(p, missing));
    if (origen === "opcion" && e.problems.some((p) => p.kind === "same")) {
      c.crudo(`${LINEA_AYUDA}\n`);
      return salir(2);
    }
    return salir(1);
  }
}

/** Imprime los avisos del lector y las notas del CLI, en ese orden. */
function avisar(c: Consola, snapshot: Snapshot, notes: string[]): void {
  for (const w of snapshot.warnings) c.aviso(`${sanitize(w.file)}:${w.line}: ${sanitize(w.message)}`);
  for (const n of notes) c.aviso(n);
}

function errorDeLimites(c: Consola, problems: ReturnType<typeof checkSnapshot>): void {
  c.crudo(
    "Error: el snapshot no cumple kairos.snapshot/v1 y no se generó:\n" +
      renderProblems(problems) +
      "Corrige el ROADMAP y vuelve a intentarlo.\n",
  );
}

// --- kairos status ---

export async function runStatus(cmd: Extract<Command, { kind: "status" }>, deps: Deps): Promise<number> {
  const c = consola(deps);
  const { root, configPath } = await findRoot(deps.cwd);

  let config: KairosConfig = DEFAULT_CONFIG;
  if (configPath !== null) {
    // Misma lectura segura que las pistas (R4). Se encontró con lstat: si falta, es un enlace roto.
    const leido = await readConfigBytes(root);
    if (!leido.ok) {
      c.error(trackProblemMessage(leido.problem, (f) => `«${f}» es un enlace simbólico roto; corrígelo o bórralo.`));
      return 1;
    }
    try {
      const r = parseConfig(leido.bytes.toString("utf8"));
      config = r.config;
      for (const n of r.notes) c.aviso(n);
    } catch (e) {
      if (!(e instanceof ConfigError)) throw e;
      c.error(e.message);
      return 1;
    }
  }
  const detail: Detail = cmd.detail ?? config.detail;

  const missing = (f: string) =>
    configPath === null
      ? `no se encontró ${sanitize(f)} en esta carpeta. Créalo con «kairos init» o lista tus pistas en kairos.json.`
      : `no se encontró la pista «${sanitize(f)}» listada en kairos.json.`;
  const pistas = await leerPistas(c, root, config.tracks, missing, "config");
  if (!pistas.ok) return pistas.code;

  const git = await gitCommit(root, pistas.value, deps.git);

  const now = deps.now();
  const r = buildSnapshot({
    tracks: pistas.value,
    rootName: basename(root),
    detail,
    now,
    offsetMinutes: desfase(now),
    ...(cmd.today !== undefined ? { today: cmd.today } : {}),
    ...(git.commit !== undefined ? { commit: git.commit } : {}),
  });
  if (!r.ok) {
    c.crudo(renderMismatch(r.error));
    return 1;
  }
  avisar(c, r.snapshot, r.notes);
  if (git.note !== undefined) c.aviso(git.note);

  const problems = checkSnapshot(r.snapshot);
  if (cmd.dryRun) {
    if (problems.length > 0) {
      errorDeLimites(c, problems);
      return 1;
    }
    deps.stdout(renderSnapshotJson(r.snapshot));
    return 0;
  }
  deps.stdout(renderStatus(r.snapshot));
  if (problems.length > 0) c.crudo("Aviso: este snapshot no se podría enviar:\n" + renderProblems(problems));
  return 0;
}

// --- kairos init ---

const ROADMAP = "ROADMAP.md";

/** Pistas de --track: normalizadas, sin repetir y como máximo 20 (errores de uso, decisión 11). */
function pistasDeOpcion(tracks: string[]): string[] {
  if (tracks.length > MAX_TRACKS) throw new UsageError(`--track admite como máximo ${MAX_TRACKS} rutas.`);
  const salida: string[] = [];
  for (const t of tracks) {
    const n = normalizeTrackPath(t);
    if (n === null) {
      throw new UsageError(`la ruta «${sanitize(t)}» de --track no es válida: debe ser relativa a la raíz del proyecto, con «/» y sin «..».`);
    }
    if (salida.includes(n)) throw new UsageError(`la pista «${sanitize(n)}» aparece más de una vez en --track.`);
    salida.push(n);
  }
  return salida;
}

type EstadoArchivo = "missing" | "exists" | "broken-link";

async function estadoArchivo(ruta: string): Promise<EstadoArchivo> {
  let enlace: boolean;
  try {
    enlace = (await lstat(ruta)).isSymbolicLink();
  } catch {
    return "missing";
  }
  if (!enlace) return "exists";
  try {
    await stat(ruta);
    return "exists";
  } catch {
    return "broken-link";
  }
}

async function escribirNuevo(c: Consola, ruta: string, nombre: string, texto: string): Promise<boolean> {
  try {
    await writeFile(ruta, texto, { flag: "wx" });
    return true;
  } catch (e) {
    c.error(`no se pudo escribir «${nombre}»: ${sanitize((e instanceof Error ? e.message : String(e)).replace(/\.$/, ""))}.`);
    return false;
  }
}

export async function runInit(cmd: Extract<Command, { kind: "init" }>, deps: Deps): Promise<number> {
  const c = consola(deps);
  const dir = resolve(deps.cwd);
  const nombreCarpeta = basename(dir);
  const now = deps.now();

  // 1. Nunca se sobrescribe kairos.json.
  const configPath = join(dir, CONFIG_FILE);
  if ((await estadoArchivo(configPath)) !== "missing") {
    c.error("ya existe kairos.json en esta carpeta; Kairos ya está iniciado. Edítalo para cambiar las pistas o el detalle.");
    return 1;
  }

  // Los errores de uso (--project, --track) se revisan antes de tocar nada.
  const project = cmd.project?.trim();
  if (cmd.project !== undefined) {
    const error = validateProjectName(cmd.project);
    if (error !== null) throw new UsageError(error);
  }
  const deOpcion = pistasDeOpcion(cmd.tracks);

  // 2. Aviso si un ancestro ya tiene kairos.json (hasta la parada de §1.3).
  if (!(await hasGit(dir))) {
    const ancestro = await findConfigDir(resolve(dir, ".."));
    if (ancestro !== null && ancestro !== dir) {
      c.aviso(`ya hay un kairos.json en ${sanitize(ancestro)}; esta carpeta será un proyecto aparte.`);
    }
  }

  // 3 y 4. Pistas y plantilla.
  let tracks: string[];
  let plantilla: string | null = null;
  const today = localDate(now, desfase(now));
  if (deOpcion.length === 0) {
    tracks = [ROADMAP];
    const estado = await estadoArchivo(join(dir, ROADMAP));
    if (estado === "broken-link") {
      c.error(`«${ROADMAP}» es un enlace simbólico roto; corrígelo o bórralo antes de usar kairos init.`);
      return 1;
    }
    if (estado === "missing") {
      const nombre = project ?? nombreCarpeta.trim();
      if (project === undefined) {
        const error = validateProjectName(nombre);
        if (error !== null) {
          c.error(error);
          return 1;
        }
      }
      plantilla = roadmapTemplate(nombre, today);
    }
  } else {
    tracks = deOpcion;
  }
  if (cmd.project !== undefined && plantilla === null) {
    c.aviso("se ignora --project porque los ROADMAP ya existen; el nombre sale de su «proyecto:».");
  }

  let fuentes: TrackSource[] = [];
  const existentes = plantilla === null ? tracks : [];
  if (existentes.length > 0) {
    const r = await leerPistas(
      c,
      dir,
      existentes,
      (f) => `no existe «${sanitize(f)}». init solo crea ROADMAP.md; usa --track con archivos que ya existen.`,
      "opcion",
    );
    if (!r.ok) return r.code;
    fuentes = r.value;
  }
  if (plantilla !== null) fuentes = [{ file: ROADMAP, text: plantilla }];

  // 5. Mismo camino que status: si el snapshot no se podría generar, no se escribe nada.
  const detail: Detail = cmd.detail ?? DEFAULT_CONFIG.detail;
  const r = buildSnapshot({ tracks: fuentes, rootName: nombreCarpeta, detail, now, offsetMinutes: desfase(now) });
  if (!r.ok) {
    c.crudo(renderMismatch(r.error));
    return 1;
  }
  const problems = checkSnapshot(r.snapshot);
  if (problems.length > 0) {
    errorDeLimites(c, problems);
    return 1;
  }

  // 6. Escritura con «wx»: falla si el archivo apareció entretanto.
  const created: string[] = [];
  if (plantilla !== null) {
    if (!(await escribirNuevo(c, join(dir, ROADMAP), ROADMAP, plantilla))) return 1;
    created.push(ROADMAP);
  }
  const config: KairosConfig = { version: 1, tracks, detail };
  if (!(await escribirNuevo(c, configPath, CONFIG_FILE, serializeConfig(config)))) {
    // No dejar media instalación: se borra la plantilla que se acaba de crear.
    if (plantilla !== null) await rm(join(dir, ROADMAP), { force: true });
    return 1;
  }
  created.push(CONFIG_FILE);

  avisar(c, r.snapshot, r.notes);
  // 7. Resumen.
  deps.stdout(renderInitReport({ created, registered: plantilla === null ? tracks : [], snapshot: r.snapshot }));
  return 0;
}
