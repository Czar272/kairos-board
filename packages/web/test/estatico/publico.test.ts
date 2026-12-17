// E3, E4 y E11: _headers, _routes.json e index.html (h1-web.md §7.1, §9.4, W20).
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { WEB } from "./fuente";

const CSP =
  "default-src 'self'; script-src 'self'; img-src 'self' https://avatars.githubusercontent.com; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'";

describe("E3 public/_headers (H1-5)", () => {
  const ruta = join(WEB, "public", "_headers");

  it("la CSP es exactamente la de H1-5, bajo /*", () => {
    const t = readFileSync(ruta, "utf8");
    const lineas = t.split(/\r?\n/);
    const i = lineas.findIndex((l) => l.trim() === "/*");
    expect(i).toBeGreaterThanOrEqual(0);
    const csp = lineas.filter((l) => /^\s+Content-Security-Policy:/.test(l)).map((l) => l.trim());
    expect(csp).toEqual([`Content-Security-Policy: ${CSP}`]);
  });

  it("cabeceras de apoyo y caché", () => {
    const t = readFileSync(ruta, "utf8");
    expect(t).toMatch(/^\s+X-Content-Type-Options: nosniff$/m);
    expect(t).toMatch(/^\s+Referrer-Policy: same-origin$/m);
    expect(t).toMatch(/^\s+Cross-Origin-Opener-Policy: same-origin$/m);
    expect(t).toMatch(/^\/sw\.js\s*\n\s+Cache-Control: no-cache$/m);
    expect(t).toMatch(/^\/assets\/\*\s*\n\s+Cache-Control: public, max-age=31536000, immutable$/m);
  });
});

describe("E4 public/_routes.json", () => {
  it("solo /api/* invoca Functions", () => {
    const ruta = join(WEB, "public", "_routes.json");
    expect(existsSync(ruta)).toBe(true);
    expect(JSON.parse(readFileSync(ruta, "utf8"))).toEqual({ version: 1, include: ["/api/*"], exclude: [] });
  });
});

describe("E11 index.html compatible con la CSP", () => {
  const ruta = join(WEB, "index.html");

  it("existe", () => {
    expect(existsSync(ruta)).toBe(true);
  });

  it("sin <script> inline, sin style= y sin on*=", () => {
    const html = readFileSync(ruta, "utf8");
    for (const m of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      expect(m[1]).toMatch(/\bsrc=/);
      expect(m[2]!.trim()).toBe("");
    }
    expect(html).not.toMatch(/\sstyle\s*=/i);
    expect(html).not.toMatch(/\son[a-z]+\s*=/i);
    expect(html).not.toMatch(/<style\b/i);
  });

  it("<html lang=\"es\" data-tema=\"cuaderno\"> y enlace al manifiesto", () => {
    const html = readFileSync(ruta, "utf8");
    expect(html).toMatch(/<html[^>]*\blang="es"/);
    expect(html).toMatch(/<html[^>]*\bdata-tema="cuaderno"/);
    expect(html).toMatch(/<link[^>]*rel="manifest"[^>]*href="\/manifest\.webmanifest"|<link[^>]*href="\/manifest\.webmanifest"[^>]*rel="manifest"/);
  });
});
