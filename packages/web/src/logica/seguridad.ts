// Rutas y URLs seguras (h1-web.md §5.12, B8; mismas reglas que safeNext de la API, h1-api.md §3.5).

/** Ruta interna segura para volver tras el login; si no lo es, «/». */
export function safeNextCliente(path: string | null): string {
  if (typeof path !== "string") return "/";
  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\") || path.startsWith("/api/")) return "/";
  if (/[\s\p{Cc}]/u.test(path) || path.length > 200) return "/";
  return path;
}

export function urlEntrar(pathname: string): string {
  return "/api/v1/auth/github/login?next=" + encodeURIComponent(safeNextCliente(pathname));
}

const BASE = "https://x.invalid";

/** Solo rutas internas; cualquier otra cosa (incluido https:) → null. */
export function safeHref(href: string): string | null {
  if (typeof href !== "string" || !href.startsWith("/") || href.startsWith("//")) return null;
  if (/[\s\\\p{Cc}]/u.test(href)) return null;
  try {
    return new URL(href, BASE).origin === BASE ? href : null;
  } catch {
    return null;
  }
}

const AVATARES = "https://avatars.githubusercontent.com/";

export function avatarSeguro(url: string | null): string | null {
  return typeof url === "string" && url.startsWith(AVATARES) ? url : null;
}

/** Máximo de puntos de código del nombre de un proyecto (decisión del orquestador, h1-web-e1-correcciones.md). */
export const MAX_NOMBRE_PROYECTO = 100;

/**
 * Valida el nombre (ya recortado) de un proyecto: de 1 a 100 puntos de código, sin caracteres de control (Cc).
 * Se cuenta por puntos de código, no por unidades UTF-16: «𝒜» vale 1.
 */
export function errorNombreProyecto(limpio: string): "vacio" | "invalido" | null {
  if (limpio === "") return "vacio";
  if (/\p{Cc}/u.test(limpio) || [...limpio].length > MAX_NOMBRE_PROYECTO) return "invalido";
  return null;
}
