// Posición del primer error de un JSON, pura (seguridad-impl B5): el mensaje de kairos.json mal formado da solo
// línea y columna, sin el fragmento de texto que repite el mensaje de V8 (podría contener un secreto).

const ESPACIO = new Set([" ", "\t", "\n", "\r"]);
const ESCAPES = new Set(['"', "\\", "/", "b", "f", "n", "r", "t"]);
const HEX = /^[0-9a-fA-F]{4}$/;
const NUMERO = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;

/**
 * Índice (en unidades UTF-16) del primer carácter que rompe la gramática JSON (RFC 8259), o null si el texto es
 * JSON válido. Iterativo, con una pila explícita: un anidamiento profundo no desborda la pila de llamadas.
 */
export function jsonErrorOffset(text: string): number | null {
  const n = text.length;
  let i = 0;
  const pila: ("{" | "[")[] = [];

  const saltarEspacios = () => {
    while (i < n && ESPACIO.has(text[i]!)) i++;
  };

  /** Lee una cadena que empieza en `i`; devuelve false si es inválida (deja `i` en el error). */
  const cadena = (): boolean => {
    if (text[i] !== '"') return false;
    i++;
    while (i < n) {
      const c = text[i]!;
      if (c === '"') {
        i++;
        return true;
      }
      if (c.charCodeAt(0) < 0x20) return false;
      if (c === "\\") {
        const e = text[i + 1];
        if (e === "u") {
          if (!HEX.test(text.slice(i + 2, i + 6))) {
            i++;
            return false;
          }
          i += 6;
          continue;
        }
        if (e === undefined || !ESCAPES.has(e)) {
          i++;
          return false;
        }
        i += 2;
        continue;
      }
      i++;
    }
    return false;
  };

  /** Clave de objeto, espacios y «:»; deja `i` antes del valor. */
  const clave = (): boolean => {
    if (!cadena()) return false;
    saltarEspacios();
    if (text[i] !== ":") return false;
    i++;
    return true;
  };

  /** Lee un valor simple (cadena, número, true, false o null). */
  const simple = (): boolean => {
    const c = text[i];
    if (c === '"') return cadena();
    for (const literal of ["true", "false", "null"]) {
      if (text.startsWith(literal, i)) {
        i += literal.length;
        return true;
      }
    }
    NUMERO.lastIndex = i;
    const m = NUMERO.exec(text);
    if (m === null || m[0] === "" || m[0] === "-") return false;
    i += m[0].length;
    return true;
  };

  for (;;) {
    // Se espera un valor.
    saltarEspacios();
    const c = text[i];
    if (c === "{" || c === "[") {
      i++;
      saltarEspacios();
      const cierre = c === "{" ? "}" : "]";
      if (text[i] === cierre) {
        i++;
      } else {
        pila.push(c);
        if (c === "{" && !clave()) return i;
        continue;
      }
    } else if (!simple()) {
      return i;
    }

    // Valor completo: cerrar contenedores o pasar al siguiente elemento.
    for (;;) {
      saltarEspacios();
      const tope = pila.at(-1);
      if (tope === undefined) return i === n ? null : i;
      const d = text[i];
      if (d === ",") {
        i++;
        if (tope === "{") {
          saltarEspacios();
          if (!clave()) return i;
        }
        break;
      }
      if ((tope === "{" && d === "}") || (tope === "[" && d === "]")) {
        i++;
        pila.pop();
        continue;
      }
      return i;
    }
  }
}

/** Línea y columna (desde 1, como en los editores) de un índice; la columna cuenta puntos de código. */
export function lineColumn(text: string, offset: number): { line: number; column: number } {
  const antes = text.slice(0, offset);
  const ultimo = antes.lastIndexOf("\n");
  const line = antes.split("\n").length;
  let column = 1;
  for (const _ of antes.slice(ultimo + 1)) column++;
  return { line, column };
}
