// Tarjetas de proyecto (W10, C12, C13). El % y la siguiente tarea son los del snapshot, sin recalcular.
// Este archivo está en ESTILO_PERMITIDO (h1-web.md §7.2): los style solo reciben varColor(), pctCss() o un % de logica/gantt.
import type { ReactNode } from "react";
import type { Milestone, Proyecto } from "../../api/tipos";
import { Enlace } from "../../enrutador";
import { varColor, type ColorIndice } from "../../logica/colores";
import { diaLocalDeInstante } from "../../logica/fechas";
import { fechaCorta, formatoPeso, unirLista } from "../../logica/formato";
import { anchosSegmentos, pctCss } from "../../logica/gantt";
import { riesgoDeFila, riesgoTexto } from "../../logica/riesgo";
import { TAREA_SIN_TEXTO } from "../../logica/siguiente";
import type { Fila } from "../../logica/urgencia";
import { TARJETA } from "../../textos";
import { ChipEstado } from "../comunes/ChipEstado";
import { Icono } from "../comunes/Iconos";
import { InsigniaSalud } from "../comunes/InsigniaSalud";
import { LineaComando } from "../comunes/LineaComando";
import { Monograma } from "../comunes/Monograma";

/** Segmentos por hito: ancho = weight_total, relleno = milestone.percent del snapshot. */
export function Segmentos(props: { milestones: Milestone[] }) {
  const anchos = anchosSegmentos(props.milestones.map((m) => m.weight_total));
  return (
    <span className="segs" aria-hidden="true">
      {props.milestones.map((m, i) => (
        <span key={i} className="seg" style={{ width: `${anchos[i] ?? 0}%` }}>
          <i style={{ width: pctCss(m.percent) }} />
        </span>
      ))}
    </span>
  );
}

/** Contenedor que fija --pc con el color validado del proyecto. */
export function ColorProyecto(props: { color: ColorIndice; inactivo?: boolean; className?: string; children: ReactNode }) {
  return (
    <div className={props.className} style={{ "--pc": varColor(props.color, props.inactivo ?? false) }}>
      {props.children}
    </div>
  );
}

const pct = (p: number | null) => (p === null ? TARJETA.sinPct : `${p} %`);

function Hechos(props: { fila: Fila }) {
  const { fila } = props;
  const s = fila.proyecto.snapshot;
  const multi = s.tracks.length > 1;
  const filas: { dt: string; dd: ReactNode }[] = [];
  const pistas = fila.inactivo ? s.tracks : s.tracks.filter((t) => t.status === "active");
  for (const t of pistas) {
    const pre = multi && t.name ? `${t.name}: ` : "";
    // El separador va en el mismo nodo de texto que la tarea: así la tarea solo aparece suelta en «Para hoy».
    const linea = (texto: string, hito: string | null) =>
      hito ? (
        <>
          {`${texto} ·`}
          <span className="sub">{` ${hito}`}</span>
        </>
      ) : (
        texto
      );
    if (t.next.task !== null) {
      filas.push({ dt: fila.inactivo ? TARJETA.alVolver : TARJETA.sigue, dd: linea(pre + (t.next.task || TAREA_SIN_TEXTO), t.next.milestone) });
    } else if (t.next.waiting_on.length > 0 || t.next.meanwhile !== null) {
      if (t.next.waiting_on.length > 0) {
        filas.push({ dt: TARJETA.esperando, dd: linea(pre + unirLista(t.next.waiting_on), t.next.milestone) });
      }
      if (t.next.meanwhile !== null) {
        filas.push({ dt: TARJETA.mientrasTanto, dd: linea(t.next.meanwhile.task || TAREA_SIN_TEXTO, t.next.meanwhile.milestone) });
      }
    } else {
      filas.push({ dt: TARJETA.sigue, dd: pre + TARJETA.todoHecho });
    }
  }
  const p = fila.primera;
  if (p !== null) {
    filas.push({
      dt: TARJETA.proximaFecha,
      dd: (
        <>
          <ChipEstado milestone={p.milestone} />{" "}
          <span className="sub">{`${p.milestone.id}${multi && p.track.name ? ` de ${p.track.name}` : ""}, ${TARJETA.venceEn(p.dleft)}`}</span>
        </>
      ),
    });
  }
  return (
    <dl className="facts">
      {filas.map((f, i) => (
        <div key={i}>
          <dt>{f.dt}</dt>
          <dd>{f.dd}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Tarjeta(props: { fila: Fila; color: ColorIndice; hoy: string }) {
  const { fila } = props;
  const p = fila.proyecto;
  const s = p.snapshot;
  const riesgo = riesgoDeFila(fila, props.hoy);
  const idTitulo = `c-${p.id}`;
  return (
    <article
      id={`tarjeta-${p.id}`}
      className={fila.inactivo ? "card paused" : "card"}
      style={{ "--pc": varColor(props.color, fila.inactivo) }}
      aria-labelledby={idTitulo}
    >
      <header>
        <Monograma nombre={p.name} />
        <h3 id={idTitulo}>
          <Enlace to={`/proyecto/${p.id}`} volverFoco={`tarjeta-${p.id}`}>
            {p.name}
          </Enlace>
        </h3>
        <InsigniaSalud salud={fila.salud} edad={fila.edad} frescura={fila.frescura} />
      </header>
      <div className="pct">
        <b>{pct(s.project.percent)}</b>
        <Segmentos milestones={s.tracks.flatMap((t) => t.milestones)} />
        <small>{TARJETA.peso(formatoPeso(s.project.weight_done), formatoPeso(s.project.weight_total))}</small>
      </div>
      {riesgo !== null ? (
        <p className="soon-note">
          <Icono nombre="soon" />
          <span>
            {riesgoTexto(riesgo, s.tracks.length > 1)} <span className="est">{TARJETA.estimacion}</span>
          </span>
        </p>
      ) : null}
      <Hechos fila={fila} />
      <footer>{TARJETA.pie(fila.edad, s.commit, s.detail === "full")}</footer>
    </article>
  );
}

export function TarjetaSinEnvio(props: { proyecto: Proyecto; color: ColorIndice }) {
  const p = props.proyecto;
  const idTitulo = `c-${p.id}`;
  return (
    <article id={`tarjeta-${p.id}`} className="card nosnap" style={{ "--pc": varColor(props.color) }} aria-labelledby={idTitulo}>
      <header>
        <Monograma nombre={p.name} />
        <h3 id={idTitulo}>{p.name}</h3>
        <span className="health none">
          <Icono nombre="none" />
          {TARJETA.sinDatos}
        </span>
      </header>
      <p className="waiting">{TARJETA.esperandoEnvio}</p>
      <p>
        {TARJETA.despuesDeLink[0]}
        <code>kairos link</code>
        {TARJETA.despuesDeLink[1]}
      </p>
      <LineaComando comando="kairos push" />
      <footer>{TARJETA.creado(fechaCorta(diaLocalDeInstante(p.created_at)), p.token_hint)}</footer>
    </article>
  );
}
