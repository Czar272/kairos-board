// Entrada estándar real para `kairos link` (diseño h1-api.md §5.4): sin eco con TTY, o hasta 1 KiB sin TTY.
import type { StdinLike } from "./deps.js";

const MAX_SECRETO = 1024;

export type Tecla = { kind: "char"; value: string } | { kind: "enter" } | { kind: "cancel" } | { kind: "eof" } | { kind: "borrar" };

/** Traduce lo que llega en modo raw a teclas, puro. Ignora otros caracteres de control (flechas, escapes). */
export function teclas(trozo: string): Tecla[] {
  const salida: Tecla[] = [];
  for (const ch of trozo) {
    if (ch === "\r" || ch === "\n") salida.push({ kind: "enter" });
    else if (ch === "\u0003") salida.push({ kind: "cancel" });
    else if (ch === "\u0004") salida.push({ kind: "eof" });
    else if (ch === "\u007F" || ch === "\b") salida.push({ kind: "borrar" });
    else if (ch >= " ") salida.push({ kind: "char", value: ch });
  }
  return salida;
}

/** Aplica teclas a lo escrito: `listo` es el texto final (null si se canceló) o undefined si sigue leyendo. */
export function aplicarTeclas(actual: string, ts: Tecla[]): { texto: string; listo?: string | null } {
  let texto = actual;
  for (const t of ts) {
    if (t.kind === "cancel") return { texto: "", listo: null };
    if (t.kind === "enter" || t.kind === "eof") return { texto, listo: texto };
    if (t.kind === "borrar") texto = [...texto].slice(0, -1).join("");
    else if ([...texto].length < MAX_SECRETO) texto += t.value;
  }
  return { texto };
}

export function realStdin(stdin: NodeJS.ReadStream, stderr: (s: string) => void): StdinLike {
  return {
    isTTY: stdin.isTTY === true,
    readAll: (maxBytes) =>
      new Promise((done, fail) => {
        const trozos: Buffer[] = [];
        let total = 0;
        const terminar = () => {
          stdin.off("data", alDato);
          stdin.off("end", terminar);
          stdin.off("error", alError);
          stdin.pause();
          done(Buffer.concat(trozos).subarray(0, maxBytes).toString("utf8"));
        };
        const alDato = (b: Buffer | string) => {
          const buf = typeof b === "string" ? Buffer.from(b, "utf8") : b;
          trozos.push(buf);
          total += buf.length;
          if (total > maxBytes) terminar();
        };
        const alError = (e: Error) => {
          stdin.off("data", alDato);
          stdin.off("end", terminar);
          fail(e);
        };
        stdin.on("data", alDato);
        stdin.once("end", terminar);
        stdin.once("error", alError);
        stdin.resume();
      }),
    readSecret: (prompt) =>
      new Promise((done) => {
        stderr(prompt);
        let texto = "";
        let terminado = false;
        const rawPrevio = stdin.isRaw === true;
        const terminar = (valor: string | null) => {
          if (terminado) return;
          terminado = true;
          stdin.off("data", alDato);
          stdin.off("end", alFin);
          stdin.off("error", alFin);
          try {
            stdin.setRawMode(rawPrevio);
          } catch {
            // Si la terminal ya no existe no hay modo que restaurar.
          }
          stdin.pause();
          stderr("\n");
          done(valor);
        };
        const alDato = (b: Buffer | string) => {
          const r = aplicarTeclas(texto, teclas(typeof b === "string" ? b : b.toString("utf8")));
          texto = r.texto;
          if (r.listo !== undefined) terminar(r.listo);
        };
        // R7: si stdin se cierra o falla antes de Enter, no hay token (como cancelar), y nunca se queda esperando.
        const alFin = () => terminar(null);
        stdin.setRawMode(true);
        stdin.on("data", alDato);
        stdin.once("end", alFin);
        stdin.once("error", alFin);
        stdin.resume();
      }),
  };
}
