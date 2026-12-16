// Pruebas de config.ts (diseño cli-h0 §1.3, §1.4, §1.9 y casos C1–C20 de §5.3).
import { describe, expect, it } from "vitest";
import {
  CONFIG_FILE,
  ConfigError,
  DEFAULT_CONFIG,
  normalizeTrackPath,
  parseConfig,
  serializeConfig,
} from "../src/config.js";

function errorDeConfig(texto: string): ConfigError {
  let error: unknown = null;
  try {
    parseConfig(texto);
  } catch (e) {
    error = e;
  }
  expect(error, `parseConfig(${JSON.stringify(texto)}) debía lanzar ConfigError`).toBeInstanceOf(ConfigError);
  return error as ConfigError;
}

const conPistas = (tracks: unknown) => JSON.stringify({ version: 1, tracks });

describe("constantes", () => {
  it("el archivo se llama kairos.json y la configuración por defecto es la del diseño", () => {
    expect(CONFIG_FILE).toBe("kairos.json");
    expect(DEFAULT_CONFIG).toEqual({ version: 1, tracks: ["ROADMAP.md"], detail: "summary" });
  });
});

describe("parseConfig: casos válidos", () => {
  it("C1: solo version → pistas y detalle por defecto, sin notas", () => {
    expect(parseConfig('{"version":1}')).toEqual({
      config: { version: 1, tracks: ["ROADMAP.md"], detail: "summary" },
      notes: [],
    });
  });

  it("C2: normaliza ./ROADMAP.md", () => {
    expect(parseConfig(conPistas(["./ROADMAP.md"])).config.tracks).toEqual(["ROADMAP.md"]);
  });

  it("conserva el orden de las pistas y acepta detail full", () => {
    const { config } = parseConfig(JSON.stringify({ version: 1, tracks: ["web/ROADMAP.md", "api/ROADMAP.md"], detail: "full" }));
    expect(config).toEqual({ version: 1, tracks: ["web/ROADMAP.md", "api/ROADMAP.md"], detail: "full" });
  });

  it("acepta exactamente 20 pistas", () => {
    const veinte = Array.from({ length: 20 }, (_, i) => `p${i}/ROADMAP.md`);
    expect(parseConfig(conPistas(veinte)).config.tracks).toEqual(veinte);
  });

  it("acepta rutas con Unicode", () => {
    expect(parseConfig(conPistas(["docs/años/ROADMAP — ñandú.md"])).config.tracks).toEqual(["docs/años/ROADMAP — ñandú.md"]);
  });

  // C15 cambia en H1 (h1-api.md §5.2): project_id y server ahora se validan y forman parte de la configuración.
  it("C15 (H1): project_id y server válidos se aceptan, sin notas, y quedan en la configuración", () => {
    const r = parseConfig('{"version":1,"project_id":"p_abcdefghijklmnop","server":"https://x.example"}');
    expect(r.notes).toEqual([]);
    expect(r.config).toEqual({ ...DEFAULT_CONFIG, project_id: "p_abcdefghijklmnop", server: "https://x.example" });
  });

  it("C15 (H1): el caso viejo «project_id: p1» ahora es error por project_id", () => {
    const e = errorDeConfig('{"version":1,"project_id":"p1","server":"https://x"}');
    expect(e.message).toContain(
      "«project_id» en kairos.json no es válido: copia el id que muestra el tablero (p_ y 16 caracteres).",
    );
  });

  it("C16: clave desconocida → válida con una nota", () => {
    const r = parseConfig('{"version":1,"colour":"red"}');
    expect(r.config).toEqual(DEFAULT_CONFIG);
    expect(r.notes).toHaveLength(1);
    // §1.9: «Aviso: clave desconocida en kairos.json: «x». Se ignora.» (el prefijo lo pone quien imprime).
    expect(r.notes[0]).toMatch(/clave desconocida en kairos\.json: «colour»\. Se ignora\.$/i);
  });

  it("C19: BOM al inicio → se quita antes de JSON.parse", () => {
    expect(parseConfig('\uFEFF{"version":1}').config).toEqual(DEFAULT_CONFIG);
  });

  it("acepta CRLF y espacios", () => {
    expect(parseConfig('{\r\n  "version": 1,\r\n  "detail": "full"\r\n}\r\n').config.detail).toBe("full");
  });
});

describe("parseConfig: errores", () => {
  it("C3: ruta repetida después de normalizar", () => {
    expect(errorDeConfig(conPistas(["ROADMAP.md", "./ROADMAP.md"])).message).toContain(
      "la pista «ROADMAP.md» aparece más de una vez en kairos.json.",
    );
  });

  it("C4: ruta con ..", () => {
    expect(errorDeConfig(conPistas(["../otro/ROADMAP.md"])).message).toContain(
      "la ruta «../otro/ROADMAP.md» de kairos.json no es válida: debe ser relativa a la raíz del proyecto, con «/» y sin «..».",
    );
  });

  it.each([
    ["C5 absoluta", "/abs/ROADMAP.md"],
    ["C6 con barra invertida", "docs\\ROADMAP.md"],
    ["más de 300 caracteres", "a/".repeat(150) + "x.md"],
  ])("%s → ruta inválida", (_n, ruta) => {
    expect(errorDeConfig(conPistas([ruta])).message).toContain("no es válida");
  });

  it.each([
    ["C7 vacía", []],
    ["C8 21 rutas", Array.from({ length: 21 }, (_, i) => `p${i}/ROADMAP.md`)],
    ["no es lista", "ROADMAP.md"],
    ["null", null],
  ])("%s → «tracks» debe ser una lista de 1 a 20 rutas", (_n, tracks) => {
    expect(errorDeConfig(conPistas(tracks)).message).toContain("«tracks» en kairos.json debe ser una lista de 1 a 20 rutas.");
  });

  it.each([
    ["C9 cadena vacía", [""]],
    ["C9 número", [3]],
  ])("%s → ConfigError", (_n, tracks) => {
    errorDeConfig(conPistas(tracks));
  });

  it("C10: version 2", () => {
    expect(errorDeConfig('{"version":2}').message).toContain(
      "kairos.json tiene «version» 2; esta versión del CLI entiende la 1.",
    );
  });

  it("C11: sin version", () => {
    expect(errorDeConfig("{}").message).toContain("kairos.json tiene «version» sin valor; esta versión del CLI entiende la 1.");
  });

  it("version \"1\" como texto no es el número 1", () => {
    errorDeConfig('{"version":"1"}');
  });

  it("C12: detail distingue mayúsculas", () => {
    expect(errorDeConfig('{"version":1,"detail":"FULL"}').message).toContain(
      '«detail» en kairos.json debe ser "summary" o "full".',
    );
  });

  it("C13: clave token → error de secreto sin mostrar el valor", () => {
    const e = errorDeConfig('{"version":1,"token":"abc-valor-secreto"}');
    expect(e.message).toContain(
      "kairos.json tiene la clave «token». Los secretos no van en kairos.json porque se versiona; quítala.",
    );
    expect(e.message).not.toContain("abc-valor-secreto");
  });

  it.each(["apiKey", "api_key", "SECRET", "client_secret", "GitHubToken", "KEY"])(
    "C14: la clave «%s» se trata como secreto",
    (clave) => {
      const e = errorDeConfig(JSON.stringify({ version: 1, [clave]: "valor-que-no-debe-salir" }));
      expect(e.message).toContain(`la clave «${clave}»`);
      expect(e.message).not.toContain("valor-que-no-debe-salir");
    },
  );

  it("project_id contiene «id» pero no es secreto (excepción explícita)", () => {
    // H1 (§5.2): el valor tiene que cumplir ^p_[a-z2-7]{16}$; antes era «abc».
    expect(parseConfig('{"version":1,"project_id":"p_abcdefghijklmnop"}').notes).toEqual([]);
  });

  it.each(["[]", "null", '"x"', "1"])("C17: %s no es un objeto", (texto) => {
    expect(errorDeConfig(texto).message).toContain("kairos.json debe ser un objeto JSON.");
  });

  it.each(["{version:1}", "", "{\"version\":1,}"])("C18: %j no es JSON", (texto) => {
    expect(errorDeConfig(texto).message).toMatch(/^(Error: )?kairos\.json no es JSON válido \(línea \d+, columna \d+\)\.$/);
  });
});

describe("serializeConfig", () => {
  it("C20: forma exacta, con salto de línea final", () => {
    expect(serializeConfig(DEFAULT_CONFIG)).toBe(
      '{\n  "version": 1,\n  "tracks": [\n    "ROADMAP.md"\n  ],\n  "detail": "summary"\n}\n',
    );
  });

  it("orden version, tracks, detail aunque el objeto venga en otro orden", () => {
    const desordenado = { detail: "full", tracks: ["a.md", "b.md"], version: 1 } as const;
    const texto = serializeConfig(desordenado as unknown as typeof DEFAULT_CONFIG);
    expect(Object.keys(JSON.parse(texto))).toEqual(["version", "tracks", "detail"]);
  });

  it("ida y vuelta: parseConfig(serializeConfig(c)) devuelve c", () => {
    const c = { version: 1 as const, tracks: ["web/ROADMAP.md", "api/ROADMAP.md"], detail: "full" as const };
    expect(parseConfig(serializeConfig(c))).toEqual({ config: c, notes: [] });
  });
});

describe("normalizeTrackPath (§1.3 y $defs/path del schema)", () => {
  it.each([
    ["ROADMAP.md", "ROADMAP.md"],
    ["./ROADMAP.md", "ROADMAP.md"],
    ["docs/./ROADMAP.md", "docs/ROADMAP.md"],
    ["docs//ROADMAP.md", "docs/ROADMAP.md"],
    ["docs/años/ROADMAP.md", "docs/años/ROADMAP.md"],
    ["a/".repeat(148) + "x.md", "a/".repeat(148) + "x.md"], // 296 + 4 = 300 caracteres: el máximo
  ])("%j → %j", (entrada, salida) => {
    expect(normalizeTrackPath(entrada)).toBe(salida);
  });

  it.each([
    ["vacía", ""],
    ["absoluta", "/abs/ROADMAP.md"],
    ["con barra invertida", "docs\\ROADMAP.md"],
    ["sube", "../ROADMAP.md"],
    ["sube al final", "docs/.."],
    // El patrón del schema rechaza cualquier «..», aunque no sea un segmento.
    ["«..» dentro de un nombre", "notas..md"],
    ["301 caracteres", "a/".repeat(148) + "xy.md"],
  ])("%s → null", (_n, entrada) => {
    expect(normalizeTrackPath(entrada)).toBeNull();
  });

  it("lo que devuelve siempre cumple el patrón $defs/path del schema", () => {
    const patron = /^(?!\/)(?!.*\.\.)[^\\]+$/;
    for (const p of ["./a.md", "docs/../ROADMAP.md", "a/./b/../c.md", "./././x.md", "ñ/ü.md"]) {
      const n = normalizeTrackPath(p);
      if (n !== null) {
        expect(n).toMatch(patron);
        expect(n.length).toBeLessThanOrEqual(300);
      }
    }
  });
});
