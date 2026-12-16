#!/usr/bin/env node
// Genera el validador precompilado de kairos.snapshot/v1 (diseño h1-api.md §4.9, caso S35).
//
// - Mismo motor y opciones que scripts/validar-spec.mjs y las pruebas del CLI: Ajv2020 en modo estricto con
//   ajv-formats completo; aquí con allErrors: false (§4.8: un solo detalle).
// - standaloneCode produce JS sin `new Function` ni `eval`, que Workers no permite.
// - esbuild empaqueta los `require` de runtime de Ajv (ucs2length y los formatos date y date-time) en el mismo
//   archivo: el resultado es un módulo ESM autocontenido, sin dependencias en tiempo de ejecución.
//
// Uso:
//   node scripts/compilar-schema.mjs           escribe src/generated/validate-snapshot.{js,d.ts}
//   node scripts/compilar-schema.mjs --check   sale con 1 si los archivos versionados no coinciden (CI)

import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import standaloneCode from "ajv/dist/standalone/index.js";
import { build } from "esbuild";

const api = join(dirname(fileURLToPath(import.meta.url)), "..");
const rutaSchema = join(api, "..", "..", "spec", "snapshot-v1.schema.json");
const salida = join(api, "src", "generated");
const rutaJs = join(salida, "validate-snapshot.js");
const rutaDts = join(salida, "validate-snapshot.d.ts");

const schema = JSON.parse(readFileSync(rutaSchema, "utf8"));
const ajv = new Ajv2020({ strict: true, allErrors: false, code: { source: true, esm: true } });
addFormats(ajv);
const fuente = standaloneCode(ajv, ajv.compile(schema));

const empaquetado = await build({
  stdin: { contents: fuente, resolveDir: api, sourcefile: "validate-snapshot.standalone.js", loader: "js" },
  bundle: true,
  write: false,
  format: "esm",
  platform: "neutral",
  target: "es2022",
  legalComments: "inline",
  logLevel: "silent",
});

const cabecera =
  "// ARCHIVO GENERADO por scripts/compilar-schema.mjs desde spec/snapshot-v1.schema.json. No lo edites a mano.\n" +
  "// Incluye código de ajv y ajv-formats (licencia MIT).\n" +
  "/* eslint-disable */\n// @ts-nocheck\n";
const js = cabecera + empaquetado.outputFiles[0].text;

if (js.includes("new Function") || /\beval\s*\(/.test(js)) {
  console.error("El validador generado contiene new Function o eval; no se puede usar en Workers.");
  process.exit(1);
}

const dts = `// ARCHIVO GENERADO por scripts/compilar-schema.mjs. No lo edites a mano.
export interface AjvError {
  instancePath: string;
  schemaPath: string;
  keyword: string;
  params: Record<string, unknown>;
  message?: string;
}
export interface ValidateFunction {
  (data: unknown): boolean;
  errors?: AjvError[] | null;
}
export declare const validate: ValidateFunction;
export default validate;
`;

if (process.argv.includes("--check")) {
  const distintos = [
    [rutaJs, js],
    [rutaDts, dts],
  ].filter(([ruta, texto]) => !existsSync(ruta) || readFileSync(ruta, "utf8") !== texto);
  for (const [ruta] of distintos) console.error(`✗ ${relative(api, ruta)} no coincide con el schema; corre «pnpm gen:schema».`);
  process.exit(distintos.length > 0 ? 1 : 0);
}

mkdirSync(salida, { recursive: true });
writeFileSync(rutaJs, js);
writeFileSync(rutaDts, dts);
console.log(`✓ ${relative(api, rutaJs)} (${js.length} caracteres)`);
