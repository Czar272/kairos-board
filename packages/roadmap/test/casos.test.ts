import { existsSync, readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRoadmap, summarizeProject, summarizeTrack } from "../src/index.js";

/** Casos públicos de conformidad: spec/casos/<caso>/ (ver spec/casos/README.md). */
const raiz = new URL("../../../spec/casos/", import.meta.url);

const casos = readdirSync(raiz, { withFileTypes: true })
  .filter((d) => d.isDirectory())
  .map((d) => d.name)
  .sort();

const leer = (ruta: string) => readFileSync(new URL(ruta, raiz), "utf8");

/** Conjunto ordenado de «archivo:línea» con al menos un aviso: el texto no es parte del contrato. */
function lineasConAviso(avisos: { file?: string; line: number }[]): string[] {
  return [...new Set(avisos.map((a) => `${a.file ?? "ROADMAP.md"}:${a.line}`))].sort();
}

describe("casos de conformidad de spec/casos", () => {
  it("hay al menos 12 casos", () => {
    expect(casos.length).toBeGreaterThanOrEqual(12);
  });

  it.each(casos)("%s", (caso) => {
    const esperado = JSON.parse(leer(`${caso}/esperado.json`));
    const opciones = { today: esperado.today, detail: esperado.detail };

    if (existsSync(new URL(`${caso}/pistas/`, raiz))) {
      const archivos = readdirSync(new URL(`${caso}/pistas/`, raiz))
        .filter((f) => f.endsWith(".md"))
        .sort()
        .map((f) => `pistas/${f}`);
      const leidos = archivos.map((file) => ({ file, parsed: parseRoadmap(leer(`${caso}/${file}`)) }));
      const tracks = leidos.map(({ file, parsed }) => summarizeTrack(parsed, { ...opciones, file }));
      const avisos = leidos.flatMap(({ file, parsed }) => parsed.warnings.map((w) => ({ file, line: w.line })));

      expect(tracks).toEqual(esperado.tracks);
      expect(summarizeProject(leidos[0]!.parsed.frontmatter.project!, tracks)).toEqual(esperado.project);
      expect(lineasConAviso(avisos)).toEqual(lineasConAviso(esperado.warnings));
      return;
    }

    const parsed = parseRoadmap(leer(`${caso}/ROADMAP.md`));
    expect(summarizeTrack(parsed, { ...opciones, file: "ROADMAP.md" })).toEqual(esperado.track);
    expect(lineasConAviso(parsed.warnings)).toEqual(lineasConAviso(esperado.warnings));
  });
});
