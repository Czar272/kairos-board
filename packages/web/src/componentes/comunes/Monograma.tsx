// Monograma del proyecto (iniciales). Toma el color de --pc del contenedor.
import { monograma } from "../../logica/formato";

export function Monograma(props: { nombre: string; className?: string }) {
  return (
    <span className={props.className ?? "mono"} aria-hidden="true">
      {monograma(props.nombre)}
    </span>
  );
}
