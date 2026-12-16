// Todo lo externo que reciben los comandos. Solo cli.ts conecta esto con `process`.
import { homedir } from "node:os";
import type { GitRunner } from "./io.js";

/** Entrada estándar (H1, `link`). `readSecret` devuelve null si el usuario canceló con Ctrl+C. */
export interface StdinLike {
  isTTY: boolean;
  readAll(maxBytes: number): Promise<string>;
  readSecret(prompt: string): Promise<string | null>;
}

export interface Deps {
  cwd: string;
  now: () => Date;
  stdout: (s: string) => void;
  stderr: (s: string) => void;
  git: GitRunner;
  env: Record<string, string | undefined>;
  // H1: opcionales para que los comandos de H0 (y sus pruebas) no las necesiten. cli.ts siempre las pasa.
  fetch?: typeof fetch;
  platform?: NodeJS.Platform;
  homedir?: () => string;
  stdin?: StdinLike;
}

export interface DepsH1 extends Deps {
  fetch: typeof fetch;
  platform: NodeJS.Platform;
  homedir: () => string;
  stdin: StdinLike;
}

/** Sin TTY y sin datos: `link` lo rechaza como token vacío. */
const STDIN_VACIO: StdinLike = {
  isTTY: false,
  readAll: async () => "",
  readSecret: async () => null,
};

/** Completa las dependencias de H1 con las del sistema cuando no se inyectan. */
export function depsH1(deps: Deps): DepsH1 {
  return {
    ...deps,
    fetch: deps.fetch ?? globalThis.fetch,
    platform: deps.platform ?? process.platform,
    homedir: deps.homedir ?? homedir,
    stdin: deps.stdin ?? STDIN_VACIO,
  };
}

/** Salida de un paso: o sigue con un valor, o termina con un código (los mensajes ya se imprimieron). */
export type Paso<T> = { ok: true; value: T } | { ok: false; code: number };
export const salir = (code: number): { ok: false; code: number } => ({ ok: false, code });

/** Desfase local en minutos al este de UTC. Sale de `now.getTimezoneOffset()` (decisión 5): la zona la fija TZ. */
export const desfase = (now: Date) => -now.getTimezoneOffset();
