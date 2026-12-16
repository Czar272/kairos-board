// kairos link (diseño h1-api.md §5.3–§5.4 y casos N1–N9, N14–N15 de §9.5; h1-api-seguridad.md H1-1/N16 y H1-6).
import { readFileSync } from "node:fs";
import { lstat, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { RAIZ_REPO, carpetaTemporal, existe, lineas, limpiarTemporales } from "./ayuda.js";
import {
  ID,
  ID_B,
  ORIGEN,
  TOKEN,
  ejecutarH1,
  guardarCredenciales,
  homeTemporal,
  proyecto,
  rutaCredenciales,
  stdinTexto,
  stdinTty,
} from "./ayuda-h1.js";

afterEach(limpiarTemporales);

const TOKEN_INVALIDO = "Error: eso no parece un token de Kairos (empieza con «kbt_» y tiene 47 caracteres). No se guardó nada.";

async function leerJson(ruta: string): Promise<any> {
  return JSON.parse(await readFile(ruta, "utf8"));
}

const modo = async (ruta: string) => (await stat(ruta)).mode & 0o777;

describe("N1–N8: link guarda el token y vincula kairos.json", () => {
  it("N1: link <id> con el token por stdin (no TTY) → salida 0; credentials.json 0600 en carpeta 0700; kairos.json conserva claves y orden", async () => {
    const dir = await proyecto({ version: 1, detail: "full", tracks: ["ROADMAP.md"] });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(`${TOKEN}\n`) });
    expect(r.code, r.stderr).toBe(0);
    expect(r.fetchLlamado).toBe(0); // §5.4: link no contacta al servidor (D13)
    const ruta = rutaCredenciales(home);
    expect(await modo(ruta)).toBe(0o600);
    expect(await modo(dirname(ruta))).toBe(0o700);
    // §5.3: formato con 2 espacios y salto final.
    expect(await readFile(ruta, "utf8")).toBe(JSON.stringify({ version: 1, tokens: { [`${ORIGEN}#${ID}`]: TOKEN } }, null, 2) + "\n");
    const cfg = await leerJson(join(dir, "kairos.json"));
    expect(Object.keys(cfg).slice(0, 3)).toEqual(["version", "detail", "tracks"]);
    expect(cfg).toEqual({ version: 1, detail: "full", tracks: ["ROADMAP.md"], project_id: ID });
    expect("server" in cfg).toBe(false);
    expect(r.stdout).toBe(
      `Listo: este proyecto envía a ${ORIGEN} como «${ID}». El token quedó en ~/.config/kairos/credentials.json. Pruébalo con «kairos push».\n`,
    );
  });

  it("el token por stdin se recorta de espacios a los lados", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(`  ${TOKEN}  \r\n`) });
    expect(r.code, r.stderr).toBe(0);
    expect((await leerJson(rutaCredenciales(home))).tokens[`${ORIGEN}#${ID}`]).toBe(TOKEN);
  });

  it("con TTY pide el token sin eco con el mensaje de §5.4 y lo guarda", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const stdin = stdinTty(TOKEN);
    const r = await ejecutarH1(["link", ID], dir, { home, stdin });
    expect(r.code, r.stderr).toBe(0);
    const prompt = "Pega el token del proyecto (empieza con kbt_; no se mostrará): ";
    expect(stdin.prompts.includes(prompt) || r.stderr.includes(prompt)).toBe(true);
    expect((await leerJson(rutaCredenciales(home))).tokens[`${ORIGEN}#${ID}`]).toBe(TOKEN);
  });

  it("N2: link P_ABC → salida 2 con el mensaje de id inválido", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", "P_ABC"], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("Error: «P_ABC» no es un id de proyecto: copia el que muestra el tablero (p_ y 16 caracteres).");
    expect(await existe(rutaCredenciales(home))).toBe(false);
  });

  it("N3: token kbt_corto → salida 1; ni credentials.json ni kairos.json cambian", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const antes = await readFile(join(dir, "kairos.json"), "utf8");
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto("kbt_corto\n") });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain(TOKEN_INVALIDO);
    expect(await existe(rutaCredenciales(home))).toBe(false);
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(antes);
  });

  it("stdin vacío → salida 1 con el mismo mensaje", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto("") });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain(TOKEN_INVALIDO);
  });

  it("N4: sin kairos.json → salida 1, «corre «kairos init» primero»", async () => {
    const dir = await proyecto(null);
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain("Error: no hay kairos.json; corre «kairos init» primero.");
    expect(await existe(rutaCredenciales(home))).toBe(false);
  });

  it("--server inválido → salida 2 con el mensaje de server", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID, "--server", "http://example.com/api"], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code).toBe(2);
    expect(r.stderr).toContain("debe ser una URL https:// sin usuario, query ni fragmento");
  });

  it("N5: --server con el de por defecto y / final → kairos.json sin server", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID, "--server", "https://kairos-board.pages.dev/api/"], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect(await leerJson(join(dir, "kairos.json"))).toEqual({ version: 1, project_id: ID });
    expect(Object.keys((await leerJson(rutaCredenciales(home))).tokens)).toEqual([`${ORIGEN}#${ID}`]);
  });

  it("N5b: --server con el de por defecto quita un server que ya era el de por defecto", async () => {
    const dir = await proyecto({ version: 1, server: "https://kairos-board.pages.dev/api" });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID, "--server", "https://kairos-board.pages.dev/api"], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect(await leerJson(join(dir, "kairos.json"))).toEqual({ version: 1, project_id: ID });
  });

  it("N6: --server http://localhost:8787/api → kairos.json con ese server y clave http://localhost:8787#<id>", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID, "--server", "http://localhost:8787/api"], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect(await leerJson(join(dir, "kairos.json"))).toEqual({ version: 1, server: "http://localhost:8787/api", project_id: ID });
    expect((await leerJson(rutaCredenciales(home))).tokens).toEqual({ [`http://localhost:8787#${ID}`]: TOKEN });
    expect(r.stdout).toContain(`envía a http://localhost:8787 como «${ID}»`);
  });

  it("N7: kairos.json ya tenía otro project_id → aviso «apuntaba a «p_bbbbbbbbbbbbbbbb»»", async () => {
    const dir = await proyecto({ version: 1, project_id: ID_B });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect(lineas(r.stderr)).toContain(`Aviso: kairos.json apuntaba a «${ID_B}»; ahora apunta a «${ID}».`);
    expect((await leerJson(join(dir, "kairos.json"))).project_id).toBe(ID);
  });

  it("N8: credentials.json previo con otra entrada → se conservan las dos", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const otra = "kbt_" + "Q".repeat(43);
    await guardarCredenciales(home, { [`https://otro.example#${ID_B}`]: otra });
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect((await leerJson(rutaCredenciales(home))).tokens).toEqual({
      [`https://otro.example#${ID_B}`]: otra,
      [`${ORIGEN}#${ID}`]: TOKEN,
    });
    expect(await modo(rutaCredenciales(home))).toBe(0o600);
  });

  it("no deja archivos temporales credentials.json.*.tmp junto al archivo", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(TOKEN) });
    const { readdir } = await import("node:fs/promises");
    expect(await readdir(dirname(rutaCredenciales(home)))).toEqual(["credentials.json"]);
  });

  it("con XDG_CONFIG_HOME absoluto guarda ahí y lo dice en la salida", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const xdg = await carpetaTemporal("xdg");
    const r = await ejecutarH1(["link", ID], dir, { home, env: { XDG_CONFIG_HOME: xdg }, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect(await existe(join(xdg, "kairos", "credentials.json"))).toBe(true);
    expect(r.stdout).toContain(join(xdg, "kairos", "credentials.json"));
  });
});

describe("N9, N14–N16: casos de seguridad de link", () => {
  it("N9: credentials.json es un symlink → salida 1, «no es un archivo normal»; kairos.json no cambia", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const ruta = await guardarCredenciales(home, {});
    const real = join(home, "otro.json");
    await writeFile(real, JSON.stringify({ version: 1, tokens: {} }), { mode: 0o600 });
    const { rm } = await import("node:fs/promises");
    await rm(ruta);
    await symlink(real, ruta);
    const antes = await readFile(join(dir, "kairos.json"), "utf8");
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("no es un archivo normal; Kairos no lo usa.");
    expect((await lstat(ruta)).isSymbolicLink()).toBe(true);
    expect(await readFile(real, "utf8")).toBe(JSON.stringify({ version: 1, tokens: {} }));
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(antes);
  });

  it("N14: TTY con Ctrl+C → salida 130; no se escribe nada", async () => {
    const dir = await proyecto({ version: 1 });
    const home = await homeTemporal();
    const antes = await readFile(join(dir, "kairos.json"), "utf8");
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTty(null) });
    expect(r.code).toBe(130);
    expect(await existe(rutaCredenciales(home))).toBe(false);
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(antes);
  });

  it("N15: ninguna salida de link contiene el token (éxito, token inválido parecido y TTY)", async () => {
    const parecido = "kbt_" + "S".repeat(50);
    for (const [stdin, salida] of [[stdinTexto(TOKEN), 0], [stdinTexto(parecido), 1], [stdinTty(TOKEN), 0]] as const) {
      const dir = await proyecto({ version: 1 });
      const home = await homeTemporal();
      const r = await ejecutarH1(["link", ID], dir, { home, stdin });
      expect(r.code).toBe(salida);
      for (const t of [TOKEN, parecido]) {
        expect(r.stdout).not.toContain(t);
        expect(r.stderr).not.toContain(t);
      }
    }
  });

  it("N16 (H1-1): kairos.json con server de otro origen y link sin --server → salida 1; nada se guarda", async () => {
    const dir = await proyecto({ version: 1, server: "https://otro.example/api" });
    const home = await homeTemporal();
    const antes = await readFile(join(dir, "kairos.json"), "utf8");
    const r = await ejecutarH1(["link", ID], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)).toContain(
      "Error: kairos.json apunta a «https://otro.example», pero el token es para «https://kairos-board.pages.dev». Usa --server <url> si ese es tu servidor. No se guardó nada.",
    );
    expect(await existe(rutaCredenciales(home))).toBe(false);
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(antes);
  });

  it("H1-1: con --server igual al server de kairos.json, link funciona y guarda la clave de ese origen", async () => {
    const dir = await proyecto({ version: 1, server: "https://otro.example/api" });
    const home = await homeTemporal();
    const r = await ejecutarH1(["link", ID, "--server", "https://otro.example/api"], dir, { home, stdin: stdinTexto(TOKEN) });
    expect(r.code, r.stderr).toBe(0);
    expect((await leerJson(rutaCredenciales(home))).tokens).toEqual({ [`https://otro.example#${ID}`]: TOKEN });
  });

  it("H1-6: credentials.json está en el .gitignore del repo", () => {
    const lineasGitignore = readFileSync(join(RAIZ_REPO, ".gitignore"), "utf8").split(/\r?\n/).map((l) => l.trim());
    expect(lineasGitignore.some((l) => l === "credentials.json" || l === "**/credentials.json")).toBe(true);
  });
});
