// Íconos en SVG con JSX (sin style en línea: los colores salen de las clases en CSS). Siempre decorativos:
// el estado se dice con palabra al lado (W21).
import type { JSX } from "react";

export type NombreIcono = "late" | "risk" | "ok" | "met" | "none" | "paused" | "soon" | "info" | "lock" | "check";

const FORMAS: Record<NombreIcono, JSX.Element> = {
  late: (
    <>
      <rect className="ic-f" x="1.5" y="1.5" width="13" height="13" rx="2" />
      <path className="ic-g" d="M5.2 5.2l5.6 5.6M10.8 5.2l-5.6 5.6" />
    </>
  ),
  risk: (
    <>
      <path className="ic-f" d="M8 1.6l6.7 12.2H1.3z" />
      <path className="ic-g" d="M8 6v3.6" />
      <circle className="ic-gf" cx="8" cy="11.7" r="1" />
    </>
  ),
  ok: <circle className="ic-anillo" cx="8" cy="8" r="6.2" />,
  met: (
    <>
      <circle className="ic-f" cx="8" cy="8" r="6.6" />
      <path className="ic-g ic-sin" d="M5 8.3l2 2 4-4.3" />
    </>
  ),
  none: <circle className="ic-lleno" cx="8" cy="8" r="2.6" />,
  paused: (
    <>
      <rect className="ic-l ic-punteado" x="1.5" y="1.5" width="13" height="13" rx="6.5" />
      <path className="ic-l" d="M6.3 5.3v5.4M9.7 5.3v5.4" />
    </>
  ),
  soon: (
    <>
      <circle className="ic-l" cx="8" cy="8" r="6.2" />
      <path className="ic-l" d="M8 4.6V8l2.4 1.6" />
    </>
  ),
  info: (
    <>
      <circle className="ic-l" cx="8" cy="8" r="6.4" />
      <path className="ic-l" d="M8 7.2v4" />
      <circle className="ic-lleno" cx="8" cy="4.9" r="1" />
    </>
  ),
  lock: (
    <>
      <rect className="ic-l" x="3" y="7" width="10" height="7.5" rx="1.5" />
      <path className="ic-l" d="M5.5 7V5a2.5 2.5 0 0 1 5 0v2" />
    </>
  ),
  check: <path className="ic-l" d="M3.5 8.5l3 3 6-7" />,
};

export function Icono(props: { nombre: NombreIcono; className?: string }) {
  return (
    <svg className={props.className ?? "ic"} viewBox="0 0 16 16" aria-hidden="true" focusable="false">
      {FORMAS[props.nombre]}
    </svg>
  );
}
