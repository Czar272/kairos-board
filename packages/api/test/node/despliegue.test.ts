// Configuración de despliegue (h1-api-seguridad.md H1-4 y H1-7; diseño h1-api.md §1.2 y §1.3).
// - H1-4: preview usa una D1 propia («kairos-preview»), ENVIRONMENT="preview" y nunca el database_id de
//   producción; producción tiene ENVIRONMENT="production".
// - H1-7: ALLOWED_GITHUB_IDS nunca se versiona con ids: en el repo solo queda "".
// El wrangler.jsonc de Pages vive en packages/web (diseño §1.1); el de la API, en packages/api.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const PAQUETES = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "..");
const WEB = join(PAQUETES, "web", "wrangler.jsonc");
const API = join(PAQUETES, "api", "wrangler.jsonc");

/** JSONC → JSON: quita comentarios (fuera de cadenas) y comas finales. */
function leerJsonc(ruta: string): any {
  const t = readFileSync(ruta, "utf8");
  let s = "";
  let enCadena = false;
  for (let i = 0; i < t.length; i++) {
    const c = t[i]!;
    if (enCadena) {
      s += c;
      if (c === "\\") s += t[++i] ?? "";
      else if (c === '"') enCadena = false;
    } else if (c === '"') {
      enCadena = true;
      s += c;
    } else if (c === "/" && t[i + 1] === "/") {
      while (i < t.length && t[i] !== "\n") i++;
      s += "\n";
    } else if (c === "/" && t[i + 1] === "*") {
      i = t.indexOf("*/", i + 2) + 1;
    } else s += c;
  }
  return JSON.parse(s.replace(/,(\s*[}\]])/g, "$1"));
}

/** Configuración efectiva de un entorno de Pages: la raíz con env.<nombre> encima. */
function efectiva(cfg: any, nombre: "production" | "preview"): any {
  const e = cfg.env?.[nombre] ?? {};
  return { ...cfg, ...e, vars: { ...(cfg.vars ?? {}), ...(e.vars ?? {}) } };
}

const d1 = (c: any) => (c.d1_databases ?? []).find((d: any) => d.binding === "DB");

describe("H1-4: entornos de Pages (packages/web/wrangler.jsonc)", () => {
  it("existe el wrangler.jsonc de la web con el binding DB", () => {
    expect(existsSync(WEB), WEB).toBe(true);
    expect(d1(efectiva(leerJsonc(WEB), "production"))).toBeDefined();
  });

  it("producción tiene ENVIRONMENT=production", () => {
    expect(efectiva(leerJsonc(WEB), "production").vars.ENVIRONMENT).toBe("production");
  });

  it("preview tiene ENVIRONMENT=preview y una D1 propia «kairos-preview» con otro database_id", () => {
    const cfg = leerJsonc(WEB);
    const prod = efectiva(cfg, "production");
    const prev = efectiva(cfg, "preview");
    expect(prev.vars.ENVIRONMENT).toBe("preview");
    expect(d1(prev)).toBeDefined();
    expect(d1(prev).database_name).toBe("kairos-preview");
    expect(d1(prev).database_id).not.toBe(d1(prod).database_id);
  });

  it("ningún entorno de la web versiona GITHUB_CLIENT_SECRET", () => {
    expect(readFileSync(WEB, "utf8")).not.toContain("GITHUB_CLIENT_SECRET");
  });
});

describe("H1-7: ALLOWED_GITHUB_IDS en el repo", () => {
  it.each([["api", API], ["web", WEB]])("en %s/wrangler.jsonc, si aparece, vale \"\" en todos los entornos", (_n, ruta) => {
    expect(existsSync(ruta), ruta).toBe(true);
    const cfg = leerJsonc(ruta);
    const entornos = [cfg, ...Object.values(cfg.env ?? {})] as any[];
    for (const e of entornos) {
      if (e.vars && "ALLOWED_GITHUB_IDS" in e.vars) expect(e.vars.ALLOWED_GITHUB_IDS).toBe("");
    }
  });
});
