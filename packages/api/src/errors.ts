// Respuestas JSON y formato de error (diseño h1-api.md §4.1).
import type { ErrorCode, ErrorDetail } from "./contract.js";

// Los tipos viven en contract.ts (sin imports de Workers) para que la web los comparta.
export type { ErrorCode, ErrorDetail } from "./contract.js";

export const JSON_CONTENT_TYPE = "application/json; charset=utf-8";

/** Respuesta con un texto JSON ya armado (el board concatena sin volver a serializar). */
export function jsonText(status: number, text: string, headers?: HeadersInit): Response {
  const h = new Headers(headers);
  h.set("Content-Type", JSON_CONTENT_TYPE);
  return new Response(text, { status, headers: h });
}

export function json(status: number, body: unknown, headers?: HeadersInit): Response {
  return jsonText(status, JSON.stringify(body), headers);
}

export function errorResponse(
  status: number,
  code: ErrorCode,
  message: string,
  opts: { details?: ErrorDetail[]; headers?: HeadersInit } = {},
): Response {
  const error: { code: ErrorCode; message: string; details?: ErrorDetail[] } = { code, message };
  if (opts.details) error.details = opts.details.slice(0, 10);
  return json(status, { error }, opts.headers);
}

export const INTERNAL_MESSAGE = "Error interno. Vuelve a intentarlo.";

export function internalError(): Response {
  return errorResponse(500, "internal", INTERNAL_MESSAGE);
}

export function notFound(): Response {
  return errorResponse(404, "not_found", "No existe ese recurso.");
}

export function methodNotAllowed(allow: string | null): Response {
  return errorResponse(405, "method_not_allowed", "Método no permitido en esta ruta.", allow ? { headers: { Allow: allow } } : {});
}
