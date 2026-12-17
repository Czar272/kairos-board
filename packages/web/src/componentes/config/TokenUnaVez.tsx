// Token mostrado una sola vez (W4, W5; ux-tablero.md §12.4; B1, B7). El token vive solo en las props de este
// componente: nunca va al almacén, al historial, a la URL ni al almacenamiento, y nunca se anuncia.
import { useEffect, useId, useRef, useState } from "react";
import { flushSync } from "react-dom";
import { comandoLink, SERVIDOR_POR_DEFECTO } from "../../logica/comando";
import { TOKEN } from "../../textos";
import { copiarTexto, seleccionar } from "../comunes/copiar";
import { Dialogo } from "../comunes/Dialogo";
import { Icono } from "../comunes/Iconos";
import { LineaComando } from "../comunes/LineaComando";

export interface PropsTokenUnaVez {
  token: string;
  projectId: string;
  server: string | null;
  tipo: "nuevo" | "rotado";
  onCerrar: () => void;
  nombre?: string;
}

export function TokenUnaVez(props: PropsTokenUnaVez) {
  const idTitulo = useId();
  const codigo = useRef<HTMLElement>(null);
  const botonCopiar = useRef<HTMLButtonElement>(null);
  const [copiado, setCopiado] = useState(false);
  const [estadoCopia, setEstadoCopia] = useState<"" | "ok" | "fallo">("");
  const [guarda, setGuarda] = useState(false);
  const cerrar = useRef(props.onCerrar);
  cerrar.current = props.onCerrar;

  // (B1) Al salir de la página, el token se quita del DOM antes de que el bfcache lo congele.
  // No se usa visibilitychange: el usuario cambia a la terminal para pegarlo.
  useEffect(() => {
    const alOcultar = () => flushSync(() => cerrar.current());
    window.addEventListener("pagehide", alOcultar);
    return () => window.removeEventListener("pagehide", alOcultar);
  }, []);

  // La copia manual del plan B también cuenta como copiado.
  useEffect(() => {
    const alCopiar = () => {
      const sel = window.getSelection();
      if (codigo.current !== null && sel !== null && sel.rangeCount > 0 && codigo.current.contains(sel.anchorNode)) setCopiado(true);
    };
    document.addEventListener("copy", alCopiar);
    return () => document.removeEventListener("copy", alCopiar);
  }, []);

  // (B7) writeText solo al pulsar «Copiar token».
  const copiar = async () => {
    const ok = await copiarTexto(props.token);
    if (ok) {
      setCopiado(true);
      setEstadoCopia("ok");
      setGuarda(false);
    } else {
      seleccionar(codigo.current);
      setEstadoCopia("fallo");
    }
  };

  const intentarCerrar = () => {
    if (copiado) props.onCerrar();
    else setGuarda(true);
  };

  const titulo =
    props.tipo === "nuevo"
      ? props.nombre !== undefined
        ? TOKEN.tituloNuevo(props.nombre)
        : TOKEN.tituloNuevoSolo
      : props.nombre !== undefined
        ? TOKEN.tituloRotado(props.nombre)
        : TOKEN.tituloRotadoSolo;
  const comando = comandoLink(props.projectId, props.server ?? SERVIDOR_POR_DEFECTO);

  return (
    <Dialogo className="modal" tituloId={idTitulo} onCancelar={intentarCerrar}>
      <div className="mbody">
        <h2 id={idTitulo}>{titulo}</h2>
        <p>{TOKEN.entrada}</p>
        <div className="tokenbox">
          <code ref={codigo} translate="no" className="notranslate">
            {props.token}
          </code>
          <button ref={botonCopiar} type="button" autoFocus onClick={() => void copiar()}>
            {TOKEN.copiar}
          </button>
        </div>
        <p className={estadoCopia === "fallo" ? "copied warn" : "copied"} role="status" aria-live="polite">
          {estadoCopia === "ok" ? (
            <>
              <Icono nombre="check" />
              {TOKEN.copiado}
            </>
          ) : estadoCopia === "fallo" ? (
            TOKEN.noCopio
          ) : null}
        </p>
        <div className="notice">
          <Icono nombre="lock" />
          <div>
            <p>
              <b>{TOKEN.aviso}</b>
              {props.tipo === "rotado" ? (
                <>
                  {TOKEN.avisoRotado[0]}
                  <code translate="no">{`kairos link ${props.projectId}`}</code>
                  {TOKEN.avisoRotado[1]}
                </>
              ) : null}
            </p>
          </div>
        </div>
        <h3>{TOKEN.enlazar}</h3>
        <p>
          {TOKEN.instruccion[0]}
          <code>kairos.json</code>
          {TOKEN.instruccion[1]}
        </p>
        <LineaComando comando={comando} />
        <ul className="sub pistas">
          <li>{TOKEN.pistaPegar}</li>
          <li>
            {TOKEN.pistaCi[0]}
            <code>KAIROS_TOKEN</code>
            {TOKEN.pistaCi[1]}
          </li>
          {props.tipo === "nuevo" ? (
            <li>
              {TOKEN.pistaPush[0]}
              <code>kairos push</code>
              {TOKEN.pistaPush[1]}
            </li>
          ) : null}
        </ul>
        {guarda ? (
          <div className="notice err guard" role="alert">
            <Icono nombre="late" />
            <div>
              <p className="t">{TOKEN.guarda[0]}</p>
              <p>{TOKEN.guarda[1]}</p>
              <div className="row-actions">
                <button
                  type="button"
                  className="btn-2"
                  onClick={() => {
                    setGuarda(false);
                    botonCopiar.current?.focus();
                  }}
                >
                  {TOKEN.volver}
                </button>
                <button type="button" className="btn-2" onClick={() => props.onCerrar()}>
                  {TOKEN.cerrarSinCopiar}
                </button>
              </div>
            </div>
          </div>
        ) : null}
      </div>
      <div className="mfoot">
        <button type="button" className="btn-p" onClick={intentarCerrar}>
          {TOKEN.guardado}
        </button>
      </div>
    </Dialogo>
  );
}

export default TokenUnaVez;
