// Colores de proyecto (W16, ux-tablero.md §12.6): un fieldset por proyecto con 8 radios nativos (nombre del color
// en aria-label y ✓ en el elegido) y «Otra combinación al azar». Se pueden repetir colores.
// Está en ESTILO_PERMITIDO: los únicos style son --pc con varColor() y un ColorIndice de la paleta.
import { useId } from "react";
import type { Proyecto } from "../../api/tipos";
import { PALETA, varColor, type ColorIndice } from "../../logica/colores";
import { CONFIG } from "../../textos";
import { Monograma } from "../comunes/Monograma";

const INDICES: ColorIndice[] = [1, 2, 3, 4, 5, 6, 7, 8];

function FilaColor(props: { proyecto: Proyecto; color: ColorIndice; onElegir: (c: ColorIndice) => void }) {
  const grupo = useId();
  const p = props.proyecto;
  return (
    <fieldset className="colrow" style={{ "--pc": varColor(props.color) }}>
      <legend>
        <Monograma nombre={p.name} />
        <span>{p.name}</span>
      </legend>
      <div className="sws">
        {INDICES.map((i) => (
          <label key={i} style={{ "--pc": varColor(i) }}>
            <input
              type="radio"
              name={grupo}
              value={i}
              aria-label={PALETA[i - 1]}
              checked={props.color === i}
              onChange={() => props.onElegir(i)}
            />
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function ColoresProyecto(props: {
  proyectos: Proyecto[];
  colores: Record<string, ColorIndice>;
  onElegir: (id: string, c: ColorIndice) => void;
  onAzar: () => void;
}) {
  return (
    <fieldset>
      <legend>{CONFIG.colores}</legend>
      <p className="hint">{CONFIG.coloresTexto}</p>
      <div className="colors">
        {props.proyectos.map((p) => (
          <FilaColor key={p.id} proyecto={p} color={props.colores[p.id] ?? 1} onElegir={(c) => props.onElegir(p.id, c)} />
        ))}
      </div>
      <div className="actions">
        <button type="button" className="linkbtn" onClick={props.onAzar}>
          {CONFIG.alAzar}
        </button>
      </div>
    </fieldset>
  );
}
