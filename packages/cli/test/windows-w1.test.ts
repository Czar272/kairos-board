// W1 (cli-h0-seguridad-impl.md, pendientes antes de npm): la comparación dev:ino usa `stat(..., { bigint: true })`
// y `fh.stat({ bigint: true })`. En NTFS el `ino` pasa de 2^53: como número, dos inodos distintos pueden dar el
// mismo double y parecer el mismo archivo.
//
// Se simula NTFS en macOS y Linux: `stat`, `lstat` y el `stat` del FileHandle devuelven los datos reales salvo el
// `ino`, que sale de una tabla. Con `{ bigint: true }` el ino es el bigint exacto; sin la opción, el número que
// daría Node (redondeado). 2^60 + 1 y 2^60 + 2 son el mismo double (a esa altura los doubles van de 256 en 256).
import { realpath } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const INO_A = 2n ** 60n + 1n; // 1152921504606846977
const INO_B = 2n ** 60n + 2n; // 1152921504606846978

/** Ino simulado por ruta real: el de la ruta revisada (`stat`/`lstat`) y el del descriptor (`fh.stat`). */
const simulados = new Map<string, { ruta: bigint; descriptor: bigint }>();

function conIno<T extends object>(st: T, ino: bigint, bigint: boolean): T {
  const copia = Object.create(Object.getPrototypeOf(st)) as T;
  Object.assign(copia, st);
  (copia as { ino: unknown }).ino = bigint ? ino : Number(ino);
  return copia;
}

vi.mock("node:fs/promises", async (importOriginal) => {
  const real = await importOriginal<typeof import("node:fs/promises")>();
  const esBigint = (o: unknown) => typeof o === "object" && o !== null && (o as { bigint?: boolean }).bigint === true;
  const envolverStat =
    (fn: (p: string, o?: unknown) => Promise<object>) =>
    async (p: string, o?: unknown) => {
      const st = await fn(p, o);
      const sim = simulados.get(String(p));
      return sim ? conIno(st, sim.ruta, esBigint(o)) : st;
    };
  const open = async (p: string, ...resto: unknown[]) => {
    const fh = await (real.open as (...a: unknown[]) => Promise<import("node:fs/promises").FileHandle>)(p, ...resto);
    const sim = simulados.get(String(p));
    if (!sim) return fh;
    const statOriginal = fh.stat.bind(fh) as (o?: unknown) => Promise<object>;
    return new Proxy(fh, {
      get(obj, k) {
        if (k === "stat") return async (o?: unknown) => conIno(await statOriginal(o), sim.descriptor, esBigint(o));
        const v = Reflect.get(obj, k, obj);
        return typeof v === "function" ? v.bind(obj) : v;
      },
    });
  };
  const mod = {
    ...real,
    stat: envolverStat(real.stat as never),
    lstat: envolverStat(real.lstat as never),
    open,
  };
  return { ...mod, default: mod };
});

const { readFileInRoot, readRegularFile, readTracks, TrackReadError } = await import("../src/io.js");
const { carpetaTemporal, escribir, limpiarTemporales } = await import("./ayuda.js");

afterEach(async () => {
  simulados.clear();
  await limpiarTemporales();
});

async function raizCon(archivos: Record<string, string>): Promise<string> {
  const dir = await realpath(await carpetaTemporal());
  await escribir(dir, archivos);
  return dir;
}

describe("W1: dev:ino con bigint en readFileInRoot", () => {
  it("si el ino del descriptor difiere del revisado solo por encima de 2^53, no es el mismo archivo", async () => {
    expect(Number(INO_A)).toBe(Number(INO_B)); // premisa de la simulación
    const root = await raizCon({ "ROADMAP.md": "## H0\n- [ ] t\n" });
    simulados.set(join(root, "ROADMAP.md"), { ruta: INO_A, descriptor: INO_B });
    const r = await readFileInRoot(root, root, "ROADMAP.md");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.problem.kind).toBe("not-file");
  });

  it("con el mismo ino grande en ruta y descriptor se lee bien", async () => {
    const root = await raizCon({ "ROADMAP.md": "## H0\n- [ ] t\n" });
    simulados.set(join(root, "ROADMAP.md"), { ruta: INO_A, descriptor: INO_A });
    const r = await readFileInRoot(root, root, "ROADMAP.md");
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.bytes.toString("utf8")).toBe("## H0\n- [ ] t\n");
  });

  it("dos archivos distintos con inos 2^60+1 y 2^60+2 tienen id distinto", async () => {
    const root = await raizCon({ "a.md": "## H0\n- [ ] a\n", "b.md": "## H0\n- [ ] b\n" });
    simulados.set(join(root, "a.md"), { ruta: INO_A, descriptor: INO_A });
    simulados.set(join(root, "b.md"), { ruta: INO_B, descriptor: INO_B });
    const a = await readFileInRoot(root, root, "a.md");
    const b = await readFileInRoot(root, root, "b.md");
    expect(a.ok && b.ok).toBe(true);
    if (a.ok && b.ok) expect(a.id).not.toBe(b.id);
  });

  it("readTracks no confunde esos dos archivos con uno solo", async () => {
    const root = await raizCon({ "a.md": "## H0\n- [ ] a\n", "b.md": "## H0\n- [ ] b\n" });
    simulados.set(join(root, "a.md"), { ruta: INO_A, descriptor: INO_A });
    simulados.set(join(root, "b.md"), { ruta: INO_B, descriptor: INO_B });
    let error: unknown = null;
    let leidas: { file: string }[] = [];
    try {
      leidas = await readTracks(root, ["a.md", "b.md"]);
    } catch (e) {
      error = e;
    }
    expect(error instanceof TrackReadError ? `TrackReadError: ${(error as Error).message}` : error).toBeNull();
    expect(leidas.map((l) => l.file)).toEqual(["a.md", "b.md"]);
  });

  it("dos rutas al mismo archivo (mismo ino grande) siguen detectándose como iguales", async () => {
    const root = await raizCon({ "a.md": "## H0\n- [ ] a\n", "b.md": "## H0\n- [ ] b\n" });
    // Se simula que a.md y b.md son el mismo inodo (como un enlace duro).
    simulados.set(join(root, "a.md"), { ruta: INO_A, descriptor: INO_A });
    simulados.set(join(root, "b.md"), { ruta: INO_A, descriptor: INO_A });
    await expect(readTracks(root, ["a.md", "b.md"])).rejects.toBeInstanceOf(TrackReadError);
  });
});

describe("W1: dev:ino con bigint en readRegularFile", () => {
  it("si el ino del descriptor difiere del de lstat solo por encima de 2^53, da not-file", async () => {
    const root = await raizCon({ "kairos.json": '{"version":1}\n' });
    const ruta = join(root, "kairos.json");
    simulados.set(ruta, { ruta: INO_A, descriptor: INO_B });
    const r = await readRegularFile(ruta, 1024);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toBe("not-file");
  });

  it("con el mismo ino grande se lee bien", async () => {
    const root = await raizCon({ "kairos.json": '{"version":1}\n' });
    const ruta = join(root, "kairos.json");
    simulados.set(ruta, { ruta: INO_A, descriptor: INO_A });
    const r = await readRegularFile(ruta, 1024);
    expect(r.ok).toBe(true);
  });
});
