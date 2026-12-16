// Variables y bindings de la API (diseño h1-api.md §1.3).
export interface Env {
  DB: D1Database;
  APP_ORIGIN: string;
  ENVIRONMENT: "production" | "preview" | "dev";
  GITHUB_CLIENT_ID: string;
  GITHUB_CLIENT_SECRET: string;
  ALLOWED_GITHUB_IDS: string;
}

const ENTORNOS: readonly string[] = ["production", "preview", "dev"];

/** H1-4: ENVIRONMENT falla cerrado; un valor fuera de la lista es un error de configuración. */
export function isKnownEnvironment(value: unknown): value is Env["ENVIRONMENT"] {
  return typeof value === "string" && ENTORNOS.includes(value);
}
