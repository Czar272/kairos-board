// Entrada (W1; ux-tablero.md §12.1). El login es un enlace <a>, no un <form>: es una navegación GET a la API
// que redirige a GitHub (la CSP tiene form-action 'self', así que un formulario no podría seguir esa redirección).
// ?login_error= solo elige un texto de la lista cerrada: el valor crudo nunca se pinta.
import { urlEntrar } from "../../logica/seguridad";
import type { MotivoSalida } from "../../estado/tipos";
import { BETA, ENTRADA, loginErrorPartes } from "../../textos";
import { Icono } from "../comunes/Iconos";

export function Entrada(props: { ruta: string; loginError: string | null; salida: MotivoSalida | null; onDemo?: () => void }) {
  const error = props.loginError === "not_invited" ? null : loginErrorPartes(props.loginError);
  const motivo: readonly string[] | null = props.salida === null ? null : ENTRADA[props.salida];

  if (props.loginError === "not_invited") {
    return (
      <main id="principal" className="login wrap">
        <div className="sheet beta">
          <p className="brand">{ENTRADA.titulo}</p>
          <h1>{BETA.titulo}</h1>
          <p>{BETA.texto}</p>
          <p>{BETA.otraCuenta}</p>
          <a className="btn-p" href={urlEntrar(props.ruta)}>
            {BETA.boton}
          </a>
          <p className="sub">{BETA.pie}</p>
        </div>
      </main>
    );
  }

  return (
    <main id="principal" className="login wrap">
      <div className="sheet">
        <h1>{ENTRADA.titulo}</h1>
        <p className="lede">{ENTRADA.lema}</p>
        {error !== null ? (
          <div className="notice err" role="alert">
            <Icono nombre="late" />
            <div>
              <p className="t">{error[0]}</p>
              <p>{error[1]}</p>
            </div>
          </div>
        ) : motivo === null ? null : (
          <div className="notice" role="status">
            <Icono nombre="info" />
            <div>
              {motivo.length > 1 ? <p className="t">{motivo[0]}</p> : null}
              <p>{motivo[motivo.length - 1]}</p>
            </div>
          </div>
        )}
        <a className="btn-p" href={urlEntrar(props.ruta)}>
          {ENTRADA.boton}
        </a>
        {props.onDemo !== undefined ? (
          <button type="button" className="btn-2" onClick={props.onDemo}>
            {ENTRADA.demo}
          </button>
        ) : null}
        <ul className="sub hechos">
          {ENTRADA.hechos.map((h) => (
            <li key={h}>{h}</li>
          ))}
        </ul>
        <figure className="ejemplo" aria-hidden="true">
          <div className="ftask">
            <p className="tt">{ENTRADA.ejemplo.tarea}</p>
            <p className="where">
              <b>{ENTRADA.ejemplo.proyecto}</b>
              <span className="sub">{ENTRADA.ejemplo.donde}</span>
            </p>
          </div>
          <figcaption className="sub">{ENTRADA.ejemplo.pie}</figcaption>
        </figure>
      </div>
    </main>
  );
}
