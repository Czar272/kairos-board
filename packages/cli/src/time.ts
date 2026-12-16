// Fechas puras: reciben el instante y el desfase; solo main.ts lee el reloj (diseño §2.1).

const dos = (n: number) => String(n).padStart(2, "0");

/** El instante desplazado por el desfase, leído con los métodos UTC: no depende de la zona del proceso. */
function desplazado(now: Date, offsetMinutes: number): Date {
  return new Date(now.getTime() + offsetMinutes * 60_000);
}

/** Fecha local AAAA-MM-DD de `now` con el desfase dado (minutos al este de UTC). */
export function localDate(now: Date, offsetMinutes: number): string {
  const d = desplazado(now, offsetMinutes);
  return `${String(d.getUTCFullYear()).padStart(4, "0")}-${dos(d.getUTCMonth() + 1)}-${dos(d.getUTCDate())}`;
}

/** RFC 3339 en hora local, con segundos y sin milisegundos (se truncan). Desfase 0 → `Z`. */
export function rfc3339Local(now: Date, offsetMinutes: number): string {
  const d = desplazado(now, offsetMinutes);
  const hora = `${dos(d.getUTCHours())}:${dos(d.getUTCMinutes())}:${dos(d.getUTCSeconds())}`;
  let zona = "Z";
  if (offsetMinutes !== 0) {
    const abs = Math.abs(offsetMinutes);
    zona = `${offsetMinutes < 0 ? "-" : "+"}${dos(Math.floor(abs / 60))}:${dos(abs % 60)}`;
  }
  return `${localDate(now, offsetMinutes)}T${hora}${zona}`;
}
