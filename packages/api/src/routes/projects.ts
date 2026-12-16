// Board, proyectos e historial (diseño h1-api.md §4.3 y §4.4; H1-2 y H1-4).
import { checkOrigin, requireSession, type SessionUser } from "../auth.js";
import { renderBoard, renderProject } from "../board.js";
import { sha256Hex } from "../crypto.js";
import { deleteProject, insertProject, listDays, listProjects, renameProject, rotateToken } from "../db.js";
import { errorResponse, json, jsonText, notFound } from "../errors.js";
import { PROJECT_ID_RE, newProjectId, newProjectToken, tokenHint } from "../ids.js";
import { normalizeProjectName } from "../names.js";
import { hasExactKeys, readJsonBody, type Ctx } from "../router.js";

const INVALID_NAME = "El nombre debe tener de 1 a 100 caracteres, sin caracteres de control.";
const INVALID_BODY = "El cuerpo solo admite «name» (texto).";

/** Mutación con sesión: Origin primero (CSRF), luego la sesión. */
async function mutationUser(ctx: Ctx): Promise<{ ok: true; user: SessionUser } | { ok: false; res: Response }> {
  const origen = checkOrigin(ctx.req, ctx.env);
  if (origen) return { ok: false, res: origen };
  return requireSession(ctx.req, ctx.env, ctx.deps);
}

/** Lee `{"name": "…"}` y lo normaliza. */
async function readName(ctx: Ctx): Promise<{ ok: true; name: string; key: string } | { ok: false; res: Response }> {
  const cuerpo = await readJsonBody(ctx);
  if (!cuerpo.ok) return cuerpo;
  const v = cuerpo.value;
  if (!hasExactKeys(v, ["name"]) || typeof v["name"] !== "string") {
    return { ok: false, res: errorResponse(422, "invalid_body", INVALID_BODY) };
  }
  const n = normalizeProjectName(v["name"]);
  if (!n.ok) return { ok: false, res: errorResponse(422, "invalid_name", INVALID_NAME) };
  return n;
}

const duplicado = (name: string) => errorResponse(409, "duplicate_name", `Ya tienes un proyecto llamado «${name}».`);

export async function board(ctx: Ctx): Promise<Response> {
  const s = await requireSession(ctx.req, ctx.env, ctx.deps);
  if (!s.ok) return s.res;
  const proyectos = await listProjects(ctx.env.DB, s.user.id);
  return jsonText(200, renderBoard(s.user, proyectos, ctx.deps.now().toISOString()));
}

export async function createProject(ctx: Ctx): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  const n = await readName(ctx);
  if (!n.ok) return n.res;
  const { env, deps } = ctx;
  const token = newProjectToken(deps);
  const r = await insertProject(env.DB, {
    id: newProjectId(deps),
    userId: s.user.id,
    name: n.name,
    key: n.key,
    tokenHash: await sha256Hex(token),
    hint: tokenHint(token),
    now: deps.now().toISOString(),
  });
  if (r === "duplicate_name") return duplicado(n.name);
  if (r === "project_limit") return errorResponse(409, "project_limit", "Llegaste al máximo de 20 proyectos.");
  // El token se muestra solo aquí; nunca se registra.
  const setup = JSON.stringify({ server: `${env.APP_ORIGIN}/api`, project_id: r.id });
  return jsonText(201, `{"project":${renderProject(r)},"token":${JSON.stringify(token)},"setup":${setup}}`);
}

export async function patchProject(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  const n = await readName(ctx);
  if (!n.ok) return n.res;
  const r = await renameProject(ctx.env.DB, s.user.id, id, n.name, n.key, ctx.deps.now().toISOString());
  if (r === "not_found") return notFound();
  if (r === "duplicate_name") return duplicado(n.name);
  return jsonText(200, `{"project":${renderProject(r)}}`);
}

export async function removeProject(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  if (!(await deleteProject(ctx.env.DB, s.user.id, id))) return notFound();
  return new Response(null, { status: 204 });
}

export async function rotateProjectToken(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await mutationUser(ctx);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  const token = newProjectToken(ctx.deps);
  const hint = tokenHint(token);
  const ahora = ctx.deps.now().toISOString();
  if (!(await rotateToken(ctx.env.DB, s.user.id, id, await sha256Hex(token), hint, ahora))) return notFound();
  return json(200, { token, token_hint: hint, token_created_at: ahora });
}

export async function projectHistory(ctx: Ctx, [id]: string[]): Promise<Response> {
  const s = await requireSession(ctx.req, ctx.env, ctx.deps);
  if (!s.ok) return s.res;
  if (!id || !PROJECT_ID_RE.test(id)) return notFound();
  const dias = await listDays(ctx.env.DB, s.user.id, id);
  if (!dias) return notFound();
  return json(200, {
    project_id: id,
    days: dias.map((d) => ({ day: d.day, percent: d.percent, weight_done: d.weight_done, weight_total: d.weight_total })),
  });
}
