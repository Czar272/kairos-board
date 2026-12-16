// Lectura de cuerpos con tope de bytes y UTF-8 estricto (diseño h1-api.md §4.5 pasos 7–8).

export async function readLimitedText(
  req: Request,
  maxBytes: number,
): Promise<{ ok: true; text: string } | { ok: false; reason: "too_large" | "invalid_encoding" }> {
  const partes: Uint8Array[] = [];
  let total = 0;
  if (req.body) {
    const lector = req.body.getReader();
    for (;;) {
      const { done, value } = await lector.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await lector.cancel().catch(() => {});
        return { ok: false, reason: "too_large" };
      }
      partes.push(value);
    }
  }
  const bytes = new Uint8Array(total);
  let pos = 0;
  for (const p of partes) {
    bytes.set(p, pos);
    pos += p.byteLength;
  }
  try {
    // ignoreBOM: el BOM queda en el texto y hace fallar JSON.parse (S14).
    return { ok: true, text: new TextDecoder("utf-8", { fatal: true, ignoreBOM: true }).decode(bytes) };
  } catch {
    return { ok: false, reason: "invalid_encoding" };
  }
}

/** `application/json`, con parámetros y sin distinguir mayúsculas. */
export function isJsonContentType(header: string | null): boolean {
  if (header === null) return false;
  const tipo = header.split(";", 1)[0]!.trim().toLowerCase();
  return tipo === "application/json";
}
