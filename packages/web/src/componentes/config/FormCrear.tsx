// Formulario de alta de un proyecto (W4). Los errores 409/422 van junto al campo, con el message del servidor.
// El token no pasa por aquí: se entrega a onCreado, que lo deja en el estado local del diálogo del token.
import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { ClienteApi } from "../../api/cliente";
import type { Proyecto } from "../../api/tipos";
import type { Accion } from "../../estado/tipos";
import { errorNombreProyecto } from "../../logica/seguridad";
import { GESTION, textoErrorApi } from "../../textos";
import { Icono } from "../comunes/Iconos";

export function FormCrear(props: {
  api: ClienteApi;
  despachar: (a: Accion) => void;
  etiqueta: string;
  pista?: ReactNode;
  onCreado: (project: Proyecto, token: string, server: string) => void;
}) {
  const idCampo = useId();
  const idError = useId();
  const idPista = useId();
  const campo = useRef<HTMLInputElement>(null);
  const [nombre, setNombre] = useState("");
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState("");

  const crear = async (e: FormEvent) => {
    e.preventDefault();
    if (creando) return;
    const limpio = nombre.trim();
    setAviso("");
    const invalido = errorNombreProyecto(limpio);
    if (invalido !== null) {
      setError(invalido === "vacio" ? GESTION.nombreVacio : GESTION.nombreInvalido);
      campo.current?.focus();
      return;
    }
    setCreando(true);
    const r = await props.api.createProject(limpio);
    setCreando(false);
    if (r.ok) {
      setError(null);
      setNombre("");
      props.despachar({ t: "proyecto_creado", project: r.value.project });
      props.onCreado(r.value.project, r.value.token, r.value.setup.server);
      return;
    }
    const err = r.error;
    if (err.kind === "http" && (err.status === 409 || err.status === 422)) {
      setError(err.message ?? textoErrorApi(err));
      campo.current?.focus();
      return;
    }
    setAviso(textoErrorApi(err));
  };

  const ids: string[] = [];
  if (error === null) {
    // sin error, solo la pista
  } else ids.push(idError);
  if (props.pista === undefined) {
    // sin pista
  } else ids.push(idPista);
  const describe = ids.join(" ");
  return (
    <>
      <form className="inline-form" noValidate onSubmit={(e) => void crear(e)}>
        <label className="field2" htmlFor={idCampo}>
          <span>{props.etiqueta}</span>
          <input
            ref={campo}
            id={idCampo}
            className="inp"
            type="text"
            autoComplete="off"
            spellCheck={false}
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            aria-invalid={error !== null ? "true" : undefined}
            aria-describedby={describe === "" ? undefined : describe}
          />
        </label>
        <button className="btn-p" type="submit" disabled={creando}>
          {creando ? GESTION.creando : GESTION.crear}
        </button>
      </form>
      {error !== null ? (
        <p id={idError} className="ferr">
          <Icono nombre="late" />
          <span>{error}</span>
        </p>
      ) : null}
      {props.pista !== undefined ? (
        <p id={idPista} className="hint">
          {props.pista}
        </p>
      ) : null}
      {aviso !== "" ? (
        <p className="status-line" role="status">
          {aviso}
        </p>
      ) : null}
    </>
  );
}
