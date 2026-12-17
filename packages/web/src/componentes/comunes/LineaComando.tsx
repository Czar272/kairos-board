// Línea de comando con «Copiar» (texto plano; el «$» lo pone el CSS).
import { useEffect, useRef, useState } from "react";
import { COMANDO } from "../../textos";
import { copiarTexto } from "./copiar";

export function LineaComando(props: { comando: string }) {
  const [copiado, setCopiado] = useState(false);
  const temporizador = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (temporizador.current !== null) clearTimeout(temporizador.current);
    },
    [],
  );
  const copiar = async () => {
    const ok = await copiarTexto(props.comando);
    setCopiado(ok);
    if (temporizador.current !== null) clearTimeout(temporizador.current);
    temporizador.current = setTimeout(() => setCopiado(false), 2000);
  };
  return (
    <div className="cmd">
      <code translate="no">{props.comando}</code>
      <button type="button" aria-label={COMANDO.copiarEtiqueta(props.comando)} onClick={() => void copiar()}>
        {copiado ? COMANDO.copiado : COMANDO.copiar}
      </button>
    </div>
  );
}
