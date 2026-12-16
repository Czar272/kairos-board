// Utilidades de texto puras: largo en puntos de código y saneado para la terminal (seguridad §4).

/** Largo en puntos de código Unicode, como `maxLength` de JSON Schema (decisión 15). */
export function codePointLength(s: string): number {
  let n = 0;
  for (const _ of s) n++;
  return n;
}

/** Caracteres de control C0, DEL y C1: no valen en rutas ni en el nombre del proyecto (auditoría, ambigüedades 4 y 6). */
export const CONTROL = /[\u0000-\u001F\u007F-\u009F]/u;

/** Caracteres que nunca se imprimen crudos: C0, DEL, C1 y los de control bidireccional. */
const PELIGROSOS = /[\u0000-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/gu;
const PELIGROSOS_SIN_SALTO = /[\u0000-\u0009\u000B-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069]/gu;

const visible = (c: string) => `\\u{${c.codePointAt(0)!.toString(16).toUpperCase()}}`;

/** Reemplaza cada carácter peligroso por `\u{XX}` visible (decisión 1). Para valores que vienen del usuario. */
export function sanitize(s: string): string {
  return s.replace(PELIGROSOS, visible);
}

/** Igual que `sanitize`, pero conserva `\n`: para textos ya armados en varias líneas (stderr). */
export function sanitizeLines(s: string): string {
  return s.replace(PELIGROSOS_SIN_SALTO, visible);
}
