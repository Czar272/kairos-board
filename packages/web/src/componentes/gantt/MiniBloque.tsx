// Mini bloque de un hito (D2): relleno = milestone.percent del snapshot; rayado = lo que falta; borde doble si es firme.
// Está en ESTILO_PERMITIDO (componentes/gantt/*.tsx): el único style es el ancho, vía pctCss().
import type { Milestone } from "../../api/tipos";
import { pctCss } from "../../logica/gantt";

export function MiniBloque(props: { milestone: Milestone }) {
  const m = props.milestone;
  return (
    <span className="smp" aria-hidden="true">
      <span className={m.deadline?.firm ? "s-ms firm" : "s-ms"}>
        <i style={{ width: pctCss(m.percent) }} />
      </span>
    </span>
  );
}
