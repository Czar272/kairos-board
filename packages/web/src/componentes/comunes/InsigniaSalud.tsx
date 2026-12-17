// Insignia de salud: forma + palabra + frescura del dato (W11). La palabra va siempre en el aria-label.
import type { Frescura } from "../../logica/frescura";
import type { Salud } from "../../logica/urgencia";
import { etiquetaSalud, SALUD, TABLERO } from "../../textos";
import { Icono, type NombreIcono } from "./Iconos";

const ICONO: Record<Salud, NombreIcono> = { late: "late", risk: "risk", ok: "ok", none: "none", done: "met", paused: "paused" };

export function InsigniaSalud(props: { salud: Salud; edad: number; frescura: Frescura }) {
  const palabra = SALUD[props.salud];
  const fresca = props.frescura === "fresh";
  return (
    <span className={`health ${props.salud}`} data-frescura={props.frescura} role="img" aria-label={etiquetaSalud(palabra, props.edad, fresca)}>
      <Icono nombre={ICONO[props.salud]} />
      <span aria-hidden="true">{palabra}</span>
      {fresca ? null : <span className="age" aria-hidden="true">{` · ${TABLERO.datosDe(props.edad)}`}</span>}
    </span>
  );
}
