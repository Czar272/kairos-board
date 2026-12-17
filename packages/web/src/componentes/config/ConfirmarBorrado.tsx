// Confirmación de borrado (W6): nombra el proyecto y lo que se borra; el DELETE solo sale tras confirmar.
import { useId, useState } from "react";
import type { Proyecto } from "../../api/tipos";
import { BORRAR, GESTION } from "../../textos";
import { Dialogo } from "../comunes/Dialogo";
import { Icono } from "../comunes/Iconos";

export function ConfirmarBorrado(props: { proyecto: Proyecto; onConfirmar: () => Promise<boolean>; onCancelar: () => void }) {
  const idTitulo = useId();
  const idCuerpo = useId();
  const [enCurso, setEnCurso] = useState(false);
  const [fallo, setFallo] = useState(false);
  const n = props.proyecto.name;
  const confirmar = async () => {
    setEnCurso(true);
    setFallo(false);
    const ok = await props.onConfirmar();
    if (!ok) {
      setEnCurso(false);
      setFallo(true);
    }
  };
  return (
    <Dialogo className="modal" tituloId={idTitulo} descripcionId={idCuerpo} onCancelar={() => (enCurso ? undefined : props.onCancelar())}>
      <div className="mbody">
        <h2 id={idTitulo}>{BORRAR.titulo(n)}</h2>
        <div id={idCuerpo}>
          <p>{props.proyecto.snapshot !== null ? BORRAR.conDatos : BORRAR.sinDatos}</p>
          <p>{BORRAR.texto2}</p>
          <p className="sub">
            <i>{BORRAR.texto3}</i>
          </p>
        </div>
        {fallo ? (
          <div className="notice err" role="alert">
            <Icono nombre="late" />
            <div>
              <p className="t">{BORRAR.fallo[0]}</p>
              <p>{BORRAR.fallo[1]}</p>
            </div>
          </div>
        ) : null}
      </div>
      <div className="mfoot">
        <button type="button" className="btn-2" autoFocus disabled={enCurso} onClick={props.onCancelar}>
          {GESTION.cancelar}
        </button>
        <button type="button" className="btn-2 btn-del" disabled={enCurso} onClick={() => void confirmar()}>
          {enCurso ? BORRAR.enCurso : BORRAR.confirmar(n)}
        </button>
      </div>
    </Dialogo>
  );
}
