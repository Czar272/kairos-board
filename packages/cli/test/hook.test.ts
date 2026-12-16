// kairos hook install | uninstall con repos git reales en carpetas temporales (diseño h1-api.md §5.6 y casos
// G1–G23 de §9.6; h1-api-seguridad.md H1-3/G24 y «los rev-parse nuevos usan el GitRunner de H0»).
// Cada repo tiene un HOME vacío para que el core.hooksPath global del usuario no influya.
import { spawnSync } from "node:child_process";
import { chmod, lstat, mkdir, readFile, stat, symlink, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AQUI, existe, lineas, limpiarTemporales } from "./ayuda.js";
import {
  ID,
  ORIGEN,
  SIMPLE,
  TOKEN,
  bloque,
  ejecutarH1,
  git,
  gitReal,
  guardarCredenciales,
  puertoCerrado,
  repo,
} from "./ayuda-h1.js";

afterEach(limpiarTemporales);

const POSIX = process.platform !== "win32";
const SIN_TOKEN = "Aviso: no hay token para este proyecto en esta máquina; el hook no enviará nada hasta que uses «kairos link».";

/** Repo con un proyecto vinculado en `sub` (por defecto, la raíz). */
async function repoConProyecto(sub = ".", config: Record<string, unknown> = { version: 1, project_id: ID }) {
  const r = await repo();
  const dirProyecto = sub === "." ? r.dir : join(r.dir, sub);
  await mkdir(dirProyecto, { recursive: true });
  await writeFile(join(dirProyecto, "kairos.json"), JSON.stringify(config) + "\n");
  await writeFile(join(dirProyecto, "ROADMAP.md"), SIMPLE);
  return { ...r, proyecto: dirProyecto, hook: join(r.dir, ".git", "hooks", "post-commit") };
}

async function hook(accion: "install" | "uninstall", cwd: string, home: string) {
  return ejecutarH1(["hook", accion], cwd, { home, git: gitReal(home) });
}

const modo = async (ruta: string) => (await stat(ruta)).mode & 0o777;

describe("G1–G7: instalar en .git/hooks/post-commit", () => {
  it("G1: repo sin post-commit, proyecto en la raíz y vinculado → archivo = #!/bin/sh + bloque; ejecutable", async () => {
    const r = await repoConProyecto();
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\n" + bloque(["."]));
    if (POSIX) expect((await modo(r.hook)) & 0o111).toBe(0o111);
    expect(res.stdout).toBe(
      `Hook instalado en .git/hooks/post-commit. Cada commit enviará el avance de «${ID}» sin bloquear el commit. Quítalo con «kairos hook uninstall».\n`,
    );
    // Sin token en esta máquina: instala igual, con aviso (§5.6).
    expect(lineas(res.stderr)).toContain(SIN_TOKEN);
  });

  it("con token en esta máquina no hay aviso", async () => {
    const r = await repoConProyecto();
    await guardarCredenciales(r.home, { [`${ORIGEN}#${ID}`]: TOKEN });
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(0);
    expect(res.stderr).not.toContain("no hay token");
  });

  it("G2: install dos veces → la segunda dice «ya estaba instalado» y el archivo es idéntico", async () => {
    const r = await repoConProyecto();
    await hook("install", r.proyecto, r.home);
    const antes = await readFile(r.hook);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(0);
    expect(res.stdout).toBe("El hook ya estaba instalado para este proyecto.\n");
    expect((await readFile(r.hook)).equals(antes)).toBe(true);
  });

  it("G3: post-commit existente «#!/bin/sh\\necho hola\\n» (0755) → contenido intacto y bloque al final tras una línea vacía", async () => {
    const r = await repoConProyecto();
    await writeFile(r.hook, "#!/bin/sh\necho hola\n", { mode: 0o755 });
    await chmod(r.hook, 0o755);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\necho hola\n\n" + bloque(["."]));
    expect(res.stdout).toBe("Hook agregado al post-commit existente; tu contenido no se tocó.\n");
    if (POSIX) expect(await modo(r.hook)).toBe(0o755);
  });

  it("G4: existente sin \\n final → se agrega \\n antes de la línea vacía y del bloque", async () => {
    const r = await repoConProyecto();
    await writeFile(r.hook, "#!/bin/sh\necho hola", { mode: 0o755 });
    await chmod(r.hook, 0o755);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\necho hola\n\n" + bloque(["."]));
  });

  it("G5: existente #!/usr/bin/env python3 → salida 1, «no es un script de sh»; el archivo no cambia", async () => {
    const r = await repoConProyecto();
    const original = "#!/usr/bin/env python3\nprint('hola')\n";
    await writeFile(r.hook, original, { mode: 0o755 });
    await chmod(r.hook, 0o755);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain("no es un script de sh; agrega a mano: kairos push --hook");
    expect(await readFile(r.hook, "utf8")).toBe(original);
  });

  it.runIf(POSIX)("G6: existente con modo 0644 → salida 1, «no es ejecutable»; el modo no cambia", async () => {
    const r = await repoConProyecto();
    await writeFile(r.hook, "#!/bin/sh\necho hola\n");
    await chmod(r.hook, 0o644);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain("existe pero no es ejecutable (git lo ignora)");
    expect(await modo(r.hook)).toBe(0o644);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\necho hola\n");
  });

  it("G7: post-commit es un symlink → salida 1; ni el enlace ni su destino cambian", async () => {
    const r = await repoConProyecto();
    const destino = join(r.dir, "mi-hook.sh");
    await writeFile(destino, "#!/bin/sh\necho hola\n", { mode: 0o755 });
    await symlink(destino, r.hook);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain("es un enlace simbólico; Kairos no lo modifica.");
    expect((await lstat(r.hook)).isSymbolicLink()).toBe(true);
    expect(await readFile(destino, "utf8")).toBe("#!/bin/sh\necho hola\n");
  });

  it("G19: existente con una línea «exit 0» → instala, con el aviso de exit", async () => {
    const r = await repoConProyecto();
    await writeFile(r.hook, "#!/bin/sh\necho hola\nexit 0\n", { mode: 0o755 });
    await chmod(r.hook, 0o755);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(0);
    expect(lineas(res.stderr)).toContain(
      "Aviso: tu post-commit tiene «exit»; si se ejecuta antes del bloque de Kairos, el avance no se enviará.",
    );
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\necho hola\nexit 0\n\n" + bloque(["."]));
  });
});

describe("G8, G9, G24: hooks fuera de .git (core.hooksPath)", () => {
  it("G8: core.hooksPath .husky/_ → salida 1, «fuera de .git»; nada escrito", async () => {
    const r = await repoConProyecto();
    git(["config", "core.hooksPath", ".husky/_"], r.dir, r.home);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain("(core.hooksPath), fuera de .git; Kairos no instala hooks ahí.");
    expect(res.stderr).toContain("kairos push --hook");
    expect(await existe(join(r.dir, ".husky"))).toBe(false);
    expect(await existe(r.hook)).toBe(false);
  });

  it("G24 (H1-3): core.hooksPath .githooks → salida 1 y nada escrito", async () => {
    const r = await repoConProyecto();
    git(["config", "core.hooksPath", ".githooks"], r.dir, r.home);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(await existe(join(r.dir, ".githooks"))).toBe(false);
    expect(await existe(r.hook)).toBe(false);
  });

  it("H1-3: core.hooksPath .git/hooks-otros (dentro de .git pero no es hooks) → salida 1", async () => {
    const r = await repoConProyecto();
    git(["config", "core.hooksPath", ".git/hooks-otros"], r.dir, r.home);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(await existe(join(r.dir, ".git", "hooks-otros", "post-commit"))).toBe(false);
  });

  it("G9: core.hooksPath global en ~/hooks (HOME temporal) → salida 1", async () => {
    const r = await repoConProyecto();
    await writeFile(join(r.home, ".gitconfig"), "[core]\n\thooksPath = ~/hooks\n");
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain("fuera de .git");
    expect(await existe(join(r.home, "hooks", "post-commit"))).toBe(false);
  });
});

describe("G10–G13, G23: dir del proyecto y precondiciones", () => {
  it("G10: proyecto en apps/web → la línea lleva --dir 'apps/web'", async () => {
    const r = await repoConProyecto("apps/web");
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\n" + bloque(["apps/web"]));
  });

  it("G10b: install desde una subcarpeta del proyecto usa la raíz del proyecto (dir = .)", async () => {
    const r = await repoConProyecto();
    await mkdir(join(r.dir, "src", "lib"), { recursive: true });
    const res = await hook("install", join(r.dir, "src", "lib"), r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\n" + bloque(["."]));
  });

  it("G11: dos proyectos (. y apps/web) → un solo bloque con las dos líneas, en orden", async () => {
    const r = await repoConProyecto("apps/web");
    await writeFile(join(r.dir, "kairos.json"), JSON.stringify({ version: 1, project_id: "p_cccccccccccccccc" }));
    await writeFile(join(r.dir, "ROADMAP.md"), SIMPLE);
    expect((await hook("install", r.proyecto, r.home)).code).toBe(0);
    const res = await hook("install", r.dir, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\n" + bloque([".", "apps/web"]));
  });

  it("G12: sin project_id → salida 1 y nada escrito", async () => {
    const r = await repoConProyecto(".", { version: 1 });
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(lineas(res.stderr)).toContain("Error: este proyecto no está vinculado; usa «kairos link <id>» antes de instalar el hook.");
    expect(await existe(r.hook)).toBe(false);
  });

  it("G13: carpeta sin git → salida 1, «no está en un repo git» (install y uninstall)", async () => {
    const r = await repoConProyecto();
    const { carpetaTemporal } = await import("./ayuda.js");
    const fuera = await carpetaTemporal("sin-git");
    await writeFile(join(fuera, "kairos.json"), JSON.stringify({ version: 1, project_id: ID }));
    await writeFile(join(fuera, "ROADMAP.md"), SIMPLE);
    const msg = "Error: esta carpeta no está en un repo git; el hook necesita git. Usa «kairos push» a mano o desde tu CI.";
    for (const accion of ["install", "uninstall"] as const) {
      const res = await hook(accion, fuera, r.home);
      expect(res.code, accion).toBe(1);
      expect(lineas(res.stderr)).toContain(msg);
    }
  });

  it("G23: ruta del proyecto con ' → salida 1, «no puede citar»; nada escrito", async () => {
    const r = await repoConProyecto("it's");
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(lineas(res.stderr)).toContain("Error: la ruta del proyecto tiene caracteres que el hook no puede citar.");
    expect(await existe(r.hook)).toBe(false);
  });

  it("G23b: ruta del proyecto con \\ → salida 1, «no puede citar»", async () => {
    const r = await repoConProyecto("a\\b");
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code).toBe(1);
    expect(res.stderr).toContain("no puede citar");
  });
});

describe("G14–G18: bloque mal formado y uninstall", () => {
  it("G14: bloque con inicio y sin fin → salida 1, «está incompleto» (install y uninstall); el archivo no cambia", async () => {
    const r = await repoConProyecto();
    const roto = "#!/bin/sh\n# >>> kairos-board >>>\nkairos push --hook || true\n";
    await writeFile(r.hook, roto, { mode: 0o755 });
    await chmod(r.hook, 0o755);
    for (const accion of ["install", "uninstall"] as const) {
      const res = await hook(accion, r.proyecto, r.home);
      expect(res.code, accion).toBe(1);
      expect(res.stderr).toContain("está incompleto; corrígelo o bórralo a mano.");
      expect(await readFile(r.hook, "utf8")).toBe(roto);
    }
  });

  it("G15: uninstall tras G1 → se borra el archivo", async () => {
    const r = await repoConProyecto();
    await hook("install", r.proyecto, r.home);
    const res = await hook("uninstall", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await existe(r.hook)).toBe(false);
    expect(res.stdout).toContain("se borró porque solo tenía el bloque de Kairos.");
  });

  it("G16: uninstall tras G3 → queda #!/bin/sh\\necho hola\\n exacto", async () => {
    const r = await repoConProyecto();
    await writeFile(r.hook, "#!/bin/sh\necho hola\n", { mode: 0o755 });
    await chmod(r.hook, 0o755);
    await hook("install", r.proyecto, r.home);
    const res = await hook("uninstall", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\necho hola\n");
    expect(res.stdout).toMatch(/^Hook de Kairos quitado de .+\.\n$/);
    if (POSIX) expect(await modo(r.hook)).toBe(0o755);
  });

  it("G17: uninstall en G11 desde apps/web → queda el bloque solo con la línea de .", async () => {
    const r = await repoConProyecto("apps/web");
    await writeFile(join(r.dir, "kairos.json"), JSON.stringify({ version: 1, project_id: "p_cccccccccccccccc" }));
    await writeFile(join(r.dir, "ROADMAP.md"), SIMPLE);
    await hook("install", r.proyecto, r.home);
    await hook("install", r.dir, r.home);
    const res = await hook("uninstall", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\n" + bloque(["."]));
  });

  it("G18: uninstall sin bloque → salida 0, «No hay hook de Kairos…»", async () => {
    const r = await repoConProyecto();
    await writeFile(r.hook, "#!/bin/sh\necho hola\n", { mode: 0o755 });
    const res = await hook("uninstall", r.proyecto, r.home);
    expect(res.code).toBe(0);
    expect(res.stdout).toBe("No hay hook de Kairos para este proyecto en este repo.\n");
    expect(await readFile(r.hook, "utf8")).toBe("#!/bin/sh\necho hola\n");
  });

  it("uninstall sin post-commit → salida 0, «No hay hook de Kairos…»", async () => {
    const r = await repoConProyecto();
    const res = await hook("uninstall", r.proyecto, r.home);
    expect(res.code).toBe(0);
    expect(res.stdout).toBe("No hay hook de Kairos para este proyecto en este repo.\n");
  });
});

describe("G20–G22: commits reales y solo rev-parse", () => {
  const CLI = join(AQUI, "..", "dist", "cli.js");

  async function binKairos(home: string): Promise<string> {
    const bin = join(home, "bin");
    await mkdir(bin, { recursive: true });
    const script = join(bin, "kairos");
    await writeFile(script, `#!/bin/sh\nexec "${process.execPath}" "${CLI}" "$@"\n`, { mode: 0o755 });
    await chmod(script, 0o755);
    return bin;
  }

  function commit(dir: string, env: Record<string, string>) {
    spawnSync("git", ["add", "-A"], { cwd: dir, env, encoding: "utf8" });
    return spawnSync("git", ["commit", "-m", "cambio"], { cwd: dir, env, encoding: "utf8" });
  }

  const entornoCommit = (home: string, path: string) => ({
    PATH: path,
    HOME: home,
    GIT_CONFIG_NOSYSTEM: "1",
    GIT_AUTHOR_NAME: "Demo",
    GIT_AUTHOR_EMAIL: "demo@ejemplo.invalid",
    GIT_COMMITTER_NAME: "Demo",
    GIT_COMMITTER_EMAIL: "demo@ejemplo.invalid",
  });

  it.runIf(POSIX)("G20: commit real con el hook, kairos en el PATH y el servidor apagado → commit hecho, salida 0 y aviso", async () => {
    const puerto = await puertoCerrado();
    const server = `http://127.0.0.1:${puerto}/api`;
    const r = await repoConProyecto(".", { version: 1, project_id: ID, server });
    await guardarCredenciales(r.home, { [`http://127.0.0.1:${puerto}#${ID}`]: TOKEN });
    expect((await hook("install", r.proyecto, r.home)).code).toBe(0);
    const bin = await binKairos(r.home);
    const res = commit(r.dir, entornoCommit(r.home, `${bin}:${process.env["PATH"] ?? "/usr/bin:/bin"}`));
    expect(res.status, res.stderr).toBe(0);
    expect(git(["rev-parse", "--verify", "HEAD"], r.dir, r.home).trim()).toMatch(/^[0-9a-f]{40}$/);
    const avisos = lineas(res.stderr).filter((l) => l.startsWith("Aviso: kairos no envió el avance:"));
    expect(avisos, res.stderr).toHaveLength(1);
  });

  it.runIf(POSIX)("G21: commit real con PATH sin kairos → el commit termina; aviso «no se encontró «kairos» en el PATH»", async () => {
    const r = await repoConProyecto();
    expect((await hook("install", r.proyecto, r.home)).code).toBe(0);
    const res = commit(r.dir, entornoCommit(r.home, "/usr/bin:/bin"));
    expect(res.status, res.stderr).toBe(0);
    expect(res.stderr).toContain("Aviso: no se encontró «kairos» en el PATH; el avance no se envió.");
  });

  it("G22: core.fsmonitor que crea un archivo y install → ese archivo no existe (solo rev-parse)", async () => {
    const r = await repoConProyecto();
    const marca = join(r.home, "marca-fsmonitor");
    git(["config", "core.fsmonitor", `touch "${marca}"`], r.dir, r.home);
    const res = await hook("install", r.proyecto, r.home);
    expect(res.code, res.stderr).toBe(0);
    expect(await existe(marca)).toBe(false);
    // Control: un comando que sí lee el índice ejecuta el fsmonitor.
    git(["status", "--porcelain"], r.dir, r.home);
    expect(await existe(marca)).toBe(true);
  });

  it("los git que corre hook install pasan por el GitRunner de H0 y son solo rev-parse", async () => {
    const r = await repoConProyecto();
    const llamadas: string[][] = [];
    const real = gitReal(r.home);
    const res = await ejecutarH1(["hook", "install"], r.proyecto, {
      home: r.home,
      git: async (args, cwd) => {
        llamadas.push(args);
        return real(args, cwd);
      },
    });
    expect(res.code, res.stderr).toBe(0);
    expect(llamadas.length).toBeGreaterThan(0);
    for (const a of llamadas) expect(a[0]).toBe("rev-parse");
  });
});
