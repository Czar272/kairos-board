// Copiar al portapapeles con una espera máxima de 1,5 s (UX §12.9, useCopy). Solo se llama desde un clic (B7).
export async function copiarTexto(texto: string, esperaMs = 1500): Promise<boolean> {
  let temporizador: ReturnType<typeof setTimeout> | undefined;
  try {
    const portapapeles = navigator.clipboard;
    if (portapapeles === undefined || typeof portapapeles.writeText !== "function") return false;
    return await Promise.race([
      portapapeles.writeText(texto).then(() => true),
      new Promise<boolean>((resolver) => {
        temporizador = setTimeout(() => resolver(false), esperaMs);
      }),
    ]);
  } catch {
    return false;
  } finally {
    if (temporizador !== undefined) clearTimeout(temporizador);
  }
}

/** Plan B: deja seleccionado el contenido del elemento para copiarlo a mano. */
export function seleccionar(el: Element | null): void {
  if (el === null) return;
  try {
    const sel = window.getSelection();
    const rango = document.createRange();
    rango.selectNodeContents(el);
    sel?.removeAllRanges();
    sel?.addRange(rango);
  } catch {
    // sin selección disponible
  }
}
