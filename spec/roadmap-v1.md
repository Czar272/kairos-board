# Formato de ROADMAP v1

Estado: **borrador** · Versión: `roadmap/v1`

Este documento define cómo se escribe un `ROADMAP.md` y cómo se calculan a partir de él el avance, el siguiente hito, la siguiente tarea y el estado de las fechas límite. Cualquier lector que siga estas reglas debe dar el mismo resultado que `@kairos-board/roadmap`.

Las palabras **debe**, **no debe** y **puede** tienen el sentido normativo habitual.

## 1. Principios

- El avance sale solo de las casillas marcadas y sus pesos. Ninguna otra fuente (fechas, commits, estimaciones) cambia el porcentaje.
- El formato es Markdown legible: un ROADMAP válido se lee bien en cualquier visor sin Kairos.
- El lector trabaja **línea por línea**. No interpreta bloques de código, tablas ni HTML.

## 2. Estructura del archivo

```markdown
---
proyecto: Mi proyecto
estado: activo
alcance: definido
actualizado: 2026-12-10
---

# ROADMAP — Mi proyecto

> **Meta (100 %):** qué significa terminar.

## H0 — Base [límite 2027-01-31]
- [x] Tarea hecha
- [ ] Tarea con más peso (peso 3)
- [ ] Respuesta del cliente [externo]

## H1 — Entrega [límite 2027-03-15 firme]
- [ ] Otra tarea

## Fuera del alcance
- Lo que no cuenta para el avance.

## Radar
- **Tecnologías:** React, Cloudflare Workers
```

### 2.1 Frontmatter

- Es opcional. Si la **primera línea** del archivo es exactamente `---` (se ignoran espacios a los lados), el frontmatter va hasta la siguiente línea `---`.
- Cada línea con `:` define una clave: lo que está antes del primer `:` es la clave, y lo que sigue es el valor. Si el valor tiene `#`, todo lo que va desde el `#` es un comentario y se descarta. Se quitan los espacios a los lados de la clave y del valor.
- Las líneas sin `:` se ignoran. No hay listas, valores anidados ni comillas especiales.
- Si el frontmatter no se cierra, el archivo no tiene frontmatter y todas sus líneas son cuerpo.

| Clave | Valor | Por defecto |
|---|---|---|
| `proyecto` | Nombre del proyecto. Varios archivos con el mismo `proyecto` son **pistas** de un mismo proyecto (sección 6). | Nombre de la carpeta raíz del proyecto (la que contiene la configuración del cliente; sin configuración, la carpeta donde se ejecuta el lector) |
| `pista` | Nombre de la pista, si el proyecto tiene varias. | Ninguno |
| `estado` | `activo`, `pausado` o `terminado`. | `activo` |
| `alcance` | `borrador` o `definido`. | `borrador` |
| `actualizado` | Fecha `AAAA-MM-DD` de la última revisión del archivo. | Ninguno |

Las claves desconocidas se ignoran. Si `estado` o `alcance` tienen un valor fuera de la tabla, o `actualizado` no es una fecha válida, se usa el valor por defecto y el lector **debe** emitir un aviso.

### 2.2 Meta

La primera línea del cuerpo que cumpla esta expresión regular es la meta del proyecto:

```
^>\s*\*\*Meta[^*]*\*\*\s*(.*)$
```

El texto de la meta es lo que sigue al cierre de las negritas, sin espacios a los lados. Las siguientes líneas de ese tipo se tratan como texto normal.

### 2.3 Secciones

- **Hito:** una línea que cumple `^##\s+(H\d+\b.*)$`. Por ejemplo `## H0 — Base` o `## H12 Lanzamiento`. El texto que sigue a `##` es el **encabezado** del hito.
- **Radar:** una línea `## …` cuyo título, sin espacios a los lados y en minúsculas, empieza por `radar`.
- **Otra sección:** cualquier otra línea `## …`. Sus casillas no cuentan.

Solo las líneas `##` (exactamente dos `#` seguidos de espacio) abren sección. Un `#` o un `###` no cambia la sección actual: las casillas bajo un `### Subtema` siguen contando para el hito que lo contiene. Las casillas que estén antes de la primera sección `##` no cuentan.

### 2.4 Casillas

Dentro de un hito, cada línea que cumpla esta expresión regular es una casilla:

```
^\s*[-*]\s+\[( |x|X)\]\s+(.*)$
```

- `[x]` o `[X]` está hecha; `[ ]` está pendiente.
- Las casillas con sangría (anidadas) cuentan igual que las de primer nivel; no hay jerarquía.
- **Peso:** la primera aparición de `(peso N)` (sin distinguir mayúsculas) fija el peso. `N` es un número entero o decimal con punto o coma (`(peso 2)`, `(peso 0,5)`). Sin etiqueta, el peso es 1. Un peso 0 es válido: la casilla no cuenta para el porcentaje.
- **Externa:** si el texto contiene `[externo]` (sin distinguir mayúsculas), la casilla depende de terceros.
- **Texto limpio:** el texto de la casilla sin las etiquetas `(peso N)` ni `[externo]`, con los espacios seguidos reducidos a uno y sin espacios a los lados.

### 2.5 Fecha límite de un hito

Un hito puede llevar una fecha límite en su encabezado:

```
## H1 — Entrega [límite 2027-03-15]
## H2 — Defensa de tesis [límite 2027-05-20 firme]
```

- Sintaxis: `[límite AAAA-MM-DD]` o `[límite AAAA-MM-DD firme]`. Se acepta `limite` sin tilde y no se distingue mayúsculas.
- La fecha debe ser válida en el calendario. Si no lo es, la etiqueta se ignora y el lector **debe** emitir un aviso.
- Si hay más de una etiqueta, vale la primera y el lector **debe** emitir un aviso.
- **Nombre del hito:** el encabezado sin ninguna etiqueta de límite (válida, inválida o repetida), con los espacios seguidos reducidos a uno y sin espacios a los lados.
- Solo cuenta la primera etiqueta: si su fecha no es válida, el hito queda sin fecha límite aunque haya otra etiqueta después.
- `firme` marca una fecha externa que no se mueve (entrega a un cliente, defensa, convocatoria). No cambia ningún cálculo de esta especificación; las herramientas la usan para resaltar el hito y nunca proponen correrla.
- La etiqueta solo se interpreta en el encabezado de un hito. En casillas u otras líneas es texto normal.

### 2.6 Radar

Dentro de la sección de radar, cada línea que cumpla `^\s*[-*]\s+\*\*(.+?):?\*\*:?\s*(.*)$` es un tema: la clave es el texto en negrita sin `:` final, y el valor es lo que sigue. Las demás líneas se ignoran. El radar no afecta el avance.

## 3. Avance

Para una pista:

- `peso_total` = suma de pesos de todas las casillas de todos los hitos.
- `peso_hecho` = suma de pesos de las casillas hechas.
- `porcentaje` = `100 × peso_hecho / peso_total`, redondeado a entero **al par más cercano** cuando la parte decimal es exactamente 0,5 (62,5 → 62; 63,5 → 64). Si `peso_total` es 0, el porcentaje es nulo.

Para un hito: las mismas reglas usando solo sus casillas, más `hechas` y `total` (número de casillas, sin pesos).

Un hito sin casillas pendientes (incluido uno sin casillas) está **completo**.

## 4. Siguiente hito y siguiente tarea

Se recorren los hitos en el orden del archivo, saltando los completos:

1. El primer hito con casillas pendientes es el **siguiente hito**.
2. Si ese hito tiene alguna pendiente no externa, la primera de ellas es la **siguiente tarea**.
3. Si todas sus pendientes son externas, no hay siguiente tarea. Sus textos forman **esperando a terceros**, y el primer hito posterior con alguna pendiente no externa aporta **mientras tanto**: su nombre y su primera pendiente no externa.

Además, **externas pendientes** es la lista de todas las casillas externas sin hacer de la pista, en orden.

## 5. Estado de las fechas límite

El cálculo usa **hoy**: la fecha local de quien ejecuta el lector, salvo que se indique otra.

Para cada hito con fecha límite, en este orden:

| Estado | Condición |
|---|---|
| `cumplido` | El hito está completo. |
| `vencido` | Hoy es posterior a la fecha límite (el día límite cuenta como a tiempo). |
| `en_riesgo` | Algún hito **anterior** está `vencido`, o está `en_riesgo` sin estar completo. |
| `a_tiempo` | En cualquier otro caso. |

Un hito sin fecha límite tiene estado `sin_fecha` y no propaga el riesgo.

Esta es la **cascada** de v1: el retraso de un hito pone en riesgo los hitos que le siguen. Los planificadores pueden afinarla (por ejemplo, con el ritmo real), pero no deben cambiar estos estados.

## 6. Pistas y proyectos

Un proyecto puede repartirse en varios `ROADMAP.md`, uno por pista, todos con el mismo `proyecto`. En ese caso:

- `porcentaje` del proyecto = `100 × Σ peso_hecho / Σ peso_total` de todas sus pistas, con el redondeo de la sección 3.
- `alcance` del proyecto es `definido` solo si todas sus pistas lo son.
- El siguiente hito y la siguiente tarea se calculan por pista.

## 7. Versionado

- Este documento es `roadmap/v1`. Los cambios compatibles (aclaraciones, avisos nuevos) no cambian la versión.
- Cualquier cambio que altere el porcentaje, el siguiente hito, la siguiente tarea o el estado de las fechas de un archivo existente requiere `roadmap/v2`.
