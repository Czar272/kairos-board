// Historial del detalle (W14, ux-tablero.md §12.5): escalones en SVG, alternativa en texto y tabla por día.
// Está en ESTILO_PERMITIDO: el único style es --pc con varColor(). Todos los atributos del SVG son números
// calculados en logica/historial.ts; los únicos textos del SVG son literales («0 %», meses, «Hoy»).
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import type { HistoryDay } from "../../api/tipos";
import type { EstadoHistoria } from "../../estado/tipos";
import { varColor, type ColorIndice } from "../../logica/colores";
import { fechaCorta, formatoPeso } from "../../logica/formato";
import { extrasHistorial, graficoHistorial } from "../../logica/historial";
import { DETALLE } from "../../textos";
import { Icono } from "../comunes/Iconos";

// Márgenes del SVG para las etiquetas (px del viewBox).
const L = 44;
const R = 14;
const T = 14;
const B = 30;

/** Ancho del viewBox ≈ ancho real de la caja, para que las etiquetas no se encojan en móvil. */
function useAncho(ref: RefObject<HTMLElement | null>): number {
  const [ancho, setAncho] = useState(640);
  useEffect(() => {
    const el = ref.current;
    if (el === null || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entradas) => {
      const w = entradas[0]?.contentRect.width ?? 0;
      if (w > 0) setAncho(Math.round(Math.min(720, Math.max(280, w))));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return ancho;
}

function Grafico(props: { days: HistoryDay[]; hoy: string; ancho: number }) {
  const idLectura = useId();
  const W = props.ancho;
  const H = W < 480 ? 190 : 220;
  const ancho = W - L - R;
  const alto = H - T - B;
  const g = graficoHistorial(props.days, ancho, alto);
  if (g.k === "vacio") return null;
  const conPct = props.days.some((d) => d.percent !== null);
  if (!conPct) {
    return (
      <p className="ok-line">
        <Icono nombre="info" />
        <span>{DETALLE.historialSinPct}</span>
      </p>
    );
  }
  const ex = extrasHistorial(props.days, ancho, alto, props.hoy);
  const y = (v: number) => alto - (v / 100) * alto;
  return (
    <>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-labelledby={idLectura}>
        <g transform={`translate(${L} ${T})`}>
          {[0, 50, 100].map((v) => (
            <g key={v}>
              <line className="g" x1={0} x2={ancho} y1={y(v)} y2={y(v)} />
              <text className="lb" x={-8} y={y(v) + 4} textAnchor="end">
                {`${v} %`}
              </text>
            </g>
          ))}
          {g.marcas.map((m) => (
            <g key={m.x}>
              <line className="g" x1={m.x} x2={m.x} y1={alto} y2={alto + 5} />
              <text className="lb" x={m.x + 3} y={alto + 22}>
                {m.etiqueta}
              </text>
            </g>
          ))}
          {ex.huecos.map((h) => (
            <line key={h.x1} className="gap" x1={h.x1} x2={h.x2} y1={alto - 3} y2={alto - 3} />
          ))}
          {g.tramos.map((d, i) => (
            <path key={i} className="ln" d={d} />
          ))}
          {ex.puntos.map((p) => (
            <circle key={`${p.x}-${p.y}`} className="dot" cx={p.x} cy={p.y} r={4.5} />
          ))}
          {ex.xHoy !== null ? (
            <>
              <line className="now" x1={ex.xHoy} x2={ex.xHoy} y1={-6} y2={alto + 8} />
              <text className="nowt" x={ex.xHoy - 4} y={4} textAnchor="end">
                {DETALLE.hoy}
              </text>
            </>
          ) : null}
        </g>
      </svg>
      <p className="read" id={idLectura}>
        {g.alt}
      </p>
      {ex.puntos.length > 0 ? <p className="note2">{DETALLE.diasConAvance(ex.puntos.length)}</p> : null}
      {ex.huecos.map((h) => (
        <p key={h.desde} className="note2">
          {DETALLE.hueco(fechaCorta(h.desde), fechaCorta(h.hasta))}
        </p>
      ))}
      {ex.alcanceCrecio ? <p className="note2">{DETALLE.alcanceCrecio}</p> : null}
    </>
  );
}

function Tabla(props: { days: HistoryDay[] }) {
  return (
    <details>
      <summary>{DETALLE.verDatos}</summary>
      <table className="dtable">
        <thead>
          <tr>
            {DETALLE.columnas.map((c) => (
              <th key={c} scope="col">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {props.days.map((d, i) => (
            <tr key={i}>
              <td>{fechaCorta(d.day)}</td>
              <td>{d.percent === null ? DETALLE.sinCasillas : `${d.percent} %`}</td>
              <td>{DETALLE.pesoDia(formatoPeso(d.weight_done), formatoPeso(d.weight_total))}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}

export function Historial(props: { historia: EstadoHistoria | undefined; color: ColorIndice; inactivo: boolean; hoy: string; onReintentar: () => void }) {
  const idTitulo = useId();
  const ref = useRef<HTMLElement>(null);
  const ancho = useAncho(ref);
  const h = props.historia;
  const cargando = h === undefined || h.estado === "cargando";
  let cuerpo;
  if (cargando) {
    cuerpo = (
      <>
        <span className="sk sk-hist" aria-hidden="true" />
        <p className="loading-cap">{DETALLE.historialCargando}</p>
      </>
    );
  } else if (h.estado === "error") {
    // W22 (ajuste del orquestador): línea gris, sin role="alert".
    cuerpo = (
      <p className="ok-line">
        <Icono nombre="info" />
        <span>
          {`${DETALLE.historialFallo} `}
          <button type="button" className="linkbtn" onClick={props.onReintentar}>
            {DETALLE.historialReintentar}
          </button>
        </span>
      </p>
    );
  } else if (h.days.length < 2) {
    cuerpo = (
      <p className="ok-line">
        <Icono nombre="info" />
        <span>{DETALLE.historialVacio}</span>
      </p>
    );
  } else {
    cuerpo = (
      <>
        <Grafico days={h.days} hoy={props.hoy} ancho={ancho} />
        <Tabla days={h.days} />
      </>
    );
  }
  return (
    <section
      ref={ref}
      className="box hist"
      aria-labelledby={idTitulo}
      aria-busy={cargando ? "true" : undefined}
      style={{ "--pc": varColor(props.color, props.inactivo) }}
    >
      <header>
        <h2 id={idTitulo}>{DETALLE.historial}</h2>
        <span className="sub">{DETALLE.historialSub}</span>
      </header>
      {cuerpo}
    </section>
  );
}
