// Detalle /proyecto/<id> (W13, W14; ux-tablero.md §12.5): cabecera, historial, aviso summary, pistas, avisos del
// lector y pie. Todo sale del snapshot tal cual: el % y los estados nunca se recalculan aquí.
import { useEffect, useId } from "react";
import type { Proyecto } from "../../api/tipos";
import type { EstadoHistoria } from "../../estado/tipos";
import { Enlace, navegar } from "../../enrutador";
import type { ColorIndice } from "../../logica/colores";
import { diaLocalDeInstante } from "../../logica/fechas";
import { fechaCorta, formatoPeso } from "../../logica/formato";
import { riesgoDeFila, riesgoTexto } from "../../logica/riesgo";
import { planificar } from "../../logica/urgencia";
import { DETALLE, TARJETA } from "../../textos";
import { Icono } from "../comunes/Iconos";
import { InsigniaSalud } from "../comunes/InsigniaSalud";
import { Monograma } from "../comunes/Monograma";
import { Historial } from "../detalle/Historial";
import { Pista } from "../detalle/Pista";
import { ColorProyecto, Segmentos, TarjetaSinEnvio } from "../tablero/Tarjeta";

/** Esc vuelve al tablero con el foco en la tarjeta de este proyecto, salvo que haya un diálogo abierto. */
function useEscVuelve(id: string) {
  useEffect(() => {
    const alPulsar = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      if (document.querySelector("dialog[open]") !== null) return;
      e.preventDefault();
      navegar("/", { enfocar: `tarjeta-${id}` });
    };
    document.addEventListener("keydown", alPulsar);
    return () => document.removeEventListener("keydown", alPulsar);
  }, [id]);
}

function Volver(props: { id: string }) {
  return (
    <p className="back-line">
      <Enlace to="/" className="back" enfocar={`tarjeta-${props.id}`}>
        {DETALLE.volver}
        <span className="vh">{DETALLE.volverOculto}</span>
      </Enlace>
    </p>
  );
}

export function Detalle(props: {
  proyecto: Proyecto;
  color: ColorIndice;
  historia: EstadoHistoria | undefined;
  hoy: string;
  onReintentarHistoria: () => void;
  onGestionar: () => void;
}) {
  const p = props.proyecto;
  const s = p.snapshot;
  const idAvisos = useId();
  useEscVuelve(p.id);

  if (s === null) {
    return (
      <main id="principal" className="wrap detalle">
        <Volver id={p.id} />
        <h1 tabIndex={-1} className="det-solo">
          {p.name}
        </h1>
        <div className="cards">
          <TarjetaSinEnvio proyecto={p} color={props.color} />
        </div>
      </main>
    );
  }

  const plan = planificar([p], props.hoy);
  const fila = plan.activos[0] ?? plan.inactivos[0]!;
  const multi = s.tracks.length > 1;
  const full = s.detail === "full";
  const riesgo = riesgoDeFila(fila, props.hoy);

  return (
    <main id="principal" className="wrap detalle">
      <ColorProyecto color={props.color} inactivo={fila.inactivo}>
        <Volver id={p.id} />
        <div className="det-head">
          <div>
            <h1 tabIndex={-1}>
              <Monograma nombre={p.name} />
              <span>{p.name}</span>
            </h1>
            <p className="prov">
              <InsigniaSalud salud={fila.salud} edad={fila.edad} frescura={fila.frescura} />
              <span>{DETALLE.procedencia(fechaCorta(diaLocalDeInstante(s.generated_at)), s.commit, full)}</span>
            </p>
            {s.project.name !== p.name ? <p className="alias">{DETALLE.alias(s.project.name)}</p> : null}
          </div>
          <div className="bigpct">
            <span className="n">{s.project.percent === null ? TARJETA.sinPct : `${s.project.percent} %`}</span>
            <Segmentos milestones={s.tracks.flatMap((t) => t.milestones)} />
            <small>
              {DETALLE.peso(formatoPeso(s.project.weight_done), formatoPeso(s.project.weight_total), s.tracks.length)}
              {s.project.scope === "draft" ? DETALLE.borrador : ""}
            </small>
            {riesgo !== null ? (
              <p className="soon-note">
                <Icono nombre="soon" />
                <span>
                  {riesgoTexto(riesgo, multi)} <span className="est">{TARJETA.estimacion}</span>
                </span>
              </p>
            ) : null}
          </div>
        </div>
        <div className="dgrid">
          <Historial historia={props.historia} color={props.color} inactivo={fila.inactivo} hoy={props.hoy} onReintentar={props.onReintentarHistoria} />
          {!full ? (
            <div className="notice">
              <Icono nombre="info" />
              <div>
                <p>{DETALLE.resumen(p.name)}</p>
                <p className="sub">
                  {DETALLE.resumenComo[0]}
                  <code>{'"detail": "full"'}</code>
                  {DETALLE.resumenComo[1]}
                  <code>kairos.json</code>
                  {DETALLE.resumenComo[2]}
                  <code>kairos push</code>
                  {DETALLE.resumenComo[3]}
                </p>
              </div>
            </div>
          ) : null}
          {s.tracks.map((t, i) => (
            <Pista key={i} track={t} nombreProyecto={p.name} full={full} hoy={props.hoy} proyectoActivo={!fila.inactivo} />
          ))}
          <section className="box" aria-labelledby={idAvisos}>
            <h2 id={idAvisos}>{DETALLE.avisos}</h2>
            {s.warnings.length > 0 ? (
              <ul className="warns">
                {s.warnings.map((w, i) => (
                  <li key={i}>
                    <code>{`${w.file}:${w.line}`}</code>
                    <span>{w.message}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="ok-line">
                <Icono nombre="met" className="ic met-c" />
                <span>{DETALLE.sinAvisos}</span>
              </p>
            )}
          </section>
          <p className="det-foot">
            <button type="button" className="linkbtn" onClick={props.onGestionar}>
              {DETALLE.gestionar}
            </button>
          </p>
        </div>
      </ColorProyecto>
    </main>
  );
}
