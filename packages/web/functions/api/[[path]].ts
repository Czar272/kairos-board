// Puente de Pages Functions: todo /api/* lo atiende el manejador portable de packages/api (diseño h1-api.md §1.1).
// Pages genera un _routes.json que solo invoca Functions en /api/*; los estáticos siguen fuera de la cuota.
import { handler, type Env } from "@kairos-board/api";

export const onRequest: PagesFunction<Env> = (ctx) => handler(ctx.request, ctx.env);
