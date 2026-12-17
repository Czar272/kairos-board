// Cabecera de la app y encabezado del tablero: fecha (h1), saludo, espacio de la frase y mini resumen (W8).
import { useId, type ReactNode } from "react";
import { Enlace } from "../../enrutador";
import { tituloFecha } from "../../logica/formato";
import { APP } from "../../textos";

export function CabeceraApp(props: { actualizando: boolean; onActualizar?: () => void; onConfigurar?: () => void; anuncio?: string }) {
  return (
    <header className="app-top wrap">
      <Enlace to="/" className="brand">
        {APP.marca}
      </Enlace>
      <div className="acts">
        {props.onActualizar !== undefined ? (
          <button className="linkbtn" type="button" disabled={props.actualizando} onClick={props.onActualizar}>
            {props.actualizando ? APP.actualizando : APP.actualizar}
          </button>
        ) : null}
        {props.onConfigurar !== undefined ? (
          <button className="btn" type="button" onClick={props.onConfigurar}>
            {APP.configurar}
          </button>
        ) : null}
      </div>
      <p className="vh" role="status">
        {props.anuncio ?? ""}
      </p>
    </header>
  );
}

export function Encabezado(props: { hoy: string; saludo: string; resumen: string; nota?: ReactNode }) {
  const idTitulo = useId();
  return (
    <section className="hello wrap" aria-labelledby={idTitulo}>
      <div>
        <h1 id={idTitulo} tabIndex={-1}>
          {tituloFecha(props.hoy)}
        </h1>
        <p className="greet">{props.saludo}</p>
        <p className="lede" data-slot="frase"></p>
        {props.resumen !== "" ? <p className="lede">{props.resumen}</p> : null}
      </div>
      {props.nota ?? null}
    </section>
  );
}
