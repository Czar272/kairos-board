// Nota de quietud (W15, ux-tablero.md §11.5): una sola, junto al título, sin rojo, sin banner y sin «!».
// Está en ESTILO_PERMITIDO: el único style es --pc con varColor().
import { varColor, type ColorIndice } from "../../logica/colores";
import { contextoNota, type CandidatoQuietud } from "../../logica/quietud";
import { QUIETUD } from "../../textos";
import { Monograma } from "../comunes/Monograma";

export function NotaQuietud(props: { candidato: CandidatoQuietud; color: ColorIndice; onEntendido: () => void }) {
  const f = props.candidato.fila;
  const contexto = contextoNota(f);
  return (
    <aside className="qnote" aria-label={QUIETUD.etiqueta} style={{ "--pc": varColor(props.color) }}>
      <p className="eyebrow">
        <Monograma nombre={f.proyecto.name} />
        {QUIETUD.ceja}
      </p>
      <p className="main">{QUIETUD.texto(f.proyecto.name, props.candidato.dias)}</p>
      {contexto !== null ? <p className="sub">{contexto}</p> : null}
      <button type="button" className="linkbtn" onClick={props.onEntendido}>
        {QUIETUD.entendido}
      </button>
    </aside>
  );
}
