// Funciones puras del CLI en H1 (diseño h1-api.md §5.1–§5.3, §5.6 y §6.2; H1-6 de h1-api-seguridad.md).
import { describe, expect, it } from "vitest";
import { UsageError, parseCommand } from "../src/args.js";
import { ConfigError, parseConfig } from "../src/config.js";
import { FIN, ID, INICIO, ORIGEN, SERVIDOR, TOKEN, TOKEN_ENV, bloque } from "./ayuda-h1.js";

function errorDeConfig(texto: string): ConfigError {
  let error: unknown = null;
  try {
    parseConfig(texto);
  } catch (e) {
    error = e;
  }
  expect(error, `parseConfig(${texto}) debía lanzar ConfigError`).toBeInstanceOf(ConfigError);
  return error as ConfigError;
}

const MSJ_SERVER =
  "«server» en kairos.json debe ser una URL https:// sin usuario, query ni fragmento (o http://localhost para pruebas).";
const MSJ_PROJECT_ID =
  "«project_id» en kairos.json no es válido: copia el id que muestra el tablero (p_ y 16 caracteres).";

describe("parseCommand: comandos nuevos (§5.1)", () => {
  it("push sin opciones", () => {
    expect(parseCommand(["push"])).toEqual({ kind: "push", dryRun: false, quiet: false, hook: false });
  });

  it("push --dry-run --quiet --dir app", () => {
    expect(parseCommand(["push", "--dry-run", "--quiet", "--dir", "app"])).toEqual({
      kind: "push",
      dryRun: true,
      quiet: true,
      hook: false,
      dir: "app",
    });
  });

  it("push --hook (no documentado en --help)", () => {
    expect(parseCommand(["push", "--hook"])).toEqual({ kind: "push", dryRun: false, quiet: false, hook: true });
  });

  it("link <id> y link <id> --server <url>", () => {
    expect(parseCommand(["link", ID])).toEqual({ kind: "link", projectId: ID });
    expect(parseCommand(["link", ID, "--server", "http://localhost:8787/api"])).toEqual({
      kind: "link",
      projectId: ID,
      server: "http://localhost:8787/api",
    });
  });

  it("hook install y hook uninstall", () => {
    expect(parseCommand(["hook", "install"])).toEqual({ kind: "hook", action: "install" });
    expect(parseCommand(["hook", "uninstall"])).toEqual({ kind: "hook", action: "uninstall" });
  });

  it.each([
    [["push", "--today", "2027-01-01"], "--today"],
    [["push", "--detail", "full"], "--detail"],
  ])("U23: %j → uso incorrecto, opción desconocida «%s»", (argv, opcion) => {
    let error: unknown = null;
    try {
      parseCommand(argv);
    } catch (e) {
      error = e;
    }
    expect(error).toBeInstanceOf(UsageError);
    expect((error as Error).message).toContain(`opción desconocida «${opcion}».`);
  });
});

describe("parseServer (§5.2)", () => {
  it.each([
    [SERVIDOR, SERVIDOR, ORIGEN],
    [`${SERVIDOR}/`, SERVIDOR, ORIGEN],
    ["https://x.example", "https://x.example", "https://x.example"],
    ["http://localhost:8787/api", "http://localhost:8787/api", "http://localhost:8787"],
    ["http://127.0.0.1:8787/api", "http://127.0.0.1:8787/api", "http://127.0.0.1:8787"],
    ["http://[::1]:8787/api", "http://[::1]:8787/api", "http://[::1]:8787"],
  ])("%s → url %s y origin %s", async (entrada, url, origin) => {
    const { parseServer } = await import("../src/server.js");
    expect(parseServer(entrada)).toEqual({ ok: true, url, origin });
  });

  it.each([
    ["http con otro host", "http://example.com/api"],
    ["usuario y contraseña", "https://u:p@x.example/api"],
    ["solo usuario", "https://u@x.example/api"],
    ["query", "https://x.example/api?a=1"],
    ["fragmento", "https://x.example/api#f"],
    ["otro esquema", "ftp://x.example/api"],
    ["sin esquema", "x.example/api"],
    ["vacío", ""],
  ])("U11/U13: %s → inválido", async (_n, entrada) => {
    const { parseServer } = await import("../src/server.js");
    expect(parseServer(entrada)).toEqual({ ok: false });
  });

  it("constantes: servidor por defecto, límite y expresiones", async () => {
    const m = await import("../src/server.js");
    expect(m.DEFAULT_SERVER).toBe(SERVIDOR);
    expect(m.MAX_SNAPSHOT_BYTES).toBe(131_072);
    expect(m.PROJECT_ID_RE.test(ID)).toBe(true);
    expect(m.PROJECT_ID_RE.test("p_abcdefghijklmno1")).toBe(false);
    expect(m.PROJECT_TOKEN_RE.test(TOKEN)).toBe(true);
    expect(m.PROJECT_TOKEN_RE.test("kbt_corto")).toBe(false);
  });
});

describe("parseConfig: server y project_id (§5.2)", () => {
  it("server con / final se normaliza", () => {
    expect(parseConfig(`{"version":1,"server":"${SERVIDOR}/"}`).config.server).toBe(SERVIDOR);
  });

  it("server http://localhost se acepta", () => {
    expect(parseConfig('{"version":1,"server":"http://localhost:8787/api"}').config.server).toBe("http://localhost:8787/api");
  });

  it.each([
    ["http://example.com/api"],
    ["https://u:p@x.example/api"],
    ["https://x.example/api?a=1"],
    ["https://x.example/api#f"],
    ["no es una url"],
  ])("server %j → ConfigError con el mensaje de §5.2", (server) => {
    expect(errorDeConfig(JSON.stringify({ version: 1, server })).message).toContain(MSJ_SERVER);
  });

  it("server que no es texto → ConfigError", () => {
    expect(errorDeConfig('{"version":1,"server":5}').message).toContain(MSJ_SERVER);
  });

  it.each([["p1"], ["P_ABCDEFGHIJKLMNOP"], ["p_abcdefghijklmno1"], ["p_abcdefghijklmnopq"], [""]])(
    "project_id %j → ConfigError con el mensaje de §5.2",
    (id) => {
      expect(errorDeConfig(JSON.stringify({ version: 1, project_id: id })).message).toContain(MSJ_PROJECT_ID);
    },
  );

  it("project_id que no es texto → ConfigError", () => {
    expect(errorDeConfig('{"version":1,"project_id":12}').message).toContain(MSJ_PROJECT_ID);
  });
});

describe("credentialsPath (§5.3, H1-6)", () => {
  it("N12: XDG_CONFIG_HOME absoluto → <XDG>/kairos/credentials.json", async () => {
    const { credentialsPath } = await import("../src/credentials.js");
    expect(credentialsPath({ XDG_CONFIG_HOME: "/tmp/x" }, "linux", "/home/demo")).toBe("/tmp/x/kairos/credentials.json");
  });

  it("XDG_CONFIG_HOME relativo se ignora → ~/.config/kairos/credentials.json", async () => {
    const { credentialsPath } = await import("../src/credentials.js");
    expect(credentialsPath({ XDG_CONFIG_HOME: "rel/x" }, "linux", "/home/demo")).toBe("/home/demo/.config/kairos/credentials.json");
  });

  it("macOS sin XDG → ~/.config/kairos/credentials.json", async () => {
    const { credentialsPath } = await import("../src/credentials.js");
    expect(credentialsPath({}, "darwin", "/Users/demo")).toBe("/Users/demo/.config/kairos/credentials.json");
  });

  it("N13: win32 con APPDATA=C:\\A → C:\\A\\kairos\\credentials.json", async () => {
    const { credentialsPath } = await import("../src/credentials.js");
    expect(credentialsPath({ APPDATA: "C:\\A" }, "win32", "C:\\Users\\demo")).toBe("C:\\A\\kairos\\credentials.json");
  });

  it("H1-6: win32 con APPDATA relativa → homedir()\\AppData\\Roaming\\kairos\\credentials.json", async () => {
    const { credentialsPath } = await import("../src/credentials.js");
    expect(credentialsPath({ APPDATA: "A" }, "win32", "C:\\Users\\demo")).toBe("C:\\Users\\demo\\AppData\\Roaming\\kairos\\credentials.json");
  });

  it("H1-6: win32 sin APPDATA → homedir()\\AppData\\Roaming\\kairos\\credentials.json", async () => {
    const { credentialsPath } = await import("../src/credentials.js");
    expect(credentialsPath({}, "win32", "C:\\Users\\demo")).toBe("C:\\Users\\demo\\AppData\\Roaming\\kairos\\credentials.json");
  });

  it("credentialKey = <origin>#<project_id>", async () => {
    const { credentialKey } = await import("../src/credentials.js");
    expect(credentialKey(ORIGEN, ID)).toBe(`${ORIGEN}#${ID}`);
  });
});

describe("resolveToken (§5.3)", () => {
  const sinTokens = {} as Record<string, string>;

  it("U6: KAIROS_TOKEN válido con el servidor por defecto → el del entorno, aunque haya uno en el archivo", async () => {
    const { resolveToken } = await import("../src/token.js");
    expect(resolveToken({ server: SERVIDOR, projectId: ID, env: { KAIROS_TOKEN: TOKEN_ENV }, tokens: { [`${ORIGEN}#${ID}`]: TOKEN } })).toEqual({
      ok: true,
      token: TOKEN_ENV,
      source: "env",
    });
  });

  it("U7: KAIROS_TOKEN con server de otro origen y sin KAIROS_SERVER → error de origen", async () => {
    const { resolveToken } = await import("../src/token.js");
    expect(resolveToken({ server: "https://otro.example/api", projectId: ID, env: { KAIROS_TOKEN: TOKEN_ENV }, tokens: sinTokens })).toEqual({
      ok: false,
      message: "kairos.json apunta a «https://otro.example», pero KAIROS_TOKEN es para «https://kairos-board.pages.dev». No se envió nada.",
    });
  });

  it("U8: KAIROS_SERVER del mismo origen → usa KAIROS_TOKEN", async () => {
    const { resolveToken } = await import("../src/token.js");
    const r = resolveToken({
      server: "https://otro.example/api",
      projectId: ID,
      env: { KAIROS_TOKEN: TOKEN_ENV, KAIROS_SERVER: "https://otro.example/api" },
      tokens: sinTokens,
    });
    expect(r).toEqual({ ok: true, token: TOKEN_ENV, source: "env" });
  });

  it("U9: KAIROS_TOKEN=abc → error de formato", async () => {
    const { resolveToken } = await import("../src/token.js");
    expect(resolveToken({ server: SERVIDOR, projectId: ID, env: { KAIROS_TOKEN: "abc" }, tokens: sinTokens })).toEqual({
      ok: false,
      message: "KAIROS_TOKEN no tiene el formato de un token de Kairos. No se envió nada.",
    });
  });

  it("KAIROS_TOKEN vacío se ignora y se usa el archivo", async () => {
    const { resolveToken } = await import("../src/token.js");
    expect(resolveToken({ server: SERVIDOR, projectId: ID, env: { KAIROS_TOKEN: "" }, tokens: { [`${ORIGEN}#${ID}`]: TOKEN } })).toEqual({
      ok: true,
      token: TOKEN,
      source: "file",
    });
  });

  it("U10: solo hay entrada de otro origen para el mismo project_id → sin token", async () => {
    const { resolveToken } = await import("../src/token.js");
    const r = resolveToken({ server: SERVIDOR, projectId: ID, env: {}, tokens: { [`https://otro.example#${ID}`]: TOKEN } });
    expect(r.ok).toBe(false);
    const m = (r as { message: string }).message;
    expect(m.startsWith(`no hay token para el proyecto «${ID}» en ${ORIGEN}.`)).toBe(true);
    expect(m).toContain("define KAIROS_TOKEN");
    expect(m.endsWith("No se envió nada.")).toBe(true);
  });
});

// --- Bloque del hook (§5.6) ---

describe("hook: funciones puras (§5.6)", () => {
  it("HOOK_START y HOOK_END", async () => {
    const m = await import("../src/hook.js");
    expect(m.HOOK_START).toBe(INICIO);
    expect(m.HOOK_END).toBe(FIN);
  });

  it("renderHookBlock ordena las dirs y escribe «.» sin --dir", async () => {
    const { renderHookBlock } = await import("../src/hook.js");
    // Se compara sin el salto final por si el bloque lo deja a quien escribe el archivo.
    expect(renderHookBlock(["apps/web", "."]).replace(/\n$/, "")).toBe(bloque([".", "apps/web"]).replace(/\n$/, ""));
  });

  it("las líneas de proyecto cumplen la expresión exacta de §5.6", async () => {
    const { renderHookBlock } = await import("../src/hook.js");
    const re = /^    kairos push --hook( --dir '[^'\\\x00-\x1f]+')? \|\| true$/;
    const lineas = renderHookBlock([".", "apps/web", "otra carpeta/ñandú"]).split("\n").filter((l: string) => l.includes("kairos push"));
    expect(lineas).toHaveLength(3);
    for (const l of lineas) expect(l).toMatch(re);
  });

  it("parseHook: sin bloque, con bloque y mal formado", async () => {
    const { parseHook } = await import("../src/hook.js");
    expect(parseHook("#!/bin/sh\necho hola\n")).toEqual({ kind: "none" });
    const ours = parseHook("#!/bin/sh\n\n" + bloque([".", "apps/web"]));
    expect(ours.kind).toBe("ours");
    expect((ours as { dirs: string[] }).dirs).toEqual([".", "apps/web"]);
    expect(parseHook(`#!/bin/sh\n${INICIO}\necho\n`)).toEqual({ kind: "malformed" });
    expect(parseHook(`#!/bin/sh\necho\n${FIN}\n`)).toEqual({ kind: "malformed" });
    expect(parseHook("#!/bin/sh\n" + bloque(["."]) + bloque(["a"]))).toEqual({ kind: "malformed" });
  });

  it("addToHook: archivo nuevo → #!/bin/sh + bloque (created)", async () => {
    const { addToHook } = await import("../src/hook.js");
    expect(addToHook(null, ".")).toEqual({ text: "#!/bin/sh\n" + bloque(["."]), result: "created" });
  });

  it("addToHook: existente sin bloque → línea vacía y bloque al final (appended)", async () => {
    const { addToHook } = await import("../src/hook.js");
    expect(addToHook("#!/bin/sh\necho hola\n", ".")).toEqual({ text: "#!/bin/sh\necho hola\n\n" + bloque(["."]), result: "appended" });
  });

  it("addToHook: existente sin \\n final → se agrega uno antes de la línea vacía", async () => {
    const { addToHook } = await import("../src/hook.js");
    expect(addToHook("#!/bin/sh\necho hola", ".")).toEqual({ text: "#!/bin/sh\necho hola\n\n" + bloque(["."]), result: "appended" });
  });

  it("addToHook: la misma dir otra vez → already y el texto idéntico", async () => {
    const { addToHook } = await import("../src/hook.js");
    const texto = "#!/bin/sh\n" + bloque(["."]);
    expect(addToHook(texto, ".")).toEqual({ text: texto, result: "already" });
  });

  it("addToHook: otra dir con el bloque ya puesto → un solo bloque regenerado con las dos, ordenadas", async () => {
    const { addToHook } = await import("../src/hook.js");
    const r = addToHook("#!/bin/sh\necho hola\n\n" + bloque(["apps/web"]), ".");
    expect((r as { text: string }).text).toBe("#!/bin/sh\necho hola\n\n" + bloque([".", "apps/web"]));
  });

  it.each([["#!/bin/sh"], ["#!/usr/bin/env sh"], ["#!/bin/bash"], ["#!/usr/bin/env bash"], ["#!/bin/dash"]])(
    "addToHook acepta el shebang %s",
    async (shebang) => {
      const { addToHook } = await import("../src/hook.js");
      expect((addToHook(`${shebang}\necho hola\n`, ".") as { result: string }).result).toBe("appended");
    },
  );

  it.each([["#!/usr/bin/env python3"], ["#!/bin/zsh"], ["echo sin shebang"]])("addToHook rechaza %s → not_sh", async (primera) => {
    const { addToHook } = await import("../src/hook.js");
    expect(addToHook(`${primera}\nprint(1)\n`, ".")).toEqual({ error: "not_sh" });
  });

  it("addToHook con bloque mal formado → malformed", async () => {
    const { addToHook } = await import("../src/hook.js");
    expect(addToHook(`#!/bin/sh\n${INICIO}\necho\n`, ".")).toEqual({ error: "malformed" });
  });

  it("removeFromHook: único bloque y solo shebang → deleted (text null)", async () => {
    const { removeFromHook } = await import("../src/hook.js");
    expect(removeFromHook("#!/bin/sh\n" + bloque(["."]), ".")).toEqual({ text: null, result: "deleted" });
  });

  it("removeFromHook: con contenido propio → quita el bloque y la línea vacía anterior (removed)", async () => {
    const { removeFromHook } = await import("../src/hook.js");
    expect(removeFromHook("#!/bin/sh\necho hola\n\n" + bloque(["."]), ".")).toEqual({ text: "#!/bin/sh\necho hola\n", result: "removed" });
  });

  it("removeFromHook: con dos dirs → queda el bloque con la otra", async () => {
    const { removeFromHook } = await import("../src/hook.js");
    expect(removeFromHook("#!/bin/sh\n" + bloque([".", "apps/web"]), "apps/web")).toEqual({
      text: "#!/bin/sh\n" + bloque(["."]),
      result: "removed",
    });
  });

  it("removeFromHook: sin bloque → absent; mal formado → malformed", async () => {
    const { removeFromHook } = await import("../src/hook.js");
    expect((removeFromHook("#!/bin/sh\necho hola\n", ".") as { result: string }).result).toBe("absent");
    expect(removeFromHook(`#!/bin/sh\necho\n${FIN}\n`, ".")).toEqual({ error: "malformed" });
  });
});
