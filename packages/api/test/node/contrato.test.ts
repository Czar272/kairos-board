// h1-web.md §2.1: `@kairos-board/api/contract` son solo tipos, sin imports, para que la web lo compile
// con la librería DOM. Esta prueba corre en Node y se compila con tsconfig.node.json (types: ["node"],
// sin tipos de Workers): si contract.ts usara D1Database, Request de Workers, etc., `pnpm typecheck` fallaría.
import { readFileSync, realpathSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, expect, expectTypeOf, it } from "vitest";
import type * as C from "@kairos-board/api/contract";
import type { ErrorCode as ErrorCodeDeErrors, ErrorDetail as ErrorDetailDeErrors } from "../../src/errors.js";

const raiz = join(import.meta.dirname, "..", "..");
const rutaContrato = join(raiz, "src", "contract.ts");

describe("contract.ts: solo tipos y sin dependencias", () => {
  const fuente = readFileSync(rutaContrato, "utf8");
  // Sin comentarios, para no confundir texto explicativo con código.
  const codigo = fuente.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

  it("no importa nada (ni Workers ni otros módulos)", () => {
    expect(codigo).not.toMatch(/\bimport\b/);
    expect(codigo).not.toMatch(/\brequire\s*\(/);
    expect(fuente).not.toMatch(/\/\/\/\s*<reference/);
    expect(codigo).not.toMatch(/\bfrom\s+["']/);
  });

  it("no nombra tipos de Workers ni de D1", () => {
    expect(codigo).not.toMatch(/\b(D1\w*|ExecutionContext|KVNamespace|DurableObject\w*|Cloudflare\w*|Env)\b/);
  });

  it("no tiene valores en tiempo de ejecución (solo type e interface)", () => {
    expect(codigo).not.toMatch(/^\s*export\s+(const|let|var|function|class|enum|default)\b/m);
  });
});

describe("export «./contract» del paquete", () => {
  it("package.json lo declara apuntando a src/contract.ts", () => {
    const pkg = JSON.parse(readFileSync(join(raiz, "package.json"), "utf8")) as {
      exports: Record<string, { types: string; default: string }>;
    };
    expect(pkg.exports["./contract"]).toEqual({ types: "./src/contract.ts", default: "./src/contract.ts" });
  });

  it("Node resuelve @kairos-board/api/contract al archivo real", () => {
    const req = createRequire(join(raiz, "package.json"));
    expect(realpathSync(req.resolve("@kairos-board/api/contract"))).toBe(realpathSync(rutaContrato));
  });

  it("los tipos resuelven y errors.ts reexporta los mismos (sin duplicar la unión)", () => {
    expectTypeOf<ErrorCodeDeErrors>().toEqualTypeOf<C.ErrorCode>();
    expectTypeOf<ErrorDetailDeErrors>().toEqualTypeOf<C.ErrorDetail>();
    expectTypeOf<C.ProjectDto>().toHaveProperty("snapshot").toEqualTypeOf<unknown>();
    expectTypeOf<C.BoardResponse<{ x: 1 }>["projects"][number]["snapshot"]>().toEqualTypeOf<{ x: 1 } | null>();
    expectTypeOf<C.LoginErrorCode>().toEqualTypeOf<"github_denied" | "state_mismatch" | "github_error" | "not_invited">();
    expectTypeOf<C.HistoryResponse["days"][number]>().toEqualTypeOf<C.HistoryDay>();
  });
});
