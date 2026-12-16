// Ids de proyecto, tokens y secretos (diseño h1-api.md §2.1 y §3.2).
import { base64url } from "./crypto.js";
import type { Deps } from "./deps.js";

export const PROJECT_ID_RE = /^p_[a-z2-7]{16}$/;
export const PROJECT_TOKEN_RE = /^kbt_[A-Za-z0-9_-]{43}$/;
export const SECRET_RE = /^[A-Za-z0-9_-]{43}$/;

const B32 = "abcdefghijklmnopqrstuvwxyz234567";

export function newProjectId(deps: Pick<Deps, "randomBytes">): string {
  // 256 es múltiplo de 32: «& 31» no introduce sesgo.
  let s = "p_";
  for (const b of deps.randomBytes(16)) s += B32[b & 31];
  return s;
}

export function newProjectToken(deps: Pick<Deps, "randomBytes">): string {
  return "kbt_" + base64url(deps.randomBytes(32));
}

export function tokenHint(token: string): string {
  return "kbt_" + token.slice(4, 8) + "…";
}

/** 32 bytes en base64url (sesión, state y verifier). */
export function newSecret(deps: Pick<Deps, "randomBytes">): string {
  return base64url(deps.randomBytes(32));
}
