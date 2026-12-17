// Primera carga: la fecha (h1) y un aviso de carga, con esqueletos que no se animan si se pide menos movimiento.
import { tituloFecha } from "../../logica/formato";
import { APP } from "../../textos";

export function Cargando(props: { hoy: string }) {
  return (
    <main id="principal" className="wrap" aria-busy="true">
      <section className="hello">
        <h1>{tituloFecha(props.hoy)}</h1>
        <p className="greet" role="status">
          {APP.cargando}
        </p>
      </section>
      <div className="cards" aria-hidden="true">
        <div className="card sk" />
        <div className="card sk" />
      </div>
    </main>
  );
}
