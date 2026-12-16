// Enrutador propio, sin dependencias (diseño h1-api.md §4.1, §4.2 y D17).
import { isJsonContentType, readLimitedText } from "./body.js";
import type { Deps } from "./deps.js";
import type { Env } from "./env.js";
import { errorResponse, methodNotAllowed, notFound } from "./errors.js";
import { MAX_JSON_BODY_BYTES } from "./limits.js";

export interface Ctx {
  req: Request;
  env: Env;
  deps: Deps;
  url: URL;
}

export type Handler = (ctx: Ctx, params: string[]) => Promise<Response>;

export interface Route {
  pattern: RegExp;
  methods: Partial<Record<string, Handler>>;
  /** Si devuelve false, la ruta no existe para esta petición (404 con cualquier método). */
  visible?: (ctx: Ctx) => boolean;
}

export async function dispatch(routes: Route[], ctx: Ctx): Promise<Response> {
  for (const route of routes) {
    const m = route.pattern.exec(ctx.url.pathname);
    if (!m) continue;
    if (route.visible && !route.visible(ctx)) return notFound();
    const allow = Object.keys(route.methods).join(", ");
    // Sin CORS: OPTIONS nunca responde con Access-Control-* (§4.1).
    const handler = ctx.req.method === "OPTIONS" ? undefined : route.methods[ctx.req.method];
    if (!handler) return methodNotAllowed(allow);
    return handler(ctx, m.slice(1));
  }
  return ctx.req.method === "OPTIONS" ? methodNotAllowed(null) : notFound();
}

/** Cuerpo de gestión: Content-Type JSON, 4 KiB como máximo y JSON válido (§4.1, h1-decisiones.md #9). */
export async function readJsonBody(ctx: Ctx): Promise<{ ok: true; value: unknown } | { ok: false; res: Response }> {
  if (!isJsonContentType(ctx.req.headers.get("Content-Type"))) {
    return { ok: false, res: errorResponse(415, "unsupported_media_type", "Envía el cuerpo con Content-Type: application/json.") };
  }
  const leido = await readLimitedText(ctx.req, MAX_JSON_BODY_BYTES);
  if (!leido.ok) {
    return leido.reason === "too_large"
      ? { ok: false, res: errorResponse(413, "payload_too_large", "El cuerpo supera 4 KiB.") }
      : { ok: false, res: errorResponse(400, "invalid_encoding", "El cuerpo no es UTF-8 válido.") };
  }
  try {
    return { ok: true, value: JSON.parse(leido.text) as unknown };
  } catch {
    return { ok: false, res: errorResponse(400, "invalid_json", "El cuerpo no es JSON válido.") };
  }
}

/** Objeto JSON plano con exactamente estas claves. */
export function hasExactKeys(value: unknown, keys: string[]): value is Record<string, unknown> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const propias = Object.keys(value);
  return propias.length === keys.length && keys.every((k) => propias.includes(k));
}
