// W2 (cli-h0-seguridad-impl.md, pendientes antes de npm): `cwdSeguro` compara contra el realpath de cada
// candidata (carpeta personal, temporal y la de Node). Si ninguna queda fuera de la raíz, en Windows usa
// `process.env.SystemRoot` en lugar de la raíz del disco.
//
// Interfaz elegida por las pruebas (para poder simular Windows en macOS y Linux):
//   export function cwdSeguro(root: string, entorno?: EntornoCwd): string
//   interface EntornoCwd {
//     platform?: NodeJS.Platform;          // por defecto process.platform
//     env?: NodeJS.ProcessEnv;             // por defecto process.env (de aquí sale SystemRoot)
//     candidates?: string[];               // por defecto [homedir(), tmpdir(), dirname(process.execPath)]
//     realpath?: (ruta: string) => string; // por defecto fs.realpathSync.native; si lanza, la candidata se descarta
//   }
// gitInvocation sigue llamándola sin entorno.
import { mkdirSync, realpathSync, symlinkSync } from "node:fs";
import { realpath } from "node:fs/promises";
import { homedir } from "node:os";
import { join, parse, resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import * as io from "../src/io.js";
import { carpetaTemporal, limpiarTemporales } from "./ayuda.js";

afterEach(limpiarTemporales);

interface EntornoCwd {
  platform?: NodeJS.Platform;
  env?: NodeJS.ProcessEnv;
  candidates?: string[];
  realpath?: (ruta: string) => string;
}

function cwdSeguro(root: string, entorno?: EntornoCwd): string {
  const fn = (io as unknown as { cwdSeguro?: (root: string, entorno?: EntornoCwd) => string }).cwdSeguro;
  expect(typeof fn, "io.ts debe exportar cwdSeguro(root, entorno?) para simular la plataforma").toBe("function");
  return fn!(root, entorno);
}

/** realpath simulado: una tabla de enlaces; lo que no está en la tabla se resuelve a sí mismo. */
const realpathDe =
  (tabla: Record<string, string>, inexistentes: string[] = []) =>
  (ruta: string): string => {
    if (inexistentes.includes(ruta)) throw Object.assign(new Error(`ENOENT: ${ruta}`), { code: "ENOENT" });
    return tabla[ruta] ?? ruta;
  };

const RAIZ = "/proyectos/demo";

describe("W2: cada candidata se compara por su realpath", () => {
  it("una candidata que es un enlace a una carpeta dentro de la raíz se descarta", () => {
    // /home/demo parece estar fuera, pero su realpath es /proyectos/demo/casa: dentro de la raíz.
    const cwd = cwdSeguro(RAIZ, {
      platform: "linux",
      env: {},
      candidates: ["/home/demo", "/var/tmp"],
      realpath: realpathDe({ "/home/demo": "/proyectos/demo/casa" }),
    });
    expect(cwd).toBe("/var/tmp");
  });

  it("una candidata cuyo realpath falla (no existe) se descarta", () => {
    const cwd = cwdSeguro(RAIZ, {
      platform: "linux",
      env: {},
      candidates: ["/no/existe", "/var/tmp"],
      realpath: realpathDe({}, ["/no/existe"]),
    });
    expect(cwd).toBe("/var/tmp");
  });

  it("una candidata fuera de la raíz se usa por su realpath", () => {
    const cwd = cwdSeguro(RAIZ, {
      platform: "linux",
      env: {},
      candidates: ["/enlace-a-tmp"],
      realpath: realpathDe({ "/enlace-a-tmp": "/private/tmp" }),
    });
    // cwdSeguro devuelve siempre el realpath de la candidata elegida.
    expect(cwd).toBe("/private/tmp");
  });

  it.skipIf(process.platform === "win32")("con enlaces reales en disco: el enlace que apunta dentro de la raíz se descarta", async () => {
    const base = await realpath(await carpetaTemporal());
    const root = join(base, "repo");
    const fuera = join(base, "fuera");
    mkdirSync(join(root, "casa"), { recursive: true });
    mkdirSync(fuera);
    const enlace = join(base, "enlace-casa");
    symlinkSync(join(root, "casa"), enlace);
    const cwd = cwdSeguro(root, { candidates: [enlace, fuera] });
    expect(realpathSync(cwd)).toBe(fuera);
  });
});

describe("W2: si ninguna candidata queda fuera de la raíz", () => {
  const todasDentro = {
    candidates: ["/proyectos/demo/a", "/proyectos/demo/b"],
    realpath: realpathDe({}),
  };

  it("en Windows (simulado) usa SystemRoot", () => {
    const cwd = cwdSeguro(RAIZ, { ...todasDentro, platform: "win32", env: { SystemRoot: "C:\\Windows" } });
    expect(cwd).toBe("C:\\Windows");
  });

  it("en Windows (simulado) sin SystemRoot vuelve a la raíz del disco", () => {
    const cwd = cwdSeguro(RAIZ, { ...todasDentro, platform: "win32", env: {} });
    expect(cwd).toBe(parse(resolve(RAIZ)).root);
  });

  it("en Windows (simulado) con SystemRoot vacío vuelve a la raíz del disco", () => {
    const cwd = cwdSeguro(RAIZ, { ...todasDentro, platform: "win32", env: { SystemRoot: "" } });
    expect(cwd).toBe(parse(resolve(RAIZ)).root);
  });

  it("fuera de Windows ignora SystemRoot y usa la raíz del disco", () => {
    for (const platform of ["linux", "darwin"] as const) {
      const cwd = cwdSeguro(RAIZ, { ...todasDentro, platform, env: { SystemRoot: "C:\\Windows" } });
      expect(cwd, platform).toBe(parse(resolve(RAIZ)).root);
    }
  });
});

describe("W2: sin entorno se comporta como antes", () => {
  it("isInside trata una subcarpeta llamada «..algo» como dentro de la raíz", () => {
    const root = resolve("/tmp/kairos-raiz");
    expect(io.isInside(root, join(root, "..algo"))).toBe(true);
    expect(io.isInside(root, join(root, "..", "otra"))).toBe(false);
  });

  it("gitInvocation sigue usando un cwd fuera de la raíz", () => {
    const root = join(homedir(), "..", "..", "no-existe-kairos", "demo");
    const inv = io.gitInvocation(root, ["rev-parse", "HEAD"], {});
    expect(inv.options.cwd).toBe(cwdSeguro(root));
    expect(io.isInside(root, String(inv.options.cwd))).toBe(false);
    expect(inv.args.slice(0, 2)).toEqual(["-C", root]);
  });

  // Solo en Windows real: con la raíz del disco como raíz, home, temp y Node quedan dentro.
  it.skipIf(process.platform !== "win32")("en Windows real, con la raíz del disco como raíz usa SystemRoot", () => {
    const disco = parse(homedir()).root;
    const cwd = cwdSeguro(disco);
    expect(process.env.SystemRoot).toBeTruthy();
    expect(cwd.toLowerCase()).toBe(process.env.SystemRoot!.toLowerCase());
  });
});
