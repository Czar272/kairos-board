// Limpieza del dispositivo al salir o tras un 401, y aviso a las demás pestañas (h1-web.md §4.4, W3, B2).
import { CLAVE_COPIA } from "../prefs/prefs";

export const CANAL = "kairos";

/**
 * Borra la copia sin red, sessionStorage y todas las cachés. Conserva las preferencias y el tema.
 * Lo síncrono va primero: los datos del tablero no esperan a que respondan las cachés.
 */
export async function limpiarDispositivo(deps: { caches?: CacheStorage; storage: Storage; session: Storage }): Promise<void> {
  try {
    deps.storage.removeItem(CLAVE_COPIA);
  } catch {
    // almacenamiento bloqueado
  }
  try {
    deps.session.clear();
  } catch {
    // almacenamiento bloqueado
  }
  if (deps.caches !== undefined) {
    try {
      for (const k of await deps.caches.keys()) await deps.caches.delete(k);
    } catch {
      // contexto sin caché disponible
    }
  }
}

export function avisarSalida(c?: BroadcastChannel): void {
  try {
    c?.postMessage({ t: "salio" });
  } catch {
    // canal cerrado
  }
}

export function esMensajeSalida(data: unknown): boolean {
  return typeof data === "object" && data !== null && !Array.isArray(data) && (data as { t?: unknown }).t === "salio";
}
