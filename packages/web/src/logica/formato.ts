// Formatos de texto para fechas, días y pesos (h1-web.md §5.1). Meses y días en arreglos propios para que
// el resultado sea idéntico en cualquier motor; Intl solo para el número con coma decimal.
import { diaLocalDeInstante, diaSemana, partes } from "./fechas";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
export const MESES = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
export const MESES_CORTOS = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "Miércoles 16 de diciembre": día con mayúscula inicial y sin año. */
export function tituloFecha(hoy: string): string {
  const [, m, d] = partes(hoy);
  const dia = DIAS[diaSemana(hoy)] ?? "";
  return `${dia.charAt(0).toLocaleUpperCase("es")}${dia.slice(1)} ${d} de ${MESES[m - 1]}`;
}

/** "16 dic". */
export function fechaCorta(iso: string): string {
  const [, m, d] = partes(iso);
  return `${d} ${MESES_CORTOS[m - 1]}`;
}

/** "16 de diciembre". */
export function fechaLarga(iso: string): string {
  const [, m, d] = partes(iso);
  return `${d} de ${MESES[m - 1]}`;
}

/** 0 "hoy" · 1 "mañana" · n "en n días". */
export function enDias(n: number): string {
  if (n === 0) return "hoy";
  if (n === 1) return "mañana";
  return `en ${n} días`;
}

/** ≤ 0 "hoy" · 1 "ayer" · n "hace n días". */
export function haceDias(n: number): string {
  if (n <= 0) return "hoy";
  if (n === 1) return "ayer";
  return `hace ${n} días`;
}

export function plural(n: number, uno: string, varios: string): string {
  return n === 1 ? uno : varios;
}

const PESO = new Intl.NumberFormat("es-ES", { maximumFractionDigits: 2, useGrouping: false });

/** 2.5 → "2,5"; 12345 → "12345". */
export function formatoPeso(n: number): string {
  return PESO.format(n);
}

/** "16 dic, 15:04" en hora local. */
export function fechaHora(iso: string): string {
  const d = new Date(iso);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${fechaCorta(diaLocalDeInstante(iso))}, ${hh}:${mm}`;
}

/** "HH:MM" en hora local. */
export function horaMinuto(iso: string): string {
  const d = new Date(iso);
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** Une una lista: "A", "A y B", "A, B y C". */
export function unirLista(xs: readonly string[]): string {
  if (xs.length <= 1) return xs[0] ?? "";
  return `${xs.slice(0, -1).join(", ")} y ${xs[xs.length - 1]}`;
}

/** Iniciales para el monograma: 2 primeras palabras, o 2 primeras letras si hay una sola (puntos de código). */
export function monograma(nombre: string): string {
  const palabras = nombre.trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return "·";
  const ini =
    palabras.length > 1 ? [...palabras[0]!].slice(0, 1).join("") + [...palabras[1]!].slice(0, 1).join("") : [...palabras[0]!].slice(0, 2).join("");
  return ini.toLocaleUpperCase("es");
}
