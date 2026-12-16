// Criptografía con APIs web (diseño h1-api.md §3.2 y §4.6).

const encoder = new TextEncoder();

export async function sha256Bytes(text: string): Promise<Uint8Array> {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
}

export async function sha256Hex(text: string): Promise<string> {
  let s = "";
  for (const b of await sha256Bytes(text)) s += b.toString(16).padStart(2, "0");
  return s;
}

export function base64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Decodifica base64url sin relleno; null si no es válido. */
export function base64urlDecode(text: string): Uint8Array | null {
  if (!/^[A-Za-z0-9_-]*$/.test(text) || text.length % 4 === 1) return null;
  try {
    const bin = atob(text.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (text.length % 4)) % 4));
    return Uint8Array.from(bin, (c) => c.charCodeAt(0));
  } catch {
    return null;
  }
}

/** Comparación en tiempo constante respecto del contenido (recorre siempre el largo mayor). */
export function timingSafeEqual(a: string, b: string): boolean {
  const x = encoder.encode(a);
  const y = encoder.encode(b);
  const n = Math.max(x.length, y.length);
  let diff = x.length ^ y.length;
  for (let i = 0; i < n; i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** sha256 hex de JSON.stringify(snapshot sin generated_at, today ni commit), con el orden de claves recibido. */
export async function contentHash(snapshot: Record<string, unknown>): Promise<string> {
  const copia: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(snapshot)) {
    if (k !== "generated_at" && k !== "today" && k !== "commit") copia[k] = v;
  }
  return sha256Hex(JSON.stringify(copia));
}
