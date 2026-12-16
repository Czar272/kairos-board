import { Ajv2020 } from "ajv/dist/2020.js";
import formatosModulo from "ajv-formats";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseRoadmap, summarizeTrack } from "../src/index.js";

/**
 * Dos discrepancias entre el lector y spec/roadmap-v1.md:
 * 1. §2.1: un valor de `estado` o `alcance` fuera de la tabla toma el valor por defecto y avisa,
 *    también cuando el valor coincide con un nombre de Object.prototype.
 * 2. §2.4: `[externo]` se busca en el texto de la casilla; si una etiqueta de peso lo parte,
 *    no hay `[externo]` y el texto limpio solo pierde la etiqueta de peso.
 */

const lines = (...l: string[]) => l.join("\n");
const track = (text: string) =>
  summarizeTrack(parseRoadmap(text), { file: "ROADMAP.md", today: "2027-03-15", detail: "full" });
const lineasAviso = (text: string) => [...new Set(parseRoadmap(text).warnings.map((w) => w.line))].sort((a, b) => a - b);

const schema = JSON.parse(readFileSync(new URL("../../../spec/snapshot-v1.schema.json", import.meta.url), "utf8"));
// ajv-formats es CommonJS: según la resolución, el import por defecto es la función o el módulo entero.
type Plugin = (ajv: Ajv2020) => unknown;
const addFormats: Plugin =
  (formatosModulo as unknown as { default?: Plugin }).default ?? (formatosModulo as unknown as Plugin);
const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);
ajv.addSchema(schema);
const validarPista = ajv.getSchema(`${schema.$id}#/$defs/track`)!;

const heredados = ["toString", "constructor", "valueOf", "hasOwnProperty", "__proto__", "isPrototypeOf", "__defineGetter__"];

describe("frontmatter con valores que son nombres de Object.prototype (§2.1)", () => {
  it.each(heredados)("estado: %s → «active» (texto, no función) con aviso en la línea 2", (valor) => {
    const texto = lines("---", `estado: ${valor}`, "---");
    const p = parseRoadmap(texto);
    expect(typeof p.frontmatter.status).toBe("string");
    expect(p.frontmatter.status).toBe("active");
    expect(lineasAviso(texto)).toEqual([2]);
  });

  it.each(heredados)("alcance: %s → «draft» (texto, no función) con aviso en la línea 2", (valor) => {
    const texto = lines("---", `alcance: ${valor}`, "---");
    const p = parseRoadmap(texto);
    expect(typeof p.frontmatter.scope).toBe("string");
    expect(p.frontmatter.scope).toBe("draft");
    expect(lineasAviso(texto)).toEqual([2]);
  });

  it("estado y alcance heredados a la vez: un aviso en cada línea (2 y 3)", () => {
    const texto = lines("---", "estado: toString", "alcance: hasOwnProperty", "---", "## H0", "- [ ] t");
    const p = parseRoadmap(texto);
    expect(p.frontmatter.status).toBe("active");
    expect(p.frontmatter.scope).toBe("draft");
    expect(lineasAviso(texto)).toEqual([2, 3]);
  });

  it("un valor heredado con comentario se trata igual: «estado: constructor # x» → active con aviso", () => {
    const texto = lines("---", "estado: constructor # x", "---");
    expect(parseRoadmap(texto).frontmatter.status).toBe("active");
    expect(lineasAviso(texto)).toEqual([2]);
  });

  it("los valores válidos siguen funcionando tras un valor heredado repetido: vale el último", () => {
    // estado aparece dos veces: vale la última (pausado), solo avisa la repetida (línea 3)
    const texto = lines("---", "estado: valueOf", "estado: pausado", "---");
    expect(parseRoadmap(texto).frontmatter.status).toBe("paused");
    expect(lineasAviso(texto)).toEqual([3]);
  });

  it("claves desconocidas con nombres de Object.prototype se ignoran sin aviso", () => {
    // «constructor», «__proto__» y «toString» no coinciden con ninguna clave de la tabla salvo mayúsculas
    const texto = lines("---", "constructor: pausado", "__proto__: definido", "toString: x", "---");
    const p = parseRoadmap(texto);
    expect(p.frontmatter.status).toBe("active");
    expect(p.frontmatter.scope).toBe("draft");
    expect(lineasAviso(texto)).toEqual([]);
  });

  it("proyecto y pista son texto libre: «__proto__» y «constructor» se conservan como nombres", () => {
    const p = parseRoadmap(lines("---", "proyecto: __proto__", "pista: constructor", "---"));
    expect(p.frontmatter.project).toBe("__proto__");
    expect(p.frontmatter.track).toBe("constructor");
    expect(p.warnings).toEqual([]);
  });

  it.each(heredados)("la pista con estado/alcance «%s» es serializable y cumple #/$defs/track", (valor) => {
    const t = track(lines("---", `estado: ${valor}`, `alcance: ${valor}`, "---", "## H0 — Base", "- [ ] t"));
    // Una función en status o scope desaparece en JSON.stringify: la ida y vuelta debe ser idéntica
    expect(JSON.parse(JSON.stringify(t))).toEqual(t);
    expect(t.status).toBe("active");
    expect(t.scope).toBe("draft");
    const ok = validarPista(JSON.parse(JSON.stringify(t)));
    expect(validarPista.errors ?? []).toEqual([]);
    expect(ok).toBe(true);
  });
});

describe("texto limpio y [externo] partido por una etiqueta de peso (§2.4)", () => {
  it("«[exter(peso 2)no] d»: peso 2, no externa, texto «[externo] d»", () => {
    // El texto original no contiene «[externo]» → external false.
    // Se quita solo «(peso 2)»: «[exter» + «no] d» = «[externo] d»; no hay espacios que reducir.
    const p = parseRoadmap(lines("## H0", "- [ ] [exter(peso 2)no] d"));
    expect(p.milestones[0]!.tasks).toEqual([{ text: "[externo] d", done: false, weight: 2, external: false }]);
    expect(p.warnings).toEqual([]);
  });

  it("la casilla no aparece en external_pending y es la siguiente tarea con texto «[externo] d»", () => {
    const t = track(lines("## H0 — Base", "- [ ] [exter(peso 2)no] d"));
    expect(t.external_pending).toEqual([]);
    expect(t.next).toEqual({ milestone: "H0 — Base", task: "[externo] d", waiting_on: [], meanwhile: null });
  });

  it("en mayúsculas: «[EXTER(peso 0,5)NO]  final» → no externa, texto «[EXTERNO] final»", () => {
    // Quitar «(peso 0,5)» deja «[EXTERNO]  final»; los dos espacios se reducen a uno
    const p = parseRoadmap(lines("## H0", "- [x] [EXTER(peso 0,5)NO]  final"));
    expect(p.milestones[0]!.tasks[0]).toEqual({ text: "[EXTERNO] final", done: true, weight: 0.5, external: false });
  });

  it("control: «[externo] (peso 2) d» sí es externa y su texto limpio es «d»", () => {
    const p = parseRoadmap(lines("## H0", "- [ ] [externo] (peso 2) d"));
    expect(p.milestones[0]!.tasks[0]).toEqual({ text: "d", done: false, weight: 2, external: true });
  });
});
