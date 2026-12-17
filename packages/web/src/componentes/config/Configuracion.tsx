// Cajón de configuración (W7, W3): gestión de proyectos y cuenta. Es un <dialog> modal anclado a la derecha.
import { useId } from "react";
import type { ClienteApi } from "../../api/cliente";
import type { Board } from "../../api/tipos";
import type { Accion } from "../../estado/tipos";
import { CONFIG } from "../../textos";
import { Dialogo } from "../comunes/Dialogo";
import { Icono } from "../comunes/Iconos";
import { GestionProyectos } from "./GestionProyectos";

export type EstadoSalir = { k: "listo" } | { k: "saliendo" } | { k: "fallo"; sinRed: boolean } | { k: "borrado" };

export function Configuracion(props: {
  board: Board;
  api: ClienteApi;
  despachar: (a: Accion) => void;
  estadoSalir: EstadoSalir;
  onSalir: () => void;
  onBorrarDispositivo: () => void;
  onCerrar: () => void;
}) {
  const idTitulo = useId();
  const idCuenta = useId();
  const s = props.estadoSalir;
  return (
    <Dialogo className="drawer" tituloId={idTitulo} onCancelar={props.onCerrar}>
      <div className="dhead">
        <h2 id={idTitulo}>{CONFIG.titulo}</h2>
        <button type="button" className="btn-2" onClick={props.onCerrar}>
          {CONFIG.cerrar}
        </button>
      </div>
      <div className="dbody">
        <p className="sub">{CONFIG.intro}</p>
        <GestionProyectos proyectos={props.board.projects} api={props.api} despachar={props.despachar} />
        <section className="cuenta" aria-labelledby={idCuenta}>
          <h3 id={idCuenta}>{CONFIG.cuenta}</h3>
          <p>{CONFIG.comoLogin(props.board.user.login)}</p>
          <button type="button" className="btn-2" disabled={s.k === "saliendo"} onClick={props.onSalir}>
            {s.k === "saliendo" ? CONFIG.saliendo : CONFIG.salir}
          </button>
          <p className="sub">{CONFIG.salirNota}</p>
          {s.k === "fallo" ? (
            <div className="notice err" role="alert">
              <Icono nombre="late" />
              <div>
                <p>{CONFIG.salirFallo}</p>
                {s.sinRed ? (
                  <button type="button" className="btn-2" onClick={props.onBorrarDispositivo}>
                    {CONFIG.borrarDispositivo}
                  </button>
                ) : null}
              </div>
            </div>
          ) : null}
        </section>
      </div>
    </Dialogo>
  );
}
