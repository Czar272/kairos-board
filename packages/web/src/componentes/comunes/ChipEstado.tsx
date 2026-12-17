// Chip de estado de fecha: forma + palabra + fecha (+ «firme»). El estado es deadline.status del snapshot tal cual.
import type { Milestone } from "../../api/tipos";
import { fechaCorta } from "../../logica/formato";
import { ESTADO_FECHA, FIRME, SIN_FECHA } from "../../textos";
import { Icono, type NombreIcono } from "./Iconos";

const ICONO: Record<keyof typeof ESTADO_FECHA, NombreIcono> = { overdue: "late", at_risk: "risk", on_time: "ok", met: "met" };

export function ChipEstado(props: { milestone: Milestone }) {
  const d = props.milestone.deadline;
  if (d === null) return <span className="chip none">{SIN_FECHA}</span>;
  return (
    <span className={`chip ${d.status}`}>
      <Icono nombre={ICONO[d.status]} />
      {ESTADO_FECHA[d.status]}
      {" · "}
      <span className="d">{fechaCorta(d.date)}</span>
      {d.firm ? (
        <>
          {" · "}
          <span className="firm">{FIRME}</span>
        </>
      ) : null}
    </span>
  );
}
