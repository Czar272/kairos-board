// El board no cargó y no hay copia válida: texto del error y «Reintentar» (nunca reintenta solo, W22).
import type { ApiError } from "../../api/cliente";
import { tituloFecha } from "../../logica/formato";
import { APP, textoErrorApi } from "../../textos";
import { Icono } from "../comunes/Iconos";

export function AvisoError(props: { hoy: string; error: ApiError | null; onReintentar: () => void }) {
  const texto = props.error !== null ? textoErrorApi(props.error) : "";
  return (
    <main id="principal" className="wrap">
      <section className="hello">
        <h1>{tituloFecha(props.hoy)}</h1>
      </section>
      <div className="notice err" role="alert">
        <Icono nombre="late" />
        <div>
          <p>{texto || textoErrorApi({ kind: "http", status: 500, code: null, message: null, retryAfterSeconds: null })}</p>
          <button type="button" className="btn-2" onClick={props.onReintentar}>
            {APP.reintentar}
          </button>
        </div>
      </div>
    </main>
  );
}
