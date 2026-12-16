// Integración de `kairos init` en carpetas temporales reales (diseño cli-h0 §1.5, §1.6 y casos I1–I14 de §5.6;
// cli-h0-seguridad.md §3: lectura segura también para --track y symlink roto).
import { lstat, mkdir, readFile, readlink, stat, symlink, chmod } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { roadmapTemplate } from "../src/template.js";
import {
  EJEMPLO_ROADMAP,
  carpetaTemporal,
  ejecutar,
  escribir,
  existe,
  limpiarTemporales,
  lineas,
  listar,
  validarConSchema,
} from "./ayuda.js";

const KAIROS_JSON_POR_DEFECTO = '{\n  "version": 1,\n  "tracks": [\n    "ROADMAP.md"\n  ],\n  "detail": "summary"\n}\n';

afterEach(limpiarTemporales);

describe("kairos init", () => {
  it("I1: carpeta vacía → crea la plantilla y kairos.json, con el texto de §1.5", async () => {
    const dir = await carpetaTemporal("mi-proyecto");
    const r = await ejecutar(["init"], dir);
    expect(r.code).toBe(0);
    expect(r.stderr).toBe("");
    expect(await listar(dir)).toEqual(["ROADMAP.md", "kairos.json"]);
    expect(await readFile(join(dir, "ROADMAP.md"), "utf8")).toBe(roadmapTemplate("mi-proyecto", "2026-12-16"));
    const roadmap = await readFile(join(dir, "ROADMAP.md"), "utf8");
    expect(roadmap).toContain("proyecto: mi-proyecto\n");
    expect(roadmap).toContain("actualizado: 2026-12-16\n");
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(KAIROS_JSON_POR_DEFECTO);
    expect(r.stdout).toBe(
      [
        "Creado: ROADMAP.md",
        "Creado: kairos.json",
        "",
        "mi-proyecto: 0 % · 2 hitos · detalle summary",
        "",
        "Siguientes pasos:",
        "  1. Edita ROADMAP.md: tu meta, tus hitos y tus tareas.",
        "  2. Revisa el avance con «kairos status».",
        "  3. Mira exactamente lo que se enviaría con «kairos status --dry-run».",
        "  4. Versiona kairos.json; no contiene secretos.",
        "",
      ].join("\n"),
    );
  });

  it("--project da el nombre de la plantilla, sin espacios a los lados", async () => {
    const dir = await carpetaTemporal("mi-proyecto");
    const r = await ejecutar(["init", "--project", "  Año ñandú  "], dir);
    expect(r.code).toBe(0);
    expect(await readFile(join(dir, "ROADMAP.md"), "utf8")).toBe(roadmapTemplate("Año ñandú", "2026-12-16"));
    expect(lineas(r.stdout)).toContain("Año ñandú: 0 % · 2 hitos · detalle summary");
  });

  it("I2: ya existe kairos.json → salida 1 y ningún archivo cambia", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "kairos.json": '{"version":1}' });
    const antes = await stat(join(dir, "kairos.json"));
    await new Promise((r) => setTimeout(r, 20));
    const r = await ejecutar(["init"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toBe(
      "Error: ya existe kairos.json en esta carpeta; Kairos ya está iniciado. Edítalo para cambiar las pistas o el detalle.\n",
    );
    expect(await listar(dir)).toEqual(["kairos.json"]);
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe('{"version":1}');
    expect((await stat(join(dir, "kairos.json"))).mtimeMs).toBe(antes.mtimeMs);
  });

  it("I3: ROADMAP.md ya existe → no lo toca, crea kairos.json y dice «Registrado»", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": EJEMPLO_ROADMAP });
    const antes = await stat(join(dir, "ROADMAP.md"));
    const r = await ejecutar(["init"], dir);
    expect(r.code).toBe(0);
    expect(await readFile(join(dir, "ROADMAP.md"), "utf8")).toBe(EJEMPLO_ROADMAP);
    expect((await stat(join(dir, "ROADMAP.md"))).mtimeMs).toBe(antes.mtimeMs);
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(KAIROS_JSON_POR_DEFECTO);
    const ls = lineas(r.stdout);
    expect(ls[0]).toBe("Registrado: ROADMAP.md (ya existía, no se modificó)");
    expect(ls[1]).toBe("Creado: kairos.json");
    expect(ls).toContain("Mi proyecto: 17 % · 2 hitos · detalle summary");
    expect(r.stdout).not.toContain("Edita ROADMAP.md");
  });

  it("I4: ROADMAP.md ya existe y se pasa --project → aviso de que se ignora", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "ROADMAP.md": EJEMPLO_ROADMAP });
    const r = await ejecutar(["init", "--project", "X"], dir);
    expect(r.code).toBe(0);
    expect(r.stderr).toContain(
      "Aviso: se ignora --project porque los ROADMAP ya existen; el nombre sale de su «proyecto:».\n",
    );
    expect(await readFile(join(dir, "ROADMAP.md"), "utf8")).toBe(EJEMPLO_ROADMAP);
    expect(lineas(r.stdout)).toContain("Mi proyecto: 17 % · 2 hitos · detalle summary");
  });

  it("I5: --project con # → salida 2, nada creado", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--project", "C# tools"], dir);
    expect(r.code).toBe(2);
    expect(lineas(r.stderr)[0]).toBe(
      "Error: el nombre del proyecto no puede llevar «#»: en el frontmatter empieza un comentario. Usa --project <nombre>.",
    );
    expect(await listar(dir)).toEqual([]);
  });

  it("I6: --project solo con espacios → salida 2, nombre vacío, nada creado", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--project", "   "], dir);
    expect(r.code).toBe(2);
    expect(lineas(r.stderr)[0]).toBe("Error: el nombre del proyecto está vacío; usa --project <nombre>.");
    expect(await listar(dir)).toEqual([]);
  });

  it("I7: carpeta llamada C# sin --project → salida 1, nada creado", async () => {
    const dir = await carpetaTemporal("C#");
    const r = await ejecutar(["init"], dir);
    expect(r.code).toBe(1);
    expect(lineas(r.stderr)[0]).toBe(
      "Error: el nombre del proyecto no puede llevar «#»: en el frontmatter empieza un comentario. Usa --project <nombre>.",
    );
    expect(await listar(dir)).toEqual([]);
  });

  it("carpeta C# con --project válido → funciona", async () => {
    const dir = await carpetaTemporal("C#");
    const r = await ejecutar(["init", "--project", "Herramientas"], dir);
    expect(r.code).toBe(0);
    expect(await listar(dir)).toEqual(["ROADMAP.md", "kairos.json"]);
  });

  it("I8: --track que no existe → salida 1, nada creado", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--track", "docs/ROADMAP.md"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(
      "Error: no existe «docs/ROADMAP.md». init solo crea ROADMAP.md; usa --track con archivos que ya existen.\n",
    );
    expect(await listar(dir)).toEqual([]);
  });

  it("--track con ruta inválida (..) → falla y no crea nada", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "../fuera.md": EJEMPLO_ROADMAP });
    const r = await ejecutar(["init", "--track", "../fuera.md"], dir);
    expect(r.code).not.toBe(0);
    expect(r.stderr.startsWith("Error: ")).toBe(true);
    expect(await listar(dir)).toEqual([]);
  });

  it("--track repetido tras normalizar → falla y no crea nada", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "a/ROADMAP.md": EJEMPLO_ROADMAP });
    const r = await ejecutar(["init", "--track", "a/ROADMAP.md", "--track", "./a/ROADMAP.md"], dir);
    expect(r.code).not.toBe(0);
    expect(await listar(dir)).toEqual(["a"]);
  });

  it("I9: dos --track con distinto proyecto → salida 1 con el mensaje de mismatch, nada creado", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, {
      "a/ROADMAP.md": "---\nproyecto: Uno\n---\n## H0 — x\n- [ ] t\n",
      "b/ROADMAP.md": "---\nproyecto: Dos\n---\n## H0 — y\n- [ ] t\n",
    });
    const r = await ejecutar(["init", "--track", "a/ROADMAP.md", "--track", "b/ROADMAP.md"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(
      [
        "Error: las pistas no son del mismo proyecto:",
        "  a/ROADMAP.md → «Uno»",
        "  b/ROADMAP.md → «Dos»",
        "Usa el mismo «proyecto:» en el frontmatter de todas las pistas.",
      ].join("\n"),
    );
    expect(await listar(dir)).toEqual(["a", "b"]);
  });

  it("I10: dos --track válidos → kairos.json con ese orden y sin ROADMAP.md en la raíz", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, {
      "b/ROADMAP.md": "---\nproyecto: A\npista: b\n---\n## H0 — y\n- [ ] t\n",
      "a/ROADMAP.md": "---\nproyecto: A\npista: a\n---\n## H0 — x\n- [x] t\n",
    });
    const r = await ejecutar(["init", "--track", "b/ROADMAP.md", "--track", "./a/ROADMAP.md"], dir);
    expect(r.code).toBe(0);
    expect(JSON.parse(await readFile(join(dir, "kairos.json"), "utf8"))).toEqual({
      version: 1,
      tracks: ["b/ROADMAP.md", "a/ROADMAP.md"],
      detail: "summary",
    });
    expect(await existe(join(dir, "ROADMAP.md"))).toBe(false);
    const ls = lineas(r.stdout);
    expect(ls.slice(0, 3)).toEqual([
      "Registrado: b/ROADMAP.md (ya existía, no se modificó)",
      "Registrado: a/ROADMAP.md (ya existía, no se modificó)",
      "Creado: kairos.json",
    ]);
    // 1 de 2 casillas → 50 %; 2 hitos en total.
    expect(ls).toContain("A: 50 % · 2 hitos · detalle summary");
  });

  it("I11: --detail full → kairos.json con detail full", async () => {
    const dir = await carpetaTemporal();
    const r = await ejecutar(["init", "--detail", "full"], dir);
    expect(r.code).toBe(0);
    expect(await readFile(join(dir, "kairos.json"), "utf8")).toBe(KAIROS_JSON_POR_DEFECTO.replace('"summary"', '"full"'));
    expect(lineas(r.stdout)).toContain("mi-proyecto: 0 % · 2 hitos · detalle full");
  });

  it("I12: subcarpeta de un proyecto con kairos.json arriba → aviso del ancestro y proyecto nuevo", async () => {
    const padre = await carpetaTemporal("padre");
    await escribir(padre, { "kairos.json": '{"version":1}', "ROADMAP.md": EJEMPLO_ROADMAP });
    const hijo = join(padre, "hijo");
    await mkdir(hijo);
    const r = await ejecutar(["init"], hijo);
    expect(r.code).toBe(0);
    expect(r.stderr).toMatch(/^Aviso: ya hay un kairos\.json en .+; esta carpeta será un proyecto aparte\.$/m);
    expect(await listar(hijo)).toEqual(["ROADMAP.md", "kairos.json"]);
    expect(await readFile(join(hijo, "ROADMAP.md"), "utf8")).toBe(roadmapTemplate("hijo", "2026-12-16"));
  });

  it("I13: después de I1, status --dry-run sale con 0 y el JSON valida con el schema", async () => {
    const dir = await carpetaTemporal();
    expect((await ejecutar(["init"], dir)).code).toBe(0);
    const r = await ejecutar(["status", "--dry-run"], dir);
    expect(r.code).toBe(0);
    const v = await validarConSchema(JSON.parse(r.stdout));
    expect(v.errores).toBeNull();
  });

  it("I14: carpeta sin permiso de escritura → salida 1 y error de escritura", async () => {
    if (process.getuid?.() === 0) return; // root escribe igual; la prueba no aplica.
    const dir = await carpetaTemporal();
    await chmod(dir, 0o555);
    try {
      const r = await ejecutar(["init"], dir);
      expect(r.code).toBe(1);
      expect(r.stderr).toMatch(/^Error: no se pudo escribir «ROADMAP\.md»: .+/);
      expect(await listar(dir)).toEqual([]);
    } finally {
      await chmod(dir, 0o755);
    }
  });

  it("init no sube buscando la raíz: trabaja en la carpeta actual", async () => {
    const padre = await carpetaTemporal("padre");
    await escribir(padre, { "kairos.json": '{"version":1}' });
    const hijo = join(padre, "src");
    await mkdir(hijo);
    const r = await ejecutar(["init"], hijo);
    expect(r.code).toBe(0);
    expect(await existe(join(hijo, "kairos.json"))).toBe(true);
    expect(await readFile(join(padre, "kairos.json"), "utf8")).toBe('{"version":1}');
  });
});

describe("kairos init: lectura segura (seguridad §3)", () => {
  it("--track que es un symlink fuera de la raíz → salida 1, «apunta fuera del proyecto», nada creado", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "../fuera.md": EJEMPLO_ROADMAP });
    await symlink("../fuera.md", join(dir, "plan.md"));
    const r = await ejecutar(["init", "--track", "plan.md"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain(
      "Error: «plan.md» apunta fuera del proyecto; Kairos solo lee archivos dentro de la raíz.",
    );
    expect(await listar(dir)).toEqual(["plan.md"]);
  });

  it("ROADMAP.md es un symlink roto → falla, no escribe a través del enlace", async () => {
    const dir = await carpetaTemporal();
    await symlink("../no-existe.md", join(dir, "ROADMAP.md"));
    const r = await ejecutar(["init"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr.startsWith("Error: ")).toBe(true);
    expect((await lstat(join(dir, "ROADMAP.md"))).isSymbolicLink()).toBe(true);
    expect(await readlink(join(dir, "ROADMAP.md"))).toBe("../no-existe.md");
    expect(await existe(join(dir, "..", "no-existe.md"))).toBe(false);
    expect(await existe(join(dir, "kairos.json"))).toBe(false);
  });

  it("--track de más de 1 MiB → salida 1, nada creado", async () => {
    const dir = await carpetaTemporal();
    await escribir(dir, { "grande.md": "## H0 — x\n" + "a".repeat(1024 * 1024) });
    const r = await ejecutar(["init", "--track", "grande.md"], dir);
    expect(r.code).toBe(1);
    expect(r.stderr).toContain("Error: «grande.md» pesa más de 1 MiB.");
    expect(await existe(join(dir, "kairos.json"))).toBe(false);
  });
});
