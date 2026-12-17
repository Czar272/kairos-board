// Figura estática «Cómo se lee un proyecto en la línea de tiempo» (ux-tablero.md §12.6). La usan la configuración
// (E2) y la leyenda del Gantt (E3). Las posiciones están en CSS (.howto .b1 …): ningún style en línea.

export function ComoSeLee(props: { idLeyenda: string }) {
  return (
    <figure className="howto" aria-describedby={props.idLeyenda}>
      <div className="hw" aria-hidden="true">
        <span className="hw-l">
          <b>Tienda</b>
          <br />
          pista Web
        </span>
        <span className="hw-c">
          <span className="hw-s s0">primer push</span>
          <span className="hw-b b1">
            <i className="f100" />
            <span>H0</span>
          </span>
          <span className="hw-f f30">30 nov</span>
          <span className="hw-b b2">
            <i className="f60" />
            <span>H1</span>
          </span>
          <span className="hw-f f82">8 ene</span>
        </span>
      </div>
      <div className="hw" aria-hidden="true">
        <span className="hw-l">pista Pagos</span>
        <span className="hw-c">
          <span className="hw-b b3">
            <i className="f33" />
            <span>H0</span>
          </span>
          <span className="hw-f f62">30 dic</span>
        </span>
      </div>
      <figcaption id={props.idLeyenda}>
        Un proyecto puede tener <b>varias pistas</b>: una por cada <code>ROADMAP.md</code> (por ejemplo, <code>web/</code> y{" "}
        <code>pagos/</code>). Cada pista numera sus hitos desde H0; por eso puede haber <b>dos H0</b>. Un bloque <b>empieza</b> donde
        terminó el hito anterior de su pista (el primero, el día de tu primer push) y <b>termina en su banderín</b>, que es su fecha
        límite. Por eso un H0 puede ser corto y otro largo: depende de su fecha, no de cuánto trabajo tiene. <b>Relleno</b> = lo hecho;{" "}
        <b>rayado</b> = lo que falta. La píldora redonda <b>«siguiente ›»</b> es la próxima tarea, no un hito.
      </figcaption>
    </figure>
  );
}
