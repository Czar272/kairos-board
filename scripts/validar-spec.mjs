#!/usr/bin/env node
// Valida los ejemplos públicos del contrato contra spec/snapshot-v1.schema.json.
//
// - spec/ejemplos/*.json: cada archivo debe ser un snapshot kairos.snapshot/v1 completo.
// - spec/casos/*/esperado.json: casos de conformidad con pistas sueltas. Se valida
//   cada pista (`track` o cada elemento de `tracks`) contra #/$defs/track.
//   Si la carpeta no existe, o un caso aún no tiene esperado.json, no falla.
//
// Sale con código 1 si algún archivo no cumple el schema o no es JSON válido.

import { readFileSync, readdirSync, existsSync, statSync } from "node:fs";
import { join, relative, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const dirSpec = join(raiz, "spec");
const rutaSchema = join(dirSpec, "snapshot-v1.schema.json");

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);

const schema = JSON.parse(readFileSync(rutaSchema, "utf8"));
ajv.addSchema(schema);
const validarSnapshot = ajv.getSchema(schema.$id);
const validarPista = ajv.getSchema(`${schema.$id}#/$defs/track`);
if (!validarSnapshot || !validarPista) {
  console.error("No se pudo compilar el schema o encontrar #/$defs/track.");
  process.exit(1);
}

let errores = 0;
let validados = 0;
const rel = (p) => relative(raiz, p);

function leerJson(ruta) {
  try {
    return JSON.parse(readFileSync(ruta, "utf8"));
  } catch (e) {
    console.error(`✗ ${rel(ruta)}: JSON inválido (${e.message})`);
    errores++;
    return undefined;
  }
}

function informar(etiqueta, validar, dato) {
  validados++;
  if (validar(dato)) {
    console.log(`✓ ${etiqueta}`);
    return;
  }
  errores++;
  console.error(`✗ ${etiqueta}`);
  for (const err of validar.errors ?? []) {
    console.error(`    ${err.instancePath || "/"} ${err.message}${err.params ? " " + JSON.stringify(err.params) : ""}`);
  }
}

// 1. Snapshots completos de ejemplo.
const dirEjemplos = join(dirSpec, "ejemplos");
const ejemplos = existsSync(dirEjemplos)
  ? readdirSync(dirEjemplos).filter((f) => f.endsWith(".json")).sort()
  : [];
if (ejemplos.length === 0) {
  console.error("✗ spec/ejemplos/ no tiene archivos .json que validar.");
  errores++;
}
for (const f of ejemplos) {
  const ruta = join(dirEjemplos, f);
  const dato = leerJson(ruta);
  if (dato !== undefined) informar(rel(ruta), validarSnapshot, dato);
}

// 2. Casos de conformidad (opcional mientras se construyen).
const dirCasos = join(dirSpec, "casos");
if (!existsSync(dirCasos)) {
  console.log("· spec/casos/ no existe; se omite.");
} else {
  const casos = readdirSync(dirCasos)
    .filter((d) => statSync(join(dirCasos, d)).isDirectory())
    .sort();
  let sinEsperado = 0;
  for (const caso of casos) {
    const ruta = join(dirCasos, caso, "esperado.json");
    if (!existsSync(ruta)) {
      sinEsperado++;
      continue;
    }
    const dato = leerJson(ruta);
    if (dato === undefined) continue;
    const pistas = [];
    if (dato && typeof dato === "object" && !Array.isArray(dato)) {
      if ("track" in dato) pistas.push(["track", dato.track]);
      if (Array.isArray(dato.tracks)) dato.tracks.forEach((t, i) => pistas.push([`tracks[${i}]`, t]));
      else if ("tracks" in dato) {
        console.error(`✗ ${rel(ruta)}: "tracks" debe ser un arreglo.`);
        errores++;
      }
    }
    if (pistas.length === 0) {
      // Puede ser un caso que espera un error o advertencias, sin pistas.
      console.log(`· ${rel(ruta)}: sin "track" ni "tracks"; no hay pistas que validar.`);
      continue;
    }
    for (const [donde, pista] of pistas) informar(`${rel(ruta)} → ${donde}`, validarPista, pista);
  }
  if (sinEsperado > 0) console.log(`· ${sinEsperado} caso(s) en spec/casos/ aún sin esperado.json; se omiten.`);
}

console.log(`\n${validados} validación(es), ${errores} error(es).`);
process.exit(errores > 0 ? 1 : 0);
