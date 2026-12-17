// E14 (B6): el servidor de desarrollo no escucha en la red local ni sirve secretos por /@fs/.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { loadConfigFromFile } from "vite";
import { describe, expect, it } from "vitest";
import { WEB } from "./fuente";

describe("E14 vite.config.ts", () => {
  const ruta = join(WEB, "vite.config.ts");

  it("existe", () => {
    expect(existsSync(ruta)).toBe(true);
  });

  it("server.host = localhost, fs.deny con los secretos y proxy a 127.0.0.1", async () => {
    expect(existsSync(ruta)).toBe(true);
    const r = await loadConfigFromFile({ command: "serve", mode: "development" }, ruta, WEB);
    expect(r).not.toBeNull();
    const server = r!.config.server ?? {};
    expect(server.host).toBe("localhost");
    const deny = server.fs?.deny ?? [];
    for (const patron of ["**/.dev.vars", "**/credentials.json", "**/.wrangler/**", ".env", ".env.*"]) expect(deny).toContain(patron);
    const proxy = (server.proxy ?? {}) as Record<string, string | { target?: string; changeOrigin?: boolean }>;
    const api = proxy["/api"];
    const target = typeof api === "string" ? api : api?.target;
    expect(target).toMatch(/^http:\/\/127\.0\.0\.1:8787\/?$/);
    if (typeof api === "object") expect(api.changeOrigin ?? false).toBe(false);
  });

  it("build: assetsInlineLimit 0 y sin sourcemaps", async () => {
    const r = await loadConfigFromFile({ command: "build", mode: "production" }, ruta, WEB);
    expect(r!.config.build?.assetsInlineLimit).toBe(0);
    expect(r!.config.build?.sourcemap ?? false).toBe(false);
  });
});

describe("E14 scripts de package.json", () => {
  const pkg = JSON.parse(readFileSync(join(WEB, "package.json"), "utf8")) as { scripts?: Record<string, string> };
  const scripts = pkg.scripts ?? {};

  it("dev:api usa wrangler dev con --ip 127.0.0.1", () => {
    expect(scripts["dev:api"]).toBeDefined();
    expect(scripts["dev:api"]).toMatch(/wrangler dev[^&]*--ip 127\.0\.0\.1/);
  });

  it("ningún script usa vite --host", () => {
    for (const [nombre, cmd] of Object.entries(scripts)) {
      expect(`${nombre}: ${cmd}`).not.toMatch(/\bvite\b[^&|;]*--host\b/);
    }
  });

  it("test corre vitest", () => {
    expect(scripts.test).toBe("vitest run");
  });
});
