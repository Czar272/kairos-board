// Prueba de humo del bundle (h1-web.md §11.4): B1, B2 (W9), B3, B5 (W1) y B7.
// Construye con Vite a una carpeta temporal; no toca packages/web/dist.
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { build } from "vite";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listar, WEB } from "../estatico/fuente";

let salida = "";
let fallo: unknown = null;

beforeAll(async () => {
  salida = mkdtempSync(join(tmpdir(), "kairos-web-humo-"));
  try {
    await build({ root: WEB, configFile: join(WEB, "vite.config.ts"), logLevel: "silent", build: { outDir: salida, emptyOutDir: true } });
  } catch (e) {
    fallo = e;
  }
}, 60_000);

afterAll(() => {
  if (salida) rmSync(salida, { recursive: true, force: true });
});

const archivos = () => listar(salida, () => true);
const textoDe = (filtro: RegExp) =>
  archivos()
    .filter((a) => filtro.test(a))
    .map((a) => readFileSync(a, "utf8"))
    .join("\n");

describe("B1 build", () => {
  it("termina sin error y deja los archivos esperados", () => {
    expect(fallo).toBeNull();
    for (const f of ["index.html", "sw.js", "_headers", "_routes.json", "manifest.webmanifest"]) expect(existsSync(join(salida, f))).toBe(true);
  });
});

describe("B2 «Hoy toca» y «For today» no están en el bundle (W9)", () => {
  it("0 apariciones en dist/**/*.js", () => {
    expect(fallo).toBeNull();
    const js = textoDe(/\.js$/);
    expect(js.length).toBeGreaterThan(0);
    expect(js).not.toMatch(/Hoy toca/i);
    expect(js).not.toMatch(/For today/i);
  });
});

describe("B3 sin mapas ni secretos copiados", () => {
  it("no hay .map, .wrangler, .dev.vars ni .env*", () => {
    expect(fallo).toBeNull();
    const malos = archivos().filter((a) => /\.map$|[/\\]\.wrangler[/\\]|\.dev\.vars$|[/\\]\.env/.test(a));
    expect(malos).toEqual([]);
  });
});

describe("B5 sin dev-login en producción (W1)", () => {
  it("dist no contiene dev-login ni ana-dev", () => {
    expect(fallo).toBeNull();
    const todo = textoDe(/\.(js|html|json|webmanifest)$/);
    expect(todo).not.toContain("dev-login");
    expect(todo).not.toContain("ana-dev");
  });
});

describe("B7 index.html construido", () => {
  it("ningún <script> sin src y ningún data:", () => {
    expect(fallo).toBeNull();
    const html = readFileSync(join(salida, "index.html"), "utf8");
    for (const m of html.matchAll(/<script\b([^>]*)>/gi)) expect(m[1]).toMatch(/\bsrc=/);
    expect(html).not.toMatch(/data:/);
  });
});
