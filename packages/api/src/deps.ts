// Todo lo no determinista, inyectable en pruebas (diseño h1-api.md §6.1).
export interface Deps {
  now(): Date;
  randomBytes(n: number): Uint8Array;
  /** Solo para GitHub. */
  fetch: typeof fetch;
}

export const defaultDeps: Deps = {
  now: () => new Date(),
  randomBytes: (n) => crypto.getRandomValues(new Uint8Array(n)),
  fetch: (input, init) => fetch(input, init),
};
