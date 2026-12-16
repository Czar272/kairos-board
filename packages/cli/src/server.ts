// Servidor, ids y tokens, puro (diseño h1-api.md §3.2, §5.2 y §6.2; cli-h0-seguridad.md §2).

export const DEFAULT_SERVER = "https://kairos-board.pages.dev/api";
/** Tope del cuerpo que acepta `POST /v1/snapshots` (D3). */
export const MAX_SNAPSHOT_BYTES = 131_072;
export const PROJECT_ID_RE = /^p_[a-z2-7]{16}$/;
export const PROJECT_TOKEN_RE = /^kbt_[A-Za-z0-9_-]{43}$/;

/** Hosts con los que se permite `http:` (solo para pruebas locales). */
const LOCALES = new Set(["localhost", "127.0.0.1", "[::1]"]);
const RAROS = /[\s\\\u0000-\u001F\u007F-\u009F]/u;
/** Puertos que bloquea el estándar fetch («bad ports»): fetch los rechazaría, así que `server` no los acepta. */
const PUERTOS_BLOQUEADOS = new Set([
  0, 1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104, 109, 110,
  111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515, 526, 530, 531, 532,
  540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049, 3659, 4045, 4190, 5060, 5061,
  6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

/**
 * Valida un `server` (§5.2): URL absoluta `https:`, o `http:` solo con localhost, 127.0.0.1 o [::1]; sin usuario,
 * contraseña, query ni fragmento. Devuelve la URL sin `/` final y su origin. Se rechaza también lo que `URL`
 * corregiría en silencio (espacios, `\`, caracteres de control), para que el destino sea siempre el que se ve.
 */
export function parseServer(raw: string): { ok: true; url: string; origin: string } | { ok: false } {
  if (typeof raw !== "string" || raw === "" || RAROS.test(raw)) return { ok: false };
  if (raw.includes("?") || raw.includes("#")) return { ok: false };
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return { ok: false };
  }
  const esquema = /^(https?):\/\//i.exec(raw);
  if (esquema === null) return { ok: false };
  const autoridad = raw.slice(esquema[0].length).split("/")[0] ?? "";
  if (autoridad.includes("@") || u.username !== "" || u.password !== "") return { ok: false };
  if (u.search !== "" || u.hash !== "") return { ok: false };
  if (u.protocol === "http:") {
    if (!LOCALES.has(u.hostname)) return { ok: false };
  } else if (u.protocol !== "https:") {
    return { ok: false };
  }
  if (u.port !== "" && PUERTOS_BLOQUEADOS.has(Number(u.port))) return { ok: false };
  const url = (u.origin + u.pathname).replace(/\/+$/, "");
  return { ok: true, url, origin: u.origin };
}

/** Origin de un server ya validado. */
export function serverOrigin(server: string): string {
  return new URL(server).origin;
}
