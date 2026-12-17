// Ruta o proyecto inexistente.
import { Enlace } from "../../enrutador";
import { NO_ENCONTRADO } from "../../textos";

export function NoEncontrado(props: { proyecto: boolean }) {
  return (
    <main id="principal" className="wrap">
      <section className="hello">
        <h1 tabIndex={-1}>{props.proyecto ? NO_ENCONTRADO.proyecto : NO_ENCONTRADO.pagina}</h1>
        <p>
          <Enlace to="/" className="linkbtn">
            {NO_ENCONTRADO.volver}
          </Enlace>
        </p>
      </section>
    </main>
  );
}
