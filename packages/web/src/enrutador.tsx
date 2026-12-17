// Enrutador propio de 2 rutas (h1-web.md §4.7, DW1): History API, foco al volver y solo rutas internas.
import { useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { safeHref } from "./logica/seguridad";

export type Ruta = { nombre: "tablero" } | { nombre: "proyecto"; id: string } | { nombre: "no_encontrada" };

const RUTA_PROYECTO = /^\/proyecto\/(p_[a-z2-7]{16})\/?$/;
const EVENTO = "kairos:ruta";

export function resolverRuta(pathname: string): Ruta {
  if (pathname === "/") return { nombre: "tablero" };
  const m = RUTA_PROYECTO.exec(pathname);
  return m ? { nombre: "proyecto", id: m[1]! } : { nombre: "no_encontrada" };
}

function suscribir(avisar: () => void): () => void {
  window.addEventListener("popstate", avisar);
  window.addEventListener(EVENTO, avisar);
  return () => {
    window.removeEventListener("popstate", avisar);
    window.removeEventListener(EVENTO, avisar);
  };
}

const rutaActual = () => window.location.pathname;

export function useRuta(): Ruta {
  return resolverRuta(useSyncExternalStore(suscribir, rutaActual, () => "/"));
}

/** Id de DOM que hay que enfocar al volver a esta entrada del historial (W13). */
export function focoAlVolver(): string | null {
  const s: unknown = window.history.state;
  return typeof s === "object" && s !== null && typeof (s as { volverFoco?: unknown }).volverFoco === "string"
    ? (s as { volverFoco: string }).volverFoco
    : null;
}

/**
 * - `volverFoco`: la entrada actual recuerda qué enfocar cuando se vuelva a ella («atrás»).
 * - `enfocar`: la entrada nueva lleva qué enfocar al llegar (Esc o «← Tablero» desde el detalle, W13).
 */
export function navegar(path: string, opts: { replace?: boolean; volverFoco?: string; enfocar?: string } = {}): void {
  const destino = safeHref(path) ?? "/";
  const estado = opts.enfocar !== undefined ? { volverFoco: opts.enfocar } : null;
  if (opts.replace) {
    window.history.replaceState(estado, "", destino);
  } else {
    if (opts.volverFoco !== undefined) window.history.replaceState({ volverFoco: opts.volverFoco }, "");
    window.history.pushState(estado, "", destino);
  }
  window.dispatchEvent(new Event(EVENTO));
}

export function Enlace(props: { to: string; children: ReactNode; className?: string; volverFoco?: string; enfocar?: string }) {
  const seguro = safeHref(props.to);
  if (seguro === null && import.meta.env.DEV) throw new Error("Enlace solo admite rutas internas");
  const alPulsar = (e: MouseEvent<HTMLAnchorElement>) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navegar(seguro ?? "/", {
      ...(props.volverFoco !== undefined ? { volverFoco: props.volverFoco } : {}),
      ...(props.enfocar !== undefined ? { enfocar: props.enfocar } : {}),
    });
  };
  return (
    <a href={safeHref(props.to) ?? "/"} className={props.className} onClick={alPulsar}>
      {props.children}
    </a>
  );
}
