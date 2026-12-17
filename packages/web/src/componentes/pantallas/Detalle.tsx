// Detalle mínimo de E1 (la línea de tiempo y el historial llegan en E2/E3): pistas, hitos y chips del snapshot.
import type { Proyecto } from "../../api/tipos";
import { Enlace } from "../../enrutador";
import { diaLocalDeInstante } from "../../logica/fechas";
import { fechaCorta, formatoPeso } from "../../logica/formato";
import { DETALLE } from "../../textos";
import { ChipEstado } from "../comunes/ChipEstado";

export function Detalle(props: { proyecto: Proyecto }) {
  const p = props.proyecto;
  const s = p.snapshot;
  return (
    <main id="principal" className="wrap detalle">
      <p>
        <Enlace to="/" className="linkbtn">
          {DETALLE.volver}
        </Enlace>
      </p>
      <section className="hello">
        <h1 tabIndex={-1}>{p.name}</h1>
        {s === null ? (
          <p>{DETALLE.sinEnvio}</p>
        ) : (
          <>
            <p className="sub">{DETALLE.procedencia(fechaCorta(diaLocalDeInstante(s.generated_at)), s.commit, s.detail === "full")}</p>
            {s.project.name !== p.name ? <p className="sub">{DETALLE.alias(s.project.name)}</p> : null}
            <p className="lede">
              <b>{s.project.percent === null ? "—" : `${s.project.percent} %`}</b>{" "}
              {DETALLE.peso(formatoPeso(s.project.weight_done), formatoPeso(s.project.weight_total), s.tracks.length)}
            </p>
          </>
        )}
      </section>
      {s?.tracks.map((t, i) => (
        <section key={i} className="sheet pista" aria-label={t.name ? DETALLE.pista(t.name) : DETALLE.hitos}>
          <h2>{t.name ? DETALLE.pista(t.name) : DETALLE.hitos}</h2>
          <p className="sub">{DETALLE.estadoPista[t.status]}</p>
          {t.goal ? (
            <p>
              {DETALLE.meta}
              {t.goal}
            </p>
          ) : null}
          <ol className="hitos">
            {t.milestones.map((m) => (
              <li key={m.id}>
                <p>
                  <b>{m.name}</b>
                </p>
                <p className="row">
                  <ChipEstado milestone={m} /> <span className="sub">{m.percent === null ? "—" : `${m.percent} %`}</span>
                </p>
              </li>
            ))}
          </ol>
        </section>
      ))}
    </main>
  );
}
