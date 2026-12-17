// Caja de una pista en el detalle (W13, ux-tablero.md §12.5): meta, %, siguiente, terceros y la línea de hitos.
// Las tareas son texto, nunca casillas marcables (no-meta: la web no edita el ROADMAP).
import { useId } from "react";
import type { Milestone, Track } from "../../api/tipos";
import { diasEntre } from "../../logica/fechas";
import { formatoPeso, unirLista } from "../../logica/formato";
import { esRiesgoAnticipado } from "../../logica/riesgo";
import { hitoDeSiguiente, TAREA_SIN_TEXTO } from "../../logica/siguiente";
import { DETALLE, TARJETA } from "../../textos";
import { Icono, type NombreIcono } from "../comunes/Iconos";
import { ChipEstado } from "../comunes/ChipEstado";
import { Monograma } from "../comunes/Monograma";
import { MiniBloque } from "../gantt/MiniBloque";
import { Segmentos } from "../tablero/Tarjeta";

const pct = (p: number | null) => (p === null ? TARJETA.sinPct : `${p} %`);

const NODO: Record<"overdue" | "at_risk" | "on_time" | "met", { icono: NombreIcono; clase: string }> = {
  overdue: { icono: "late", clase: "late-c" },
  at_risk: { icono: "risk", clase: "risk-c" },
  on_time: { icono: "ok", clase: "ok-c" },
  met: { icono: "met", clase: "met-c" },
};

function Siguiente(props: { track: Track; nombreProyecto: string }) {
  const n = props.track.next;
  if (n.task !== null) {
    return (
      <div className="nextbox">
        <span className="s-pill big">
          <Monograma nombre={props.nombreProyecto} />
          <span className="k">{DETALLE.siguiente}</span>
          <span>{n.task || TAREA_SIN_TEXTO}</span>
        </span>
        {n.milestone !== null ? <span className="sub">{n.milestone}</span> : null}
      </div>
    );
  }
  if (n.waiting_on.length > 0 || n.meanwhile !== null) {
    return (
      <div className="nextbox">
        {n.waiting_on.length > 0 ? (
          <span>
            <b>{DETALLE.esperando}</b>
            {unirLista(n.waiting_on)}
          </span>
        ) : null}
        {n.meanwhile !== null ? (
          <>
            <span className="s-pill big mw">
              <Monograma nombre={props.nombreProyecto} />
              <span className="k">{DETALLE.mientrasTanto}</span>
              <span>{n.meanwhile.task || TAREA_SIN_TEXTO}</span>
            </span>
            <span className="sub">{n.meanwhile.milestone}</span>
          </>
        ) : null}
      </div>
    );
  }
  return (
    <div className="nextbox">
      <span>{DETALLE.todoHechoPista}</span>
    </div>
  );
}

function Tareas(props: { milestone: Milestone }) {
  const m = props.milestone;
  const tareas = m.tasks ?? [];
  return (
    <details open={!m.complete}>
      <summary>{m.complete ? DETALLE.tareasCerradas(m.total) : DETALLE.tareasAbiertas(m.done, m.total)}</summary>
      <ul className="tasks">
        {tareas.map((k, i) => {
          const texto = k.text || TAREA_SIN_TEXTO;
          return (
            <li key={i} className={k.done ? "done" : k.external ? "ext" : undefined}>
              <span aria-hidden="true">{k.done ? "☑ " : "☐ "}</span>
              <span className="vh">{k.done ? DETALLE.hecha : DETALLE.pendiente}</span>
              {k.done ? <s>{texto}</s> : <span>{texto}</span>}
              {k.weight !== 1 ? <em>{` ${DETALLE.pesoTarea(formatoPeso(k.weight))}`}</em> : null}
              {k.external ? <em>{` ${DETALLE.deTerceros}`}</em> : null}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function Hito(props: { milestone: Milestone; esSiguiente: boolean; full: boolean; hoy: string; activo: boolean }) {
  const m = props.milestone;
  const d = m.deadline;
  const nodo = m.complete ? NODO.met : d !== null ? NODO[d.status] : { icono: "none" as const, clase: "none-c" };
  const riesgo = props.activo && esRiesgoAnticipado(m, props.hoy) && d !== null;
  return (
    <li>
      <span className={`node ${nodo.clase}`}>
        <Icono nombre={nodo.icono} />
      </span>
      <div>
        <div className="mh">
          <h3>{m.name}</h3>
          <ChipEstado milestone={m} />
          {props.esSiguiente ? <span className="nexttag">{DETALLE.siguienteHito}</span> : null}
        </div>
        <div className="mline">
          <MiniBloque milestone={m} />
          <span>{`${DETALLE.tareas(m.done, m.total)} · ${DETALLE.pesoHito(pct(m.percent))}`}</span>
          {riesgo ? (
            <span className="soon">
              <Icono nombre="soon" />
              {DETALLE.riesgoHito(diasEntre(props.hoy, d.date))}
              <span className="est">{TARJETA.estimacion}</span>
            </span>
          ) : null}
        </div>
        {props.full && m.tasks !== undefined ? <Tareas milestone={m} /> : null}
      </div>
    </li>
  );
}

export function Pista(props: { track: Track; nombreProyecto: string; full: boolean; hoy: string; proyectoActivo: boolean }) {
  const t = props.track;
  const idTitulo = useId();
  const siguiente = hitoDeSiguiente(t);
  const activo = props.proyectoActivo && t.status === "active";
  return (
    <section className="box track" aria-labelledby={idTitulo}>
      <header>
        <h2 id={idTitulo}>{t.name ? DETALLE.pista(t.name) : DETALLE.hitos}</h2>
        <code>{t.file}</code>
        <span className="sub">{DETALLE.estadoPista[t.status]}</span>
      </header>
      <p className="goal">
        <b>{DETALLE.meta}</b>
        {t.goal ?? DETALLE.sinMeta}
      </p>
      <div className="tpct">
        <span>{pct(t.percent)}</span>
        <Segmentos milestones={t.milestones} />
        <span>{DETALLE.pesoPista(formatoPeso(t.weight_done), formatoPeso(t.weight_total))}</span>
      </div>
      <Siguiente track={t} nombreProyecto={props.nombreProyecto} />
      {t.external_pending.length > 0 ? (
        <p className="summ-note">
          {DETALLE.terceros}
          {`${unirLista(t.external_pending)}.`}
        </p>
      ) : null}
      <ol className="msl">
        {t.milestones.map((m, i) => (
          <Hito key={i} milestone={m} esSiguiente={activo && m === siguiente} full={props.full} hoy={props.hoy} activo={activo} />
        ))}
      </ol>
    </section>
  );
}
