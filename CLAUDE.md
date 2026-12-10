# Kairos Board
Tablero para devs con varios proyectos: avance desde `ROADMAP.md`, fechas límite y radar semanal, con modelo push (el servidor nunca lee código).

## Contexto
Lee CONTEXT.md antes de proponer cambios grandes. Plan en ROADMAP.md; ideas aparcadas en IDEAS.md; competencia y fuentes en docs/investigacion.md.

## Stack / estructura
- TypeScript en todo, monorepo: `packages/roadmap` (lector compartido), `packages/cli` (`kairos`), `packages/api` (Cloudflare Worker + D1), `packages/web` (Vite + React, PWA, Cloudflare Pages).
- Contrato público en `spec/`: formato de ROADMAP v1 y `kairos.snapshot/v1`.
- Radar: workflow semanal de GitHub Actions con la API de Claude (Haiku).

## Reglas de trabajo
- El porcentaje sale de la regla de casillas; nunca de una IA.
- El servidor solo recibe el snapshot; nada de código del usuario.
- Repo público: solo código y datos de ejemplo. Nunca datos reales, tokens ni `.env`.
- Al completar una tarea, márcala en ROADMAP.md.
- Registra decisiones relevantes en CONTEXT.md > Decisiones tomadas.
- Ideas fuera de alcance → IDEAS.md.
- Comunicación en español.
