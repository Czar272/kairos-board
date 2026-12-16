#!/usr/bin/env node
// Único archivo con efectos al importarse: conecta main con el proceso real.
import { homedir } from "node:os";
import { realGit } from "./io.js";
import { main } from "./main.js";
import { realStdin } from "./terminal.js";

const depurar = process.env["KAIROS_DEBUG"] === "1";

/**
 * Fallo al escribir en stdout (auditoría, fallo 4). Si el receptor cerró la tubería (EPIPE, como `| head`), se
 * termina en silencio con el código de main. Cualquier otro error da un mensaje fijo y salida 1. La pila de Node
 * solo sale con KAIROS_DEBUG=1.
 */
const salida: { fallo: { cerrada: boolean } | null } = { fallo: null };

function alFallarStdout(e: unknown): void {
  if (salida.fallo !== null) return;
  const cerrada = typeof e === "object" && e !== null && "code" in e && e.code === "EPIPE";
  salida.fallo = { cerrada };
  if (cerrada) return;
  process.stderr.write("Error: no se pudo escribir la salida.\n");
  if (depurar && e instanceof Error && e.stack) process.stderr.write(e.stack + "\n");
  process.exitCode = 1;
}

process.stdout.on("error", alFallarStdout);

const codigo = await main(process.argv.slice(2), {
  cwd: process.cwd(),
  now: () => new Date(),
  stdout: (s) => {
    if (salida.fallo !== null) return;
    try {
      process.stdout.write(s);
    } catch (e) {
      alFallarStdout(e);
    }
  },
  stderr: (s) => process.stderr.write(s),
  git: realGit(process.env),
  env: process.env,
  fetch: globalThis.fetch,
  platform: process.platform,
  homedir,
  stdin: realStdin(process.stdin, (s) => process.stderr.write(s)),
});

process.exitCode = salida.fallo !== null && !salida.fallo.cerrada ? 1 : codigo;
