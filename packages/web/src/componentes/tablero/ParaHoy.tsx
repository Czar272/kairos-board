// «Para hoy» y «Si te queda tiempo» (W9). Sin «Hoy toca» ni «For today» en ninguna parte.
// Este archivo está en ESTILO_PERMITIDO: el único style es --pc con varColor().
import { useId } from "react";
import { varColor, type ColorIndice } from "../../logica/colores";
import { unirLista } from "../../logica/formato";
import { siguienteDe, type Siguiente } from "../../logica/siguiente";
import type { Fila, Plan } from "../../logica/urgencia";
import { motivoTexto, TABLERO } from "../../textos";
import { ChipEstado } from "../comunes/ChipEstado";
import { Monograma } from "../comunes/Monograma";

function textoSiguiente(s: Siguiente): string {
  switch (s.k) {
    case "tarea":
      return s.tarea;
    case "mientras":
      return TABLERO.mientrasTanto + s.tarea;
    case "esperando":
      return TABLERO.esperandoTerceros;
    case "nada":
      return TABLERO.sinTarea;
  }
}

const capitalizar = (t: string) => t.charAt(0).toLocaleUpperCase("es") + t.slice(1);

function NotaPrincipal(props: { fila: Fila; color: ColorIndice }) {
  const f = props.fila;
  const s = siguienteDe(f);
  const tracks = f.proyecto.snapshot.tracks;
  const track = s.k === "nada" ? null : s.track;
  const hito = s.k === "nada" ? null : (track?.milestones.find((m) => m.id === s.hito && !m.complete) ?? track?.milestones.find((m) => m.id === s.hito) ?? null);
  const conFecha = hito?.deadline ? hito : (f.primera?.milestone ?? null);
  const titulo = s.k === "tarea" || s.k === "mientras" ? s.tarea : f.proyecto.name;
  const donde: string[] = [];
  if (track && tracks.length > 1 && track.name) donde.push(TABLERO.pista(track.name));
  if (s.k === "nada") donde.push(TABLERO.sinTarea);
  else if (hito) donde.push(hito.name); // spec §2.5: name ya empieza por el id
  else if (s.hito) donde.push(s.hito);
  return (
    <div className="ftask" style={{ "--pc": varColor(props.color) }}>
      <Monograma nombre={f.proyecto.name} />
      <p className="tt">{titulo}</p>
      <p className="where">
        <b>{f.proyecto.name}</b>
        {donde.length > 0 ? <span className="sub">{` · ${donde.join(" · ")}`}</span> : null}
      </p>
      {s.k === "mientras" || s.k === "esperando" ? (
        <p className="row">
          {TABLERO.esperando}
          {unirLista(s.esperando)}
        </p>
      ) : null}
      <p className="row">
        {conFecha !== null ? <ChipEstado milestone={conFecha} /> : null}
        <span>{TABLERO.datosDe(f.edad)}</span>
      </p>
    </div>
  );
}

export function ParaHoy(props: { plan: Plan; colores: Record<string, ColorIndice> }) {
  const idTitulo = useId();
  const idResto = useId();
  const { activos, inactivos, sinEnvio } = props.plan;
  const primero = activos[0];
  const resto = activos.slice(1, 4);
  return (
    <section className="wrap" aria-labelledby={idTitulo}>
      <div className="sec-h">
        <h2 id={idTitulo}>{TABLERO.paraHoy}</h2>
      </div>
      {primero === undefined ? (
        <div className="ph-today">
          <p>{inactivos.length > 0 && sinEnvio.length === 0 ? TABLERO.todoEnPausa : TABLERO.esperandoEnvio}</p>
        </div>
      ) : (
        <div className="today-box">
          <NotaPrincipal fila={primero} color={props.colores[primero.proyecto.id] ?? 1} />
          {resto.length > 0 ? (
            <section className="after" aria-labelledby={idResto}>
              <h3 id={idResto}>{TABLERO.siTeQueda}</h3>
              <ol>
                {resto.map((f) => {
                  const s = siguienteDe(f);
                  const espera = (s.k === "mientras" || s.k === "esperando") && s.esperando.length > 0 ? TABLERO.espera(unirLista(s.esperando)) : "";
                  return (
                    <li key={f.proyecto.id}>
                      <b>{f.proyecto.name}</b>
                      {` — ${textoSiguiente(s)}`}
                      <span>{`${capitalizar(motivoTexto(f.motivo, f.proyecto.snapshot.tracks.length > 1))}${espera}.`}</span>
                    </li>
                  );
                })}
              </ol>
            </section>
          ) : null}
        </div>
      )}
    </section>
  );
}
