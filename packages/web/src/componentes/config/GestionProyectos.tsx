// Gestión de proyectos (W4–W7): crear, renombrar en línea, rotar el token y borrar, con confirmación.
// El token de crear o rotar vive solo en el estado local de este componente mientras se muestra (W4).
import { useId, useRef, useState, type FormEvent } from "react";
import type { ApiError, ClienteApi } from "../../api/cliente";
import type { Proyecto } from "../../api/tipos";
import type { Accion } from "../../estado/tipos";
import { diaLocalDeInstante, hoyLocal } from "../../logica/fechas";
import { edadDias } from "../../logica/frescura";
import { fechaCorta } from "../../logica/formato";
import { errorNombreProyecto } from "../../logica/seguridad";
import { GESTION, ROTAR, textoErrorApi } from "../../textos";
import { Dialogo } from "../comunes/Dialogo";
import { Icono } from "../comunes/Iconos";
import { ConfirmarBorrado } from "./ConfirmarBorrado";
import { FormCrear } from "./FormCrear";
import { TokenUnaVez } from "./TokenUnaVez";

const es404 = (e: ApiError) => e.kind === "http" && e.status === 404;

type TokenVisible = { token: string; projectId: string; server: string | null; tipo: "nuevo" | "rotado"; nombre: string };

function ConfirmarRotacion(props: { proyecto: Proyecto; onConfirmar: () => Promise<string | null>; onCancelar: () => void }) {
  const idTitulo = useId();
  const [enCurso, setEnCurso] = useState(false);
  const [fallo, setFallo] = useState<string | null>(null);
  const confirmar = async () => {
    setEnCurso(true);
    setFallo(null);
    const error = await props.onConfirmar();
    if (error !== null) {
      setEnCurso(false);
      setFallo(error);
    }
  };
  return (
    <Dialogo className="modal" tituloId={idTitulo} onCancelar={() => (enCurso ? undefined : props.onCancelar())}>
      <div className="mbody">
        <h2 id={idTitulo}>{ROTAR.titulo(props.proyecto.name)}</h2>
        <p>{ROTAR.texto1(props.proyecto.token_hint)}</p>
        <p>
          {ROTAR.texto2[0]}
          <code translate="no">{`kairos link ${props.proyecto.id}`}</code>
          {ROTAR.texto2[1]}
        </p>
        <p>{ROTAR.texto3}</p>
        {fallo !== null ? (
          <div className="notice err" role="alert">
            <Icono nombre="late" />
            <div>
              <p className="t">{ROTAR.sinRespuesta[0]}</p>
              <p>{fallo === "" ? ROTAR.sinRespuesta[1] : fallo}</p>
            </div>
          </div>
        ) : null}
      </div>
      <div className="mfoot">
        <button type="button" className="btn-2" autoFocus disabled={enCurso} onClick={props.onCancelar}>
          {GESTION.cancelar}
        </button>
        <button type="button" className="btn-p" disabled={enCurso} onClick={() => void confirmar()}>
          {enCurso ? ROTAR.enCurso : fallo !== null ? ROTAR.reintentar : ROTAR.confirmar}
        </button>
      </div>
    </Dialogo>
  );
}

function FilaProyecto(props: {
  proyecto: Proyecto;
  hoy: string;
  api: ClienteApi;
  despachar: (a: Accion) => void;
  onRotar: () => void;
  onBorrar: () => void;
  onAviso: (t: string) => void;
}) {
  const p = props.proyecto;
  const idCampo = useId();
  const idError = useId();
  const [editando, setEditando] = useState(false);
  const [nombre, setNombre] = useState(p.name);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const botonRenombrar = useRef<HTMLButtonElement>(null);

  const cerrarEdicion = () => {
    setEditando(false);
    setError(null);
    queueMicrotask(() => botonRenombrar.current?.focus());
  };

  const guardar = async (e: FormEvent) => {
    e.preventDefault();
    if (guardando) return;
    const limpio = nombre.trim();
    const invalido = errorNombreProyecto(limpio);
    if (invalido !== null) {
      setError(invalido === "vacio" ? GESTION.nombreVacio : GESTION.nombreInvalido);
      return;
    }
    if (limpio === p.name) {
      cerrarEdicion();
      return;
    }
    setGuardando(true);
    const r = await props.api.renameProject(p.id, limpio);
    setGuardando(false);
    if (r.ok) {
      props.despachar({ t: "proyecto_renombrado", project: r.value.project });
      props.onAviso(GESTION.renombrado(r.value.project.name));
      cerrarEdicion();
      return;
    }
    const err = r.error;
    if (es404(err)) {
      // (§3.1) Ya no existe: se quita del tablero y el aviso lo cuenta.
      setEditando(false);
      setError(null);
      props.despachar({ t: "proyecto_borrado", id: p.id });
      props.onAviso(textoErrorApi(err));
      return;
    }
    setError(err.kind === "http" && (err.status === 409 || err.status === 422) ? (err.message ?? GESTION.errorGenerico) : textoErrorApi(err) || GESTION.errorGenerico);
  };

  const meta =
    (p.last_seen_at !== null ? GESTION.ultimoEnvio(edadDias(p.last_seen_at, props.hoy)) : GESTION.sinEnvios) +
    GESTION.meta(p.token_hint, fechaCorta(diaLocalDeInstante(p.token_created_at)));

  return (
    <li className="prow">
      {editando ? (
        <form className="inline-form" noValidate onSubmit={(e) => void guardar(e)}>
          <label className="vh" htmlFor={idCampo}>
            {GESTION.nombreNuevoEtiqueta(p.name)}
          </label>
          <input
            id={idCampo}
            className="inp"
            type="text"
            autoComplete="off"
            autoFocus
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                e.stopPropagation();
                setNombre(p.name);
                cerrarEdicion();
              }
            }}
            aria-invalid={error !== null ? "true" : undefined}
            aria-describedby={error !== null ? idError : undefined}
          />
          <button type="submit" className="btn-p" disabled={guardando}>
            {guardando ? GESTION.guardando : GESTION.guardar}
          </button>
          <button
            type="button"
            className="btn-2"
            onClick={() => {
              setNombre(p.name);
              cerrarEdicion();
            }}
          >
            {GESTION.cancelar}
          </button>
          {error !== null ? (
            <p id={idError} className="ferr">
              <Icono nombre="late" />
              <span>{error}</span>
            </p>
          ) : null}
        </form>
      ) : (
        <div className="pmain">
          <p className="pname">{p.name}</p>
          <p className="pmeta">{meta}</p>
        </div>
      )}
      {editando ? null : (
        <div className="pacts">
          <button
            ref={botonRenombrar}
            type="button"
            className="linkbtn"
            aria-label={GESTION.renombrarEtiqueta(p.name)}
            onClick={() => {
              setNombre(p.name);
              setEditando(true);
            }}
          >
            {GESTION.renombrar}
          </button>
          <button type="button" className="linkbtn" aria-label={GESTION.rotarEtiqueta(p.name)} onClick={props.onRotar}>
            {GESTION.rotar}
          </button>
          <button type="button" className="linkbtn del" aria-label={GESTION.borrarEtiqueta(p.name)} onClick={props.onBorrar}>
            {GESTION.borrar}
          </button>
        </div>
      )}
    </li>
  );
}

export function GestionProyectos(props: { proyectos: Proyecto[]; api: ClienteApi; despachar: (a: Accion) => void }) {
  const idTitulo = useId();
  const [token, setToken] = useState<TokenVisible | null>(null);
  const [rotando, setRotando] = useState<Proyecto | null>(null);
  const [borrando, setBorrando] = useState<Proyecto | null>(null);
  const [aviso, setAviso] = useState("");
  const hoy = hoyLocal(new Date());

  const rotar = async (p: Proyecto): Promise<string | null> => {
    const r = await props.api.rotateToken(p.id);
    if (!r.ok) {
      const e = r.error;
      if (es404(e)) {
        // (§3.1) Ya no existe: se cierra la confirmación, se quita del tablero y el aviso lo cuenta.
        setRotando(null);
        props.despachar({ t: "proyecto_borrado", id: p.id });
        setAviso(textoErrorApi(e));
        return null;
      }
      return e.kind === "network" || e.kind === "timeout" ? "" : textoErrorApi(e);
    }
    props.despachar({ t: "token_rotado", id: p.id, token_hint: r.value.token_hint, token_created_at: r.value.token_created_at });
    setRotando(null);
    setToken({ token: r.value.token, projectId: p.id, server: null, tipo: "rotado", nombre: p.name });
    return null;
  };

  const borrar = async (p: Proyecto): Promise<boolean> => {
    const r = await props.api.deleteProject(p.id);
    if (!r.ok && !es404(r.error)) return false; // un 404 al borrar es un éxito
    setBorrando(null);
    props.despachar({ t: "proyecto_borrado", id: p.id });
    setAviso(GESTION.borrado(p.name));
    return true;
  };

  return (
    <section className="gestion" aria-labelledby={idTitulo}>
      <div className="sec-h">
        <h3 id={idTitulo}>{GESTION.titulo}</h3>
        <span className="sub">{GESTION.contador(props.proyectos.length)}</span>
      </div>
      <p className="sub">
        {GESTION.intro[0]}
        <code>kairos push</code>
        {GESTION.intro[1]}
      </p>
      <FormCrear
        api={props.api}
        despachar={props.despachar}
        etiqueta={GESTION.campo}
        pista={
          <>
            {GESTION.pista[0]}
            <code>proyecto:</code>
            {GESTION.pista[1]}
          </>
        }
        onCreado={(project, t, server) => setToken({ token: t, projectId: project.id, server, tipo: "nuevo", nombre: project.name })}
      />
      <ul className="plist">
        {props.proyectos.map((p) => (
          <FilaProyecto
            key={p.id}
            proyecto={p}
            hoy={hoy}
            api={props.api}
            despachar={props.despachar}
            onRotar={() => setRotando(p)}
            onBorrar={() => setBorrando(p)}
            onAviso={setAviso}
          />
        ))}
      </ul>
      <p className="status-line" aria-live="polite">
        {aviso}
      </p>
      {rotando !== null ? <ConfirmarRotacion proyecto={rotando} onConfirmar={() => rotar(rotando)} onCancelar={() => setRotando(null)} /> : null}
      {borrando !== null ? <ConfirmarBorrado proyecto={borrando} onConfirmar={() => borrar(borrando)} onCancelar={() => setBorrando(null)} /> : null}
      {token !== null ? (
        <TokenUnaVez
          token={token.token}
          projectId={token.projectId}
          server={token.server}
          tipo={token.tipo}
          nombre={token.nombre}
          onCerrar={() => setToken(null)}
        />
      ) : null}
    </section>
  );
}

export default GestionProyectos;
