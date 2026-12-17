// <dialog> nativo con showModal(): foco atrapado, Esc y fondo inerte. Al cerrarse devuelve el foco a quien lo abrió.
// Los eventos «cancel» y «close» no salen de este diálogo: en React se propagan por el árbol de componentes, y un
// Esc en un diálogo anidado (token, confirmaciones) no debe cerrar el cajón que lo contiene.
import { useLayoutEffect, useRef, type ReactNode, type SyntheticEvent } from "react";

export function Dialogo(props: {
  className: string;
  tituloId: string;
  descripcionId?: string;
  /** Esc (evento «cancel»). */
  onCancelar: () => void;
  /**
   * El navegador lo cerró sin «cancel» que se pueda impedir (segundo Esc, CloseWatcher, dialog.close()).
   * Por defecto, onCancelar. Si después el padre todavía lo tiene montado, se vuelve a abrir para que nada
   * quede oculto en el DOM.
   */
  onCerrado?: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const montado = useRef(false);
  const cancelar = useRef(props.onCancelar);
  cancelar.current = props.onCancelar;
  const cerrado = useRef(props.onCerrado);
  cerrado.current = props.onCerrado;

  useLayoutEffect(() => {
    const d = ref.current;
    if (d === null) return;
    montado.current = true;
    const previo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    abrir(d);
    return () => {
      // Antes de close(): el «close» que provoca el propio desmontaje no es un cierre del navegador.
      montado.current = false;
      try {
        if (d.open && typeof d.close === "function") d.close();
      } catch {
        // ya estaba cerrado
      }
      if (previo !== null && previo.isConnected) previo.focus();
    };
  }, []);

  const alCancelar = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.target !== e.currentTarget) return;
    cancelar.current();
  };

  const alCerrar = (e: SyntheticEvent<HTMLDialogElement>) => {
    e.stopPropagation();
    if (e.target !== e.currentTarget || !montado.current) return;
    (cerrado.current ?? cancelar.current)();
    // Si el padre no lo desmontó (p. ej. una confirmación en curso), se vuelve a mostrar.
    setTimeout(() => {
      const d = ref.current;
      if (montado.current && d !== null && !d.open) abrir(d);
    }, 0);
  };

  return (
    <dialog
      ref={ref}
      className={props.className}
      aria-labelledby={props.tituloId}
      aria-describedby={props.descripcionId}
      onCancel={alCancelar}
      onClose={alCerrar}
    >
      {props.children}
    </dialog>
  );
}

function abrir(d: HTMLDialogElement) {
  if (d.open) return;
  try {
    if (typeof d.showModal === "function") d.showModal();
    else d.setAttribute("open", "");
  } catch {
    d.setAttribute("open", "");
  }
}
