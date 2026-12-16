// Parseo de argumentos, puro (diseño §1.1, §1.2 y §1.9).
import { parseArgs } from "node:util";
import { isValidDate, type Detail } from "@kairos-board/roadmap";
import { PROJECT_ID_RE, parseServer } from "./server.js";
import { sanitize } from "./text.js";

export type Command =
  | { kind: "help" }
  | { kind: "version" }
  | { kind: "init"; project?: string; detail?: Detail; tracks: string[] }
  | { kind: "status"; dryRun: boolean; detail?: Detail; today?: string }
  | { kind: "push"; dryRun: boolean; quiet: boolean; hook: boolean; dir?: string }
  | { kind: "link"; projectId: string; server?: string }
  | { kind: "hook"; action: "install" | "uninstall" };

/** Uso incorrecto (salida 2). El mensaje va sin el prefijo «Error: » (decisión 7). */
export class UsageError extends Error {
  override name = "UsageError";
}

const OPCIONES = {
  help: { type: "boolean", short: "h" },
  version: { type: "boolean", short: "v" },
  "dry-run": { type: "boolean" },
  detail: { type: "string" },
  today: { type: "string" },
  project: { type: "string" },
  track: { type: "string", multiple: true },
  quiet: { type: "boolean" },
  hook: { type: "boolean" },
  dir: { type: "string" },
  server: { type: "string" },
} as const;

type Nombre = keyof typeof OPCIONES;

/** Opciones que acepta cada comando; `help` y `version` valen en cualquier lugar. */
type NombreComando = "init" | "status" | "push" | "link" | "hook";

const PERMITIDAS: Record<NombreComando, ReadonlySet<Nombre>> = {
  init: new Set<Nombre>(["project", "detail", "track"]),
  status: new Set<Nombre>(["dry-run", "detail", "today"]),
  // push no acepta --today ni --detail (cli-h0-seguridad §2; h1-api §5.1).
  push: new Set<Nombre>(["dry-run", "quiet", "hook", "dir"]),
  link: new Set<Nombre>(["server"]),
  hook: new Set<Nombre>([]),
};

const esComando = (c: string): c is NombreComando => Object.hasOwn(PERMITIDAS, c);

const esNombre = (n: string): n is Nombre => Object.hasOwn(OPCIONES, n);

function leerDetail(valor: string): Detail {
  if (valor === "summary" || valor === "full") return valor;
  throw new UsageError("--detail debe ser «summary» o «full».");
}

/**
 * Convierte argv (sin `node` ni el script) en un comando. Lanza UsageError con el mensaje de §1.9.
 * Se usa parseArgs en modo no estricto con `tokens` para dar mensajes propios en español.
 */
export function parseCommand(argv: string[]): Command {
  const { tokens } = parseArgs({ args: argv, options: OPCIONES, strict: false, allowPositionals: true, tokens: true });

  const posicionales: string[] = [];
  const opciones: { name: Nombre; raw: string; value: string | undefined }[] = [];
  for (const t of tokens) {
    if (t.kind === "positional") posicionales.push(t.value);
    else if (t.kind === "option") {
      if (!esNombre(t.name)) throw new UsageError(`opción desconocida «${t.rawName}».`);
      const tipo = OPCIONES[t.name].type;
      let value = t.value;
      if (tipo === "string") {
        // Sin valor, o el «valor» es otra opción (`--detail --dry-run`): falta el valor.
        if (value === undefined || (!t.inlineValue && value.startsWith("-"))) {
          throw new UsageError(`la opción «${t.rawName}» necesita un valor.`);
        }
      } else if (value !== undefined) {
        throw new UsageError(`la opción «${t.rawName}» no lleva valor.`);
      }
      opciones.push({ name: t.name, raw: t.rawName, value });
    }
  }

  if (opciones.some((o) => o.name === "help")) return { kind: "help" };
  if (opciones.some((o) => o.name === "version")) return { kind: "version" };

  const [comando, ...resto] = posicionales;
  if (comando === undefined) {
    if (opciones.length === 0) return { kind: "help" };
    throw new UsageError("falta el comando: usa «kairos init» o «kairos status».");
  }
  if (!esComando(comando)) throw new UsageError(`comando desconocido «${sanitize(comando)}».`);

  const permitidas = PERMITIDAS[comando];
  for (const o of opciones) {
    if (!permitidas.has(o.name)) throw new UsageError(`opción desconocida «${o.raw}».`);
  }
  // link y hook llevan un argumento; los demás, ninguno.
  const lleva = comando === "link" || comando === "hook" ? 1 : 0;
  const extra = resto[lleva];
  if (extra !== undefined) throw new UsageError(`argumento inesperado «${sanitize(extra)}».`);

  // Con opciones repetidas de un solo valor, gana la última (como parseArgs).
  const ultimo = (n: Nombre) => opciones.filter((o) => o.name === n).at(-1)?.value;
  const hay = (n: Nombre) => opciones.some((o) => o.name === n);

  if (comando === "push") {
    const cmd: Extract<Command, { kind: "push" }> = { kind: "push", dryRun: hay("dry-run"), quiet: hay("quiet"), hook: hay("hook") };
    const dir = ultimo("dir");
    if (dir !== undefined) cmd.dir = dir;
    return cmd;
  }

  if (comando === "link") {
    const id = resto[0];
    if (id === undefined) throw new UsageError("falta el id del proyecto: usa «kairos link <project_id>».");
    if (!PROJECT_ID_RE.test(id)) {
      throw new UsageError(`«${sanitize(id)}» no es un id de proyecto: copia el que muestra el tablero (p_ y 16 caracteres).`);
    }
    const cmd: Extract<Command, { kind: "link" }> = { kind: "link", projectId: id };
    const server = ultimo("server");
    if (server !== undefined) {
      if (!parseServer(server).ok) {
        throw new UsageError("--server debe ser una URL https:// sin usuario, query ni fragmento (o http://localhost para pruebas).");
      }
      cmd.server = server;
    }
    return cmd;
  }

  if (comando === "hook") {
    const accion = resto[0];
    if (accion === "install" || accion === "uninstall") return { kind: "hook", action: accion };
    if (accion === undefined) throw new UsageError("falta la acción: usa «kairos hook install» o «kairos hook uninstall».");
    throw new UsageError(`acción desconocida «${sanitize(accion)}»: usa «kairos hook install» o «kairos hook uninstall».`);
  }
  const detailTxt = ultimo("detail");
  const detail = detailTxt === undefined ? undefined : leerDetail(detailTxt);

  if (comando === "init") {
    const cmd: Extract<Command, { kind: "init" }> = {
      kind: "init",
      tracks: opciones.filter((o) => o.name === "track").map((o) => o.value!),
    };
    const project = ultimo("project");
    if (project !== undefined) cmd.project = project;
    if (detail !== undefined) cmd.detail = detail;
    return cmd;
  }

  const cmd: Extract<Command, { kind: "status" }> = { kind: "status", dryRun: opciones.some((o) => o.name === "dry-run") };
  if (detail !== undefined) cmd.detail = detail;
  const today = ultimo("today");
  if (today !== undefined) {
    if (!isValidDate(today)) throw new UsageError("--today debe ser una fecha AAAA-MM-DD válida.");
    cmd.today = today;
  }
  return cmd;
}
