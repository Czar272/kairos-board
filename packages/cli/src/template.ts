// Plantilla de ROADMAP.md para `kairos init` y validación del nombre, puro (diseño §1.6 y §3.4).
import { CONTROL, codePointLength } from "./text.js";

const URL_FORMATO = "https://github.com/kairos-board/kairos-board/blob/main/spec/roadmap-v1.md";

/** Texto exacto de §1.6, terminado en `\n`. `project` ya validado; `today` es la fecha local. */
export function roadmapTemplate(project: string, today: string): string {
  return `---
proyecto: ${project}
estado: activo
alcance: borrador
actualizado: ${today}
---

# ROADMAP — ${project}

> **Meta (100 %):** describe qué significa terminar este proyecto.

<!-- Formato: ${URL_FORMATO} -->
<!-- Fecha límite opcional en un hito: ## H1 — Entrega [límite 2027-03-15] -->

## H0 — Primer hito
- [ ] Primera tarea
- [ ] Una tarea que pesa el doble (peso 2)
- [ ] Algo que depende de otra persona [externo]

## H1 — Segundo hito
- [ ] Otra tarea

## Fuera del alcance
- Lo que no cuenta para el avance.

## Radar
<!-- - **Tecnologías:** React, Cloudflare Workers -->
`;
}

const MAX_NOMBRE = 200;

/** null si el nombre (tras quitar espacios a los lados) vale; si no, el mensaje de error sin prefijo. */
export function validateProjectName(name: string): string | null {
  const n = name.trim();
  if (n === "") return "el nombre del proyecto está vacío; usa --project <nombre>.";
  if (CONTROL.test(n)) {
    return "el nombre del proyecto no puede llevar saltos de línea ni caracteres de control. Usa --project <nombre>.";
  }
  if (n.includes("#")) {
    return "el nombre del proyecto no puede llevar «#»: en el frontmatter empieza un comentario. Usa --project <nombre>.";
  }
  const largo = codePointLength(n);
  if (largo > MAX_NOMBRE) {
    return `el nombre del proyecto tiene ${largo} caracteres; el máximo es ${MAX_NOMBRE}. Usa --project <nombre>.`;
  }
  return null;
}
