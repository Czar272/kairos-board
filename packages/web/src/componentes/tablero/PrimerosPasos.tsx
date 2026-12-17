// Primeros pasos (ux-tablero.md §12.2): tres pasos con hechos, sin prisa. El paso 2 crea el proyecto aquí mismo.
// El token no vive aquí: al crear el proyecto, el tablero deja de estar vacío y este componente se desmonta, así
// que lo guarda Tablero (W4).
import { useId } from "react";
import type { ClienteApi } from "../../api/cliente";
import type { Proyecto } from "../../api/tipos";
import type { Accion } from "../../estado/tipos";
import { GESTION, PASOS, TABLERO } from "../../textos";
import { LineaComando } from "../comunes/LineaComando";
import { FormCrear } from "../config/FormCrear";

export function PrimerosPasos(props: {
  api: ClienteApi;
  despachar: (a: Accion) => void;
  onCreado: (project: Proyecto, token: string, server: string) => void;
}) {
  const idTitulo = useId();
  return (
    <section className="wrap sheet" aria-labelledby={idTitulo}>
      <h2 id={idTitulo}>{TABLERO.primerosPasos}</h2>
      <p>{TABLERO.vacio}</p>
      <ol className="steps">
        <li>
          <h3>{PASOS.p1}</h3>
          <p>{PASOS.p1a}</p>
          <LineaComando comando="kairos init" />
          <p className="sub">
            {PASOS.p1b[0]}
            <code>ROADMAP.md</code>
            {PASOS.p1b[1]}
            <code>kairos.json</code>
            {PASOS.p1b[2]}
          </p>
        </li>
        <li>
          <h3>{PASOS.p2}</h3>
          <FormCrear
            api={props.api}
            despachar={props.despachar}
            etiqueta={GESTION.campoPasos}
            onCreado={props.onCreado}
          />
          <p className="sub">
            {PASOS.p2a[0]}
            <code>kairos link</code>
            {PASOS.p2a[1]}
          </p>
        </li>
        <li>
          <h3>{PASOS.p3}</h3>
          <p>{PASOS.p3a}</p>
          <LineaComando comando="kairos push" />
          <p className="sub">
            {PASOS.p3b}
            <code>kairos push --dry-run</code>
          </p>
        </li>
      </ol>
      <dl className="facts aside">
        <div>
          <dt>{PASOS.nota.recibe}</dt>
          <dd>{PASOS.nota.recibeTexto}</dd>
        </div>
        <div>
          <dt>{PASOS.nota.cuanto}</dt>
          <dd>{PASOS.nota.cuantoTexto}</dd>
        </div>
      </dl>
    </section>
  );
}
