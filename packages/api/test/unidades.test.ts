// Funciones puras de la API (diseño h1-api.md §3.2, §3.5, §4.6 y §6.1; H1-7 de h1-api-seguridad.md).
import { describe, expect, it } from "vitest";
import { entorno, sha256Hex, snapshotS } from "./ayuda.js";

const deps = (bytes = (n: number) => crypto.getRandomValues(new Uint8Array(n))) => ({
  now: () => new Date("2026-12-16T18:00:00.000Z"),
  randomBytes: bytes,
  fetch: (() => Promise.reject(new Error("sin red en pruebas"))) as unknown as typeof fetch,
});

describe("safeNext (§3.5)", () => {
  it.each([
    [null, "/"],
    ["/proyecto/p_abcdefghijklmnop", "/proyecto/p_abcdefghijklmnop"],
    ["//evil.example", "/"],
    ["/\\evil.example", "/"],
    ["https://evil.example", "/"],
    ["/api/v1/board", "/"],
    ["/a b", "/"],
    ["", "/"],
    ["/a\tb", "/"],
    ["/a\u0000b", "/"],
    ["proyecto", "/"],
    ["/" + "a".repeat(199), "/" + "a".repeat(199)],
    ["/" + "a".repeat(200), "/"],
  ])("safeNext(%j) → %j", async (entrada, salida) => {
    const { safeNext } = await import("../src/oauth.js");
    expect(safeNext(entrada)).toBe(salida);
  });
});

describe("isAllowed (§1.3, D10, H1-7)", () => {
  it.each([
    ["", 1, false],
    ["*", 123456, true],
    ["123,456", 456, true],
    ["123,456", 789, false],
    ["12", 1, false],
    ["1", 12, false],
    ["1, 2", 2, true],
    ["1, 2", 1, true],
    ["1,2", 3, false],
  ])("ALLOWED_GITHUB_IDS=%j, id %i → %s", async (lista, id, esperado) => {
    const { isAllowed } = await import("../src/oauth.js");
    expect(isAllowed(entorno({ ALLOWED_GITHUB_IDS: lista }), id)).toBe(esperado);
  });
});

describe("tokens e ids (§3.2, §2.1)", () => {
  it("PROJECT_ID_RE y PROJECT_TOKEN_RE son los del diseño", async () => {
    const { PROJECT_ID_RE, PROJECT_TOKEN_RE } = await import("../src/ids.js");
    expect(PROJECT_ID_RE.test("p_abcdefghijklmnop")).toBe(true);
    expect(PROJECT_ID_RE.test("p_abcdefghijklmno1")).toBe(false);
    expect(PROJECT_ID_RE.test("p_ABCDEFGHIJKLMNOP")).toBe(false);
    expect(PROJECT_ID_RE.test("p_abcdefghijklmnopq")).toBe(false);
    expect(PROJECT_TOKEN_RE.test("kbt_" + "A".repeat(43))).toBe(true);
    expect(PROJECT_TOKEN_RE.test("kbt_" + "A".repeat(42))).toBe(false);
    expect(PROJECT_TOKEN_RE.test("kbt_" + "-_".repeat(21) + "x")).toBe(true);
    expect(PROJECT_TOKEN_RE.test("kbt_" + "A".repeat(42) + "+")).toBe(false);
  });

  it("newProjectToken: kbt_ + base64url de 32 bytes (47 caracteres)", async () => {
    const { newProjectToken, PROJECT_TOKEN_RE } = await import("../src/ids.js");
    // 32 bytes 0xFF: 30 bytes → 40 «_»; los 2 últimos (16 bits) → «__8». Total 43 caracteres.
    const t = newProjectToken(deps((n) => new Uint8Array(n).fill(0xff)));
    expect(t).toBe("kbt_" + "_".repeat(42) + "8");
    expect(PROJECT_TOKEN_RE.test(newProjectToken(deps()))).toBe(true);
  });

  it("newProjectId cumple ^p_[a-z2-7]{16}$", async () => {
    const { newProjectId, PROJECT_ID_RE } = await import("../src/ids.js");
    for (let i = 0; i < 20; i++) expect(newProjectId(deps())).toMatch(PROJECT_ID_RE);
  });

  it("tokenHint = kbt_ + 4 caracteres + …", async () => {
    const { tokenHint } = await import("../src/ids.js");
    expect(tokenHint("kbt_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_abcde")).toBe("kbt_AbCd…");
  });

  it("newSecret: base64url de 32 bytes (43 caracteres)", async () => {
    const { newSecret } = await import("../src/ids.js");
    expect(newSecret(deps())).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });
});

describe("crypto (§3.2, §4.6)", () => {
  it("sha256Hex de «abc» es el vector conocido", async () => {
    const { sha256Hex: f } = await import("../src/crypto.js");
    expect(await f("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("base64url sin relleno", async () => {
    const { base64url } = await import("../src/crypto.js");
    expect(base64url(new Uint8Array([0xfb, 0xff]))).toBe("-_8");
  });

  it("timingSafeEqual compara igual y distinto (también con largos distintos)", async () => {
    const { timingSafeEqual } = await import("../src/crypto.js");
    expect(timingSafeEqual("abc", "abc")).toBe(true);
    expect(timingSafeEqual("abc", "abd")).toBe(false);
    expect(timingSafeEqual("abc", "abcd")).toBe(false);
  });

  it("contentHash ignora generated_at, today y commit y conserva el orden de claves", async () => {
    const { contentHash } = await import("../src/crypto.js");
    const s = snapshotS();
    const { generated_at: _g, today: _t, commit: _c, ...resto } = s;
    expect(await contentHash(s)).toBe(await sha256Hex(JSON.stringify(resto)));
    const otro = { ...s, generated_at: "2027-01-01T00:00:00Z", today: "2027-01-01", commit: "fffffff" };
    expect(await contentHash(otro)).toBe(await contentHash(s));
    const cambiado = snapshotS();
    cambiado.project.percent = 18;
    expect(await contentHash(cambiado)).not.toBe(await contentHash(s));
  });
});

describe("normalizeProjectName (§4.3)", () => {
  it("clave en minúsculas y nombres inválidos", async () => {
    const { normalizeProjectName } = await import("../src/names.js");
    expect(normalizeProjectName("Ñandú")).toEqual({ ok: true, name: "Ñandú", key: "ñandú" });
    expect(normalizeProjectName(5)).toEqual({ ok: false });
    expect(normalizeProjectName("")).toEqual({ ok: false });
    expect(normalizeProjectName("a".repeat(101))).toEqual({ ok: false });
    expect(normalizeProjectName("x‮y")).toEqual({ ok: false });
  });
});
