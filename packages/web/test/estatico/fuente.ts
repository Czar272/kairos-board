// Utilidades para las pruebas estáticas: listar archivos y separar código, cadenas y comentarios.
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

export const WEB = join(import.meta.dirname, "..", "..");
export const SRC = join(WEB, "src");

export function listar(dir: string, filtro: (ruta: string) => boolean): string[] {
  if (!existsSync(dir)) return [];
  const out: string[] = [];
  for (const nombre of readdirSync(dir)) {
    const ruta = join(dir, nombre);
    if (statSync(ruta).isDirectory()) out.push(...listar(ruta, filtro));
    else if (filtro(ruta)) out.push(ruta);
  }
  return out.sort();
}

export const fuentesTs = () => listar(SRC, (r) => /\.(ts|tsx)$/.test(r) && !/\.d\.ts$/.test(r));
export const fuentesTsx = () => listar(SRC, (r) => r.endsWith(".tsx"));
export const hojasCss = () => listar(SRC, (r) => r.endsWith(".css"));
export const leer = (ruta: string) => readFileSync(ruta, "utf8");
export const rel = (ruta: string) => relative(SRC, ruta).split("\\").join("/");

export interface Partes {
  /** El código con comentarios y contenido de cadenas sustituidos por espacios (mismas posiciones). */
  codigo: string;
  /** El código sin comentarios, con las cadenas intactas. */
  sinComentarios: string;
  /** Contenido de cada cadena o plantilla (sin las expresiones ${…}). */
  cadenas: string[];
}

/** Tokenizador mínimo de TS/TSX: distingue comentarios, cadenas '…' "…" y plantillas `…${…}…`. */
export function separar(fuente: string): Partes {
  let codigo = "";
  let sinComentarios = "";
  const cadenas: string[] = [];
  let i = 0;
  const n = fuente.length;
  const pilaPlantilla: number[] = []; // profundidad de llaves al entrar en cada ${
  let llaves = 0;

  const leerPlantilla = () => {
    // posicionado después de ` o de } que cierra un ${
    let actual = "";
    while (i < n) {
      const c = fuente[i]!;
      if (c === "\\") {
        actual += fuente.slice(i, i + 2);
        codigo += "  ";
        sinComentarios += fuente.slice(i, i + 2);
        i += 2;
        continue;
      }
      if (c === "`") {
        cadenas.push(actual);
        codigo += "`";
        sinComentarios += "`";
        i++;
        return;
      }
      if (c === "$" && fuente[i + 1] === "{") {
        cadenas.push(actual);
        codigo += "${";
        sinComentarios += "${";
        i += 2;
        pilaPlantilla.push(llaves);
        llaves++;
        return;
      }
      actual += c;
      codigo += c === "\n" ? "\n" : " ";
      sinComentarios += c;
      i++;
    }
  };

  while (i < n) {
    const c = fuente[i]!;
    const d = fuente[i + 1];
    if (c === "/" && d === "/") {
      while (i < n && fuente[i] !== "\n") {
        codigo += " ";
        sinComentarios += " ";
        i++;
      }
      continue;
    }
    if (c === "/" && d === "*") {
      const fin = fuente.indexOf("*/", i + 2);
      const hasta = fin === -1 ? n : fin + 2;
      const relleno = fuente.slice(i, hasta).replace(/[^\n]/g, " ");
      codigo += relleno;
      sinComentarios += relleno;
      i = hasta;
      continue;
    }
    if (c === '"' || c === "'") {
      let j = i + 1;
      let actual = "";
      while (j < n && fuente[j] !== c && fuente[j] !== "\n") {
        if (fuente[j] === "\\") {
          actual += fuente.slice(j, j + 2);
          j += 2;
        } else {
          actual += fuente[j];
          j++;
        }
      }
      cadenas.push(actual);
      codigo += c + " ".repeat(Math.max(0, j - i - 1)) + (fuente[j] === c ? c : "");
      sinComentarios += fuente.slice(i, j + 1);
      i = j + 1;
      continue;
    }
    if (c === "`") {
      codigo += "`";
      sinComentarios += "`";
      i++;
      leerPlantilla();
      continue;
    }
    if (c === "{") llaves++;
    if (c === "}") {
      llaves--;
      if (pilaPlantilla.length && pilaPlantilla[pilaPlantilla.length - 1] === llaves) {
        pilaPlantilla.pop();
        codigo += "}";
        sinComentarios += "}";
        i++;
        leerPlantilla();
        continue;
      }
    }
    codigo += c;
    sinComentarios += c;
    i++;
  }
  return { codigo, sinComentarios, cadenas };
}

/** Textos de JSX: lo que queda entre > y < en el código (sin cadenas ni comentarios), sin llaves. */
export function textosJsx(codigo: string): string[] {
  const out: string[] = [];
  for (const m of codigo.matchAll(/>([^<>{}]*)</g)) {
    const t = m[1]!.trim();
    if (/\p{L}/u.test(t)) out.push(t);
  }
  return out;
}

/** Devuelve la expresión entre llaves que empieza en `desde` (índice de la llave de apertura). */
export function expresionEntreLlaves(texto: string, desde: number): string {
  let profundidad = 0;
  for (let j = desde; j < texto.length; j++) {
    if (texto[j] === "{") profundidad++;
    else if (texto[j] === "}") {
      profundidad--;
      if (profundidad === 0) return texto.slice(desde + 1, j);
    }
  }
  return texto.slice(desde + 1);
}

/** Separa por comas de primer nivel (fuera de paréntesis, corchetes, llaves y cadenas). */
export function partirComas(texto: string): string[] {
  const out: string[] = [];
  let prof = 0;
  let actual = "";
  let comilla: string | null = null;
  for (const c of texto) {
    if (comilla) {
      actual += c;
      if (c === comilla) comilla = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") comilla = c;
    if ("([{".includes(c)) prof++;
    if (")]}".includes(c)) prof--;
    if (c === "," && prof === 0) {
      out.push(actual);
      actual = "";
    } else actual += c;
  }
  if (actual.trim()) out.push(actual);
  return out.map((s) => s.trim()).filter(Boolean);
}
