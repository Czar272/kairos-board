// Pruebas de args.ts (diseño cli-h0 §1.1, §1.2, §1.9 y casos A1–A11 de §5.1).
import { readFileSync } from "node:fs";
import { readdir } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { parseCommand, UsageError } from "../src/args.js";
import { AQUI, GENERADO_ESPERADO, LINEA_AYUDA, carpetaTemporal, ejecutar, escribir, limpiarTemporales, lineas } from "./ayuda.js";

const VERSION_CLI: string = JSON.parse(readFileSync(join(AQUI, "..", "package.json"), "utf8")).version;

function errorDeUso(argv: string[]): UsageError {
  let error: unknown = null;
  try {
    parseCommand(argv);
  } catch (e) {
    error = e;
  }
  expect(error, `parseCommand(${JSON.stringify(argv)}) debía lanzar UsageError`).toBeInstanceOf(UsageError);
  return error as UsageError;
}

describe("parseCommand: comandos válidos", () => {
  it("sin argumentos pide la ayuda (A1)", () => {
    expect(parseCommand([])).toEqual({ kind: "help" });
  });

  it("--help y -h piden la ayuda", () => {
    expect(parseCommand(["--help"])).toEqual({ kind: "help" });
    expect(parseCommand(["-h"])).toEqual({ kind: "help" });
  });

  it("--version y -v piden la versión", () => {
    expect(parseCommand(["--version"])).toEqual({ kind: "version" });
    expect(parseCommand(["-v"])).toEqual({ kind: "version" });
  });

  it("status sin opciones: dryRun falso, sin detail ni today", () => {
    const c = parseCommand(["status"]);
    expect(c).toEqual({ kind: "status", dryRun: false });
  });

  it("status con todas sus opciones, en cualquier orden (A11)", () => {
    expect(parseCommand(["status", "--today", "2026-01-01", "--dry-run", "--detail", "full"])).toEqual({
      kind: "status",
      dryRun: true,
      detail: "full",
      today: "2026-01-01",
    });
  });

  it("--today acepta el 29 de febrero de un año bisiesto", () => {
    expect(parseCommand(["status", "--today", "2028-02-29"])).toMatchObject({ today: "2028-02-29" });
  });

  it("init sin opciones: tracks vacío", () => {
    expect(parseCommand(["init"])).toEqual({ kind: "init", tracks: [] });
  });

  it("init con --project, --detail y --track repetido conserva el orden de las pistas", () => {
    expect(
      parseCommand(["init", "--project", "Año ñandú", "--detail", "full", "--track", "b/ROADMAP.md", "--track", "a/ROADMAP.md"]),
    ).toEqual({ kind: "init", project: "Año ñandú", detail: "full", tracks: ["b/ROADMAP.md", "a/ROADMAP.md"] });
  });
});

describe("parseCommand: errores de uso (salida 2)", () => {
  it("comando desconocido (A3)", () => {
    expect(errorDeUso(["foo"]).message).toContain("comando desconocido «foo».");
  });

  it("opción desconocida (A4)", () => {
    expect(errorDeUso(["status", "--bar"]).message).toContain("opción desconocida «--bar».");
  });

  it("opción sin valor (A5)", () => {
    expect(errorDeUso(["status", "--detail"]).message).toContain("la opción «--detail» necesita un valor.");
    expect(errorDeUso(["init", "--project"]).message).toContain("la opción «--project» necesita un valor.");
    expect(errorDeUso(["status", "--today"]).message).toContain("la opción «--today» necesita un valor.");
  });

  it("--detail fuera de summary|full (A6), incluido FULL en mayúsculas", () => {
    expect(errorDeUso(["status", "--detail", "medium"]).message).toContain("--detail debe ser «summary» o «full».");
    expect(errorDeUso(["status", "--detail", "FULL"]).message).toContain("--detail debe ser «summary» o «full».");
    expect(errorDeUso(["init", "--detail", "medium"]).message).toContain("--detail debe ser «summary» o «full».");
  });

  it.each([
    ["2027-02-30", "30 de febrero"],
    ["2026-02-29", "29 de febrero de un año no bisiesto"],
    ["2100-02-29", "2100 no es bisiesto"],
    ["2026-13-01", "mes 13"],
    ["2026-1-01", "sin cero a la izquierda"],
    ["16/12/2026", "otro formato"],
    ["hoy", "texto"],
  ])("--today %s es inválido: %s (A7)", (fecha) => {
    expect(errorDeUso(["status", "--today", fecha]).message).toContain("--today debe ser una fecha AAAA-MM-DD válida.");
  });

  it("opción de otro comando: init --dry-run (A8), status --project, status --track, init --today", () => {
    expect(errorDeUso(["init", "--dry-run"]).message).toContain("opción desconocida «--dry-run».");
    expect(errorDeUso(["status", "--project", "x"]).message).toContain("opción desconocida «--project».");
    expect(errorDeUso(["status", "--track", "x.md"]).message).toContain("opción desconocida «--track».");
    expect(errorDeUso(["init", "--today", "2026-12-16"]).message).toContain("opción desconocida «--today».");
  });

  it("posicional de más (A9)", () => {
    expect(errorDeUso(["status", "extra"]).message).toContain("argumento inesperado «extra».");
    expect(errorDeUso(["init", "otra"]).message).toContain("argumento inesperado «otra».");
  });

  it("opción sin comando (A10)", () => {
    errorDeUso(["--dry-run"]);
  });
});

describe("main: ayuda, versión y errores de uso", () => {
  afterEach(limpiarTemporales);

  it("kairos sin argumentos imprime la ayuda en stdout y sale con 0 (A1)", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar([], dir);
    expect(r.code).toBe(0);
    expect(r.stdout).toContain("init");
    expect(r.stdout).toContain("status");
    expect(r.stderr).toBe("");
  });

  it("--help y -h imprimen la misma ayuda que sin argumentos", async () => {
    const dir = await carpetaTemporal();
    const base = await ejecutar([], dir);
    expect(await ejecutar(["--help"], dir)).toEqual(base);
    expect(await ejecutar(["-h"], dir)).toEqual(base);
  });

  it("--version imprime «kairos-board <versión de package.json>» (A2)", async () => {
    const dir = await carpetaTemporal();
    for (const op of ["--version", "-v"]) {
      const r = await ejecutar([op], dir);
      expect(r.code).toBe(0);
      expect(r.stdout.trim()).toBe(`kairos-board ${VERSION_CLI}`);
    }
  });

  it.each([
    [["foo"], "Error: comando desconocido «foo»."],
    [["status", "--bar"], "Error: opción desconocida «--bar»."],
    [["status", "--detail"], "Error: la opción «--detail» necesita un valor."],
    [["status", "--detail", "medium"], "Error: --detail debe ser «summary» o «full»."],
    [["status", "--today", "2027-02-30"], "Error: --today debe ser una fecha AAAA-MM-DD válida."],
    [["init", "--dry-run"], "Error: opción desconocida «--dry-run»."],
    [["status", "extra"], "Error: argumento inesperado «extra»."],
  ])("%j sale con 2, el error en stderr y la línea de ayuda al final", async (argv, mensaje) => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(argv as string[], dir);
    expect(r.code).toBe(2);
    expect(r.stdout).toBe("");
    const ls = lineas(r.stderr);
    expect(ls[0]).toBe(mensaje);
    expect(ls.at(-1)).toBe(LINEA_AYUDA);
  });

  it("kairos --dry-run sale con 2 (A10)", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["--dry-run"], dir);
    expect(r.code).toBe(2);
    expect(r.stderr.startsWith("Error: ")).toBe(true);
    expect(lineas(r.stderr).at(-1)).toBe(LINEA_AYUDA);
  });

  it("un error de uso no toca el disco: init --detail medium no crea nada", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--detail", "medium"], dir);
    expect(r.code).toBe(2);
    expect(await readdir(dir)).toEqual([]);
  });

  it("--today cambia today pero no generated_at (A11)", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": "## H0 — Base\n- [ ] Tarea\n" });
    const r = await ejecutar(["status", "--today", "2026-01-01", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const s = JSON.parse(r.stdout);
    expect(s.today).toBe("2026-01-01");
    expect(s.generated_at).toBe(GENERADO_ESPERADO);
  });
});
