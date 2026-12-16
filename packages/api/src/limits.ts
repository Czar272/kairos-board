// Límites y constantes de la API (diseño h1-api.md §6.1).
export const API_PREFIX = "/api";
export const MAX_SNAPSHOT_BYTES = 131_072;
export const MAX_JSON_BODY_BYTES = 4_096;
export const MAX_PROJECTS_PER_USER = 20;
export const PUSH_LIMIT = { max: 30, windowSeconds: 3_600 } as const;
export const SESSION_TTL_SECONDS = 2_592_000;
export const OAUTH_TTL_SECONDS = 600;
export const MAX_SESSIONS_PER_USER = 10;
export const HISTORY_DAYS = 400;
/** Días de margen entre `snapshot.today` y la fecha UTC del servidor para entrar en el historial (h1-revision.md R3). */
export const HISTORY_DAY_MARGIN = 2;
/** Recorte de `<prop>` y `path` en los `details` de error (h1-api-seguridad.md H1-11). */
export const MAX_DETAIL_CHARS = 100;
