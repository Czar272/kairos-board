# Formato de ROADMAP v1

Estado: **borrador** · Versión: `roadmap/v1`

Este documento define cómo se escribe un `ROADMAP.md` y cómo se calculan a partir de él el avance, el siguiente hito, la siguiente tarea y el estado de las fechas límite. Cualquier lector que siga estas reglas debe dar el mismo resultado que `@kairos-board/roadmap`.

Las palabras **debe**, **no debe** y **puede** tienen el sentido normativo habitual.

## 1. Principios

- El avance sale solo de las casillas marcadas y sus pesos. Ninguna otra fuente (fechas, commits, estimaciones) cambia el porcentaje.
- El formato es Markdown legible: un ROADMAP válido se lee bien en cualquier visor sin Kairos.
- El lector trabaja **línea por línea**. No interpreta bloques de código, tablas ni HTML.

### 1.1 Archivo, líneas y expresiones

- El archivo se lee como UTF-8. Si empieza con la marca de orden de bytes (BOM, U+FEFF), esta no forma parte del texto. Un U+FEFF que no está al inicio del archivo es un espacio en blanco (`\s`).
- Una línea termina en LF (U+000A), en CRLF (U+000D U+000A) o en un CR (U+000D) que no va seguido de LF, como en CommonMark. Ningún otro carácter corta una línea. Las líneas se numeran desde 1, también para los avisos.
- Las expresiones regulares de este documento se aplican a la línea entera, sin su fin de línea, con esta semántica:
  - `\s` es un **espacio en blanco**: U+0009 a U+000D, U+0020, U+00A0, U+1680, U+2000 a U+200A, U+2028, U+2029, U+202F, U+205F, U+3000 o U+FEFF (el `\s` de JavaScript).
  - `\d` es un dígito ASCII, `[0-9]`.
  - `\b` es el límite entre un carácter de palabra ASCII (`[A-Za-z0-9_]`) y otro carácter o el fin de la línea. Por eso `## H2ñ` es un hito y `## H2a` no.
  - `.` es cualquier carácter.
  - `\p{L}` es cualquier letra Unicode.
- «Sin espacios a los lados» quita los espacios en blanco del inicio y del final. «Con los espacios seguidos reducidos a uno» cambia cada secuencia de espacios en blanco por un espacio (U+0020).
- «Sin distinguir mayúsculas» solo se aplica donde se indica: cada letra ASCII equivale a su mayúscula, e `í` equivale a `Í`. Todo lo demás distingue mayúsculas; por ejemplo, la meta exige `**Meta`.
- Una **fecha válida** se escribe `AAAA-MM-DD`, con el año entre 0001 y 9999, y existe en el calendario gregoriano proléptico (el gregoriano extendido hacia atrás): `0001-01-01` y `2028-02-29` son válidas; `0000-01-01`, `2027-02-30` y `2027-3-5` no.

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

- Es opcional. Si la **primera línea** del archivo (sin BOM) es exactamente `---` (se ignoran espacios a los lados), el frontmatter va hasta la siguiente línea `---`, con la misma regla de espacios.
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

Las claves y los valores distinguen mayúsculas. Las claves desconocidas se ignoran; si una de ellas coincide con una clave de la tabla salvo por mayúsculas (`Estado`), el lector **debe** emitir un aviso. Si una clave de la tabla aparece más de una vez, vale la última, solo se valida esa y el lector **debe** emitir un aviso en cada aparición salvo la primera. Un valor vacío (o que solo tiene un comentario) en `proyecto` o `pista` equivale a no poner la clave. Si `estado` o `alcance` tienen un valor fuera de la tabla (incluido el vacío), o `actualizado` no es una fecha válida (§1.1), se usa el valor por defecto y el lector **debe** emitir un aviso. Los avisos del frontmatter van en la línea de la clave; el `---` inicial es la línea 1.

```
---
pista:   # sin nombre todavía
Estado: pausado
estado: pausado
estado: terminado
alcance:
---
```

Aquí la pista no tiene nombre y no hay aviso. `Estado` se ignora, con aviso en la línea 3. `estado` vale `terminado`, con aviso en la línea 5. `alcance` queda en `borrador`, con aviso en la línea 6.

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

Solo abren sección las líneas que empiezan por exactamente dos `#` seguidos de al menos un espacio en blanco (`\s`, §1.1): `## H0` y `##⇥H0` (con tabulación) abren sección; `##H0` y `### H0` no. Un `#` o un `###` no cambia la sección actual: las casillas bajo un `### Subtema` siguen contando para el hito que lo contiene. Las casillas que estén antes de la primera sección `##` no cuentan.

### 2.4 Casillas

Dentro de un hito, cada línea que cumpla esta expresión regular es una casilla:

```
^\s*[-*]\s+\[( |x|X)\]\s+(.*)$
```

- `[x]` o `[X]` está hecha; `[ ]` está pendiente.
- Las casillas con sangría (anidadas) cuentan igual que las de primer nivel; no hay jerarquía.
- **Peso:** una etiqueta de peso es un texto que cumple `\(peso\s+(\d+(?:[.,]\d+)?)\)`, sin distinguir mayúsculas. La primera fija el peso de la casilla. `N` es un número decimal, entero o con parte decimal separada por punto o coma (`(peso 2)`, `(peso 0,5)`), y vale exactamente lo que está escrito: `0,1` es una décima (§3). Sin etiqueta, el peso es 1. Un peso 0 es válido: la casilla no cuenta para el porcentaje. Un texto que no cumple la expresión, como `(peso -1)`, `(peso 1.5.2)` o `(peso ½)`, es texto normal.
- **Peso fuera de rango:** si `N` tiene más de 15 dígitos significativos, o es mayor o igual que 10¹⁵ (`1000000000000000`), la etiqueta es **inválida**: la casilla pesa 1 y el lector **debe** emitir un aviso en su línea. Sigue siendo una etiqueta: se quita del texto limpio y, si es la primera, ninguna etiqueta posterior fija el peso.
  - Los dígitos significativos se cuentan en el decimal canónico: sin ceros a la izquierda ni ceros finales de la parte decimal. `007` tiene 1, `1,500` tiene 2, `0,05` tiene 1 y `100` tiene 3.
  - Ejemplos: `(peso 999999999999999)` y `(peso 12345678901234,5)` son válidos (15 dígitos, menores que 10¹⁵). `(peso 1000000000000000)`, `(peso 0,1234567890123456)` y `(peso 99999999999999999999)` están fuera de rango. En `Tarea (peso 1000000000000000) (peso 2)` la casilla pesa 1, con texto `Tarea`.
- **Externa:** si el texto original de la casilla (antes de quitar nada) contiene `[externo]` (sin distinguir mayúsculas), la casilla depende de terceros.
- **Texto limpio:** se quitan del texto original, en una sola pasada, todas las etiquetas de peso (aunque solo la primera fije el peso) y todas las apariciones de `[externo]`. Una etiqueta de peso y un `[externo]` nunca se solapan. Un `[externo]` que solo aparece al quitar una etiqueta de peso (`[exter(peso 2)no]`) no es etiqueta y se queda: el texto limpio es `[externo]` y la casilla no es externa. Después, los espacios seguidos se reducen a uno y se quitan los de los lados.
- **Casilla sin texto:** el texto limpio puede quedar vacío (`- [ ] ` con un espacio final, o `- [ ] (peso 2)`). La casilla cuenta igual, con texto vacío (también como siguiente tarea), y el lector **debe** emitir un aviso en su línea. `- [ ]` sin nada después no es casilla, porque la expresión exige un espacio en blanco tras `]`.

### 2.5 Fecha límite de un hito

Un hito puede llevar una fecha límite en su encabezado:

```
## H1 — Entrega [límite 2027-03-15]
## H2 — Defensa de tesis [límite 2027-05-20 firme]
```

- Sintaxis: `[límite AAAA-MM-DD]` o `[límite AAAA-MM-DD firme]`, es decir, `\[l[ií]mite\s+(\d{4}-\d{2}-\d{2})(\s+firme)?\s*\]`. Se acepta `limite` sin tilde y no se distinguen mayúsculas en ninguna parte de la etiqueta: `[LÍMITE 2027-03-15 FIRME]` es válida y firme.
- La fecha debe ser una fecha válida (§1.1). Si no lo es, la etiqueta se ignora y el lector **debe** emitir un aviso. Por ejemplo, `[límite 2027-02-30]` y `[límite 0000-01-01]` dejan el hito sin fecha límite.
- Si hay más de una etiqueta, vale la primera y el lector **debe** emitir un aviso.
- **Nombre del hito:** el encabezado sin ninguna etiqueta de límite (válida, inválida o repetida), con los espacios seguidos reducidos a uno y sin espacios a los lados.
- Solo cuenta la primera etiqueta: si su fecha no es válida, el hito queda sin fecha límite aunque haya otra etiqueta después.
- **Etiqueta mal escrita:** un texto del encabezado que cumple `\[l[ií]mite(?!\p{L})[^\]]*\d[^\]]*\]` (sin distinguir mayúsculas) pero no la sintaxis anterior, como `[límite 2027-3-5]`, `[límite: 2027-03-05]`, `[límite 2027-03-05 frme]` o `[límite [2027-03-05]]`, no es una etiqueta. Las coincidencias se buscan en el encabezado original, de izquierda a derecha y sin solaparse, como en una búsqueda global de la expresión. Una coincidencia que es una etiqueta con la sintaxis anterior, o que la contiene, no avisa: en `[límite [límite 2027-03-05]` la etiqueta interna es válida y no hay aviso, y `[límite 2027-05-01] [límite [nota 3]` avisa solo por `[límite [nota 3]`. No fija fecha, no cuenta como primera etiqueta y queda en el nombre del hito. El lector **debe** emitir un aviso. Una etiqueta con la sintaxis correcta y una fecha que no existe (`[límite 2027-02-30]`) sí es etiqueta: es inválida y se quita del nombre.
- `firme` marca una fecha externa que no se mueve (entrega a un cliente, defensa, convocatoria). No cambia ningún cálculo de esta especificación; las herramientas la usan para resaltar el hito y nunca proponen correrla.
- La etiqueta solo se interpreta en el encabezado de un hito. En casillas u otras líneas es texto normal.

### 2.6 Radar

Dentro de la sección de radar, cada línea que cumpla `^\s*[-*]\s+\*\*(.+?):?\*\*:?\s*(.*)$` es un tema. La **clave** es el primer grupo sin espacios en blanco al inicio y sin espacios en blanco ni `:` al final (se quitan todos: `**Socios :**` y `**Socios:::**` dan `Socios`). El **valor** es el segundo grupo sin espacios a los lados; puede ser vacío. Si la clave queda vacía (`**:**`), la línea no es un tema y el lector **debe** emitir un aviso. Las claves repetidas se conservan, en el orden del archivo. Las demás líneas se ignoran. El radar no afecta el avance.

## 3. Avance

Los pesos se suman con **aritmética decimal exacta**, sin coma flotante binaria: `0,1 + 0,2` es exactamente `0,3`. `peso_total`, `peso_hecho` y el cociente no se redondean en ningún paso; el único redondeo es el del porcentaje. En el snapshot, los pesos se publican como el double más cercano al valor exacto, que con más de unos 15 dígitos significativos puede no ser exacto. El porcentaje se calcula con los valores exactos y es el que vale: no se recalcula a partir de los pesos publicados.

Para una pista:

- `peso_total` = suma de pesos de todas las casillas de todos los hitos.
- `peso_hecho` = suma de pesos de las casillas hechas.
- `porcentaje` = `100 × peso_hecho / peso_total`, redondeado a entero **al par más cercano** cuando la parte decimal es exactamente 0,5 (62,5 → 62; 63,5 → 64). Si `peso_total` es 0, el porcentaje es nulo.

Para un hito: las mismas reglas usando solo sus casillas, más `hechas` y `total` (número de casillas, sin pesos).

Un hito sin casillas pendientes (incluido uno sin casillas) está **completo**.

El porcentaje y «completo» son independientes: un hito puede redondear a 100 con casillas pendientes. Por ejemplo, con 999 de peso hecho y 1 pendiente, el porcentaje es 100 (99,9 redondeado), pero el hito no está completo.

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

- `porcentaje` del proyecto = `100 × Σ peso_hecho / Σ peso_total` de todas sus pistas, con el redondeo de la sección 3 y con la misma aritmética exacta.
- `alcance` del proyecto es `definido` solo si todas sus pistas lo son.
- El siguiente hito y la siguiente tarea se calculan por pista.
- El `porcentaje` del proyecto se calcula con los pesos exactos que leyó el lector. Quien reciba un snapshot no debe recalcularlo a partir de los `weight_done` y `weight_total` publicados, que son aproximaciones (el double más cercano); el `percent` publicado es el autoritativo.

## 7. Versionado

- Este documento es `roadmap/v1`. Los cambios compatibles (aclaraciones, avisos nuevos) no cambian la versión.
- Cualquier cambio que altere el porcentaje, el siguiente hito, la siguiente tarea o el estado de las fechas de un archivo existente requiere `roadmap/v2`.
- Aclarar un caso que este documento no definía, corregir el lector de referencia para que cumpla lo que el texto ya decía, o dar un resultado válido a una entrada que antes producía un snapshot inválido, es un cambio compatible.
