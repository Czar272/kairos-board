# Casos de conformidad de ROADMAP v1

Casos para comprobar que un lector, escrito en cualquier lenguaje, cumple [`roadmap-v1.md`](../roadmap-v1.md). Los resultados esperados se calcularon a mano a partir del spec, no ejecutando ningún lector. Todos los datos son inventados.

## Estructura

Cada caso es una carpeta con un prefijo numérico que fija el orden (`01-avance-y-redondeo`, `02-…`):

```
NN-nombre/
  ROADMAP.md      archivo de entrada
  esperado.json   resultado esperado
```

`esperado.json` tiene esta forma:

```json
{
  "today": "2027-03-15",
  "detail": "full",
  "track": { "…": "pista de kairos.snapshot/v1, con file \"ROADMAP.md\"" },
  "warnings": [{ "line": 4 }]
}
```

- `today` es la fecha que se usa como «hoy» para los estados de las fechas límite (§5).
- `track` es un elemento de `tracks` de [`snapshot-v1.schema.json`](../snapshot-v1.schema.json), con detalle `full` (incluye `tasks`).
- `_calculo`, si aparece, explica el cálculo hecho a mano. No forma parte del resultado y se ignora.

### Proyecto con varias pistas (§6)

Un caso de proyecto tiene sus archivos en `pistas/` en lugar de `ROADMAP.md`, y su `esperado.json` cambia `track` por `project` y `tracks`:

```
NN-nombre/
  pistas/a.md
  pistas/b.md
  esperado.json   { today, detail, project, tracks, warnings: [{ file, line }] }
```

`file` de cada pista es su ruta dentro del caso (`pistas/a.md`), las pistas van en orden alfabético de ruta y `project.name` sale de la clave `proyecto` del frontmatter.

## Cómo comparar

- `track`, `tracks` y `project`: igualdad exacta de JSON (los números se comparan como double IEEE-754: `3` y `3.0` son iguales).
- **Avisos:** se comparan solo las líneas (y el archivo, en los casos de proyecto). Se toma el conjunto de líneas con al menos un aviso, sin repetir y ordenado. El texto del mensaje no es parte del contrato, y tampoco cuántos avisos se emiten para una misma línea.

## Cómo usarlos

Para cada carpeta: lee el archivo como UTF-8 sin tocar sus bytes (varios casos traen bytes especiales a propósito: el 17 tiene BOM y finales CRLF; el 20, CR suelto y U+2028; el 21, NBSP y dígitos árabes; el 28 y el 29, BOM), ejecuta tu lector con el `today` y el `detail` del caso y compara como se indica arriba. En este repo lo hace `packages/roadmap/test/casos.test.ts`.

El archivo `.gitattributes` de esta carpeta evita que git convierta los finales de línea.
