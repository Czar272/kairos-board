// Saludo por hora local (h1-web.md §5.2, W8).
export function saludo(hora: number, nombrePref: string | null, login: string): string {
  const n = nombrePref ?? login;
  if (hora < 12) return `Buenos días, ${n}.`;
  if (hora < 19) return `Buenas tardes, ${n}.`;
  return `Buenas noches, ${n}.`;
}
