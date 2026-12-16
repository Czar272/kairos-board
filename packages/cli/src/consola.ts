// Escritores de stderr con prefijos y saneado (decisión 7 de H0; seguridad §4). Lo comparten todos los comandos.
import { sanitizeLines } from "./text.js";

export const LINEA_AYUDA = "Usa «kairos --help» para ver las opciones.";

export interface Consola {
  error(m: string): void;
  aviso(m: string): void;
  crudo(s: string): void;
  uso(m: string): void;
}

/**
 * Escritor de stderr: pone los prefijos y sanea otra vez lo que se imprime. Los valores del usuario ya llegan
 * saneados con `sanitize` (B1); `sanitizeLines` solo respeta los saltos que pone el CLI.
 */
export function consola(stderr: (s: string) => void): Consola {
  const escribir = (s: string) => stderr(sanitizeLines(s));
  return {
    error: (m) => escribir(`Error: ${m}\n`),
    aviso: (m) => escribir(`Aviso: ${m}\n`),
    crudo: escribir,
    uso: (m) => escribir(`Error: ${m}\n${LINEA_AYUDA}\n`),
  };
}

/** La misma consola sin avisos (--quiet). */
export function sinAvisos(c: Consola): Consola {
  return { ...c, aviso: () => {} };
}

/**
 * Consola que no imprime: guarda los errores para resumirlos en una línea (push --hook) y descarta los avisos.
 * `motivo()` es la primera línea de error sin «Error: » ni el punto final.
 */
export function consolaCapturada(): Consola & { motivo(): string | null } {
  let texto = "";
  const guardar = (s: string) => {
    texto += s;
  };
  return {
    error: (m) => guardar(`Error: ${m}\n`),
    aviso: () => {},
    crudo: guardar,
    uso: (m) => guardar(`Error: ${m}\n`),
    motivo: () => {
      const primera = texto.split("\n").find((l) => l.trim() !== "");
      if (primera === undefined) return null;
      return primera.replace(/^Error: /, "").trim().replace(/\.$/, "");
    },
  };
}
