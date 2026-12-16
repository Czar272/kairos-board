// Utilidades compartidas por las pruebas del CLI. No es un archivo de pruebas.
//
// Fuente de verdad: spec/roadmap-v1.md, spec/snapshot-v1.schema.json y el diseño
// .claude/disenos/cli-h0.md (sección 5: «now = 2026-12-16T16:00:00Z, offsetMinutes = -360,
// raíz mi-proyecto, sin git»).

import { mkdtemp, mkdir, readFile, readdir, rm, stat, writeFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Ajv2020, type ValidateFunction } from "ajv/dist/2020.js";
import formatosModulo from "ajv-formats";
import type { Deps } from "../src/main.js";
import type { GitRunner } from "../src/io.js";

// Las pruebas de integración no reciben el desfase: main lo saca de `now.getTimezoneOffset()`.
// Fijamos la zona para que el desfase sea -360 como en el diseño (México no tiene horario de verano desde 2022).
process.env.TZ = "America/Mexico_City";

export const AQUI = dirname(fileURLToPath(import.meta.url));
export const RAIZ_REPO = join(AQUI, "..", "..", "..");
export const RUTA_SCHEMA = join(RAIZ_REPO, "spec", "snapshot-v1.schema.json");
export const RUTA_EJEMPLOS = join(RAIZ_REPO, "spec", "ejemplos");

/** Instante del diseño §5: 2026-12-16T16:00:00Z = 2026-12-16T10:00:00-06:00. */
export const AHORA = new Date("2026-12-16T16:00:00Z");
export const DESFASE = -360;
export const GENERADO_ESPERADO = "2026-12-16T10:00:00-06:00";

/** SHA de ejemplo de 40 caracteres que empieza como el commit de los ejemplos del spec. */
export const SHA40 = "a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4";

/** El ROADMAP de ejemplo de spec/roadmap-v1.md §2, tal cual. */
export const EJEMPLO_ROADMAP = `---
proyecto: Mi proyecto
estado: activo
alcance: definido
actualizado: 2026-12-10
---

# ROADMAP — Mi proyecto

> **Meta (100 %):** qué significa terminar.

## H0 — Base [límite 2027-01-31]
- [x] Tarea hecha
- [ ] Tarea con más peso (peso 3)
- [ ] Respuesta del cliente [externo]

## H1 — Entrega [límite 2027-03-15 firme]
- [ ] Otra tarea

## Fuera del alcance
- Lo que no cuenta para el avance.

## Radar
- **Tecnologías:** React, Cloudflare Workers
`;

export async function leerEjemplo(nombre: "snapshot-summary.json" | "snapshot-full.json"): Promise<any> {
  return JSON.parse(await readFile(join(RUTA_EJEMPLOS, nombre), "utf8"));
}

// --- Validación con el schema real (ajv 2020, modo estricto) ---

type Plugin = (ajv: Ajv2020) => unknown;
// ajv-formats es CommonJS: según la resolución, el import por defecto es la función o el módulo entero.
const agregarFormatos: Plugin =
  ((formatosModulo as unknown as { default?: Plugin }).default ?? (formatosModulo as unknown as Plugin));

let validador: ValidateFunction | null = null;

export async function validarConSchema(dato: unknown): Promise<{ ok: boolean; errores: unknown }> {
  if (!validador) {
    const ajv = new Ajv2020({ strict: true, allErrors: true });
    agregarFormatos(ajv);
    const schema = JSON.parse(await readFile(RUTA_SCHEMA, "utf8"));
    validador = ajv.compile(schema);
  }
  const ok = validador(dato);
  return { ok, errores: validador.errors ?? null };
}

// --- Carpetas temporales reales ---

const temporales: string[] = [];

/** Crea `<tmp>/<nombre>` vacía y la devuelve. */
export async function carpetaTemporal(nombre = "mi-proyecto"): Promise<string> {
  const base = await mkdtemp(join(tmpdir(), "kairos-cli-"));
  temporales.push(base);
  const dir = join(base, nombre);
  await mkdir(dir, { recursive: true });
  return dir;
}

export async function limpiarTemporales(): Promise<void> {
  while (temporales.length) {
    const d = temporales.pop()!;
    await rm(d, { recursive: true, force: true });
  }
}

/** Escribe archivos relativos a `dir`, creando las carpetas necesarias. */
export async function escribir(dir: string, archivos: Record<string, string>): Promise<void> {
  for (const [rel, contenido] of Object.entries(archivos)) {
    const ruta = join(dir, rel);
    await mkdir(dirname(ruta), { recursive: true });
    await writeFile(ruta, contenido);
  }
}

export async function existe(ruta: string): Promise<boolean> {
  try {
    await stat(ruta);
    return true;
  } catch {
    return false;
  }
}

export async function listar(dir: string): Promise<string[]> {
  return (await readdir(dir)).sort();
}

// --- Ejecutar main con dependencias falsas ---

export interface LlamadaGit { args: string[]; cwd: string }

/** Id de blob de git calculado a mano: sha1("blob " + largo + "\0" + bytes). */
export function blobSha(bytes: Buffer | string): string {
  const b = typeof bytes === "string" ? Buffer.from(bytes, "utf8") : bytes;
  return createHash("sha1").update(Buffer.concat([Buffer.from(`blob ${b.length}\0`), b])).digest("hex");
}

/**
 * Git falso según cli-h0-seguridad.md §1: solo entiende `git rev-parse`.
 * - `rev-parse … HEAD^{commit}` → `head`.
 * - `rev-parse … <SHA>:./<pista>` → `blobs[<pista>]` (null o ausente: falla).
 * Cualquier otro comando (status, diff…) devuelve null y queda registrado para comprobar que no se usó.
 */
export function gitFalso(respuestas: { head?: string | null; blobs?: Record<string, string | null> } = {}): {
  run: GitRunner;
  llamadas: LlamadaGit[];
} {
  const llamadas: LlamadaGit[] = [];
  const run: GitRunner = async (args, cwd) => {
    llamadas.push({ args: [...args], cwd });
    if (args[0] !== "rev-parse") return null;
    if (args.some((a) => a.startsWith("HEAD"))) return respuestas.head ?? null;
    const objeto = args.find((a) => /^[0-9a-f]+:\.\//.test(a));
    if (objeto) {
      const pista = objeto.slice(objeto.indexOf(":./") + 3);
      return respuestas.blobs?.[pista] ?? null;
    }
    return null;
  };
  return { run, llamadas };
}

export interface Resultado { code: number; stdout: string; stderr: string }

export async function ejecutar(
  argv: string[],
  cwd: string,
  opciones: { git?: GitRunner; now?: Date; env?: Record<string, string | undefined> } = {},
): Promise<Resultado> {
  const { main } = await import("../src/main.js");
  let stdout = "";
  let stderr = "";
  const deps: Deps = {
    cwd,
    now: () => new Date((opciones.now ?? AHORA).getTime()),
    stdout: (s) => { stdout += s; },
    stderr: (s) => { stderr += s; },
    git: opciones.git ?? gitFalso().run,
    env: opciones.env ?? {},
  };
  const code = await main(argv, deps);
  return { code, stdout, stderr };
}

/** Líneas de un texto sin la vacía final. */
export function lineas(s: string): string[] {
  const ls = s.split("\n");
  if (ls[ls.length - 1] === "") ls.pop();
  return ls;
}

export const LINEA_AYUDA = "Usa «kairos --help» para ver las opciones.";
