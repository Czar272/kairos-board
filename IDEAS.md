# Ideas, extensiones y alternativas — Kairos Board

## Extensiones a futuro
- **Resumen semanal por correo o Telegram:** el tablero llega al usuario en vez de esperar a que abra otra web. Costo: un canal más que mantener.
- **Página pública de portafolio ("build in public"):** muestra en qué está trabajando el dev, con el avance de sus proyectos públicos. Útil para el portafolio del autor. Riesgo: exponer proyectos sin querer; debe ser opt-in por proyecto.
- **Recomendación de IA para repartir el tiempo** entre proyectos (H4).
- **GitHub App opcional** para conectar en un clic (H4; lee el repo entero).
- **BYOK y suscripción** (H4).

## Ideas parecidas / variantes
- **Tablero solo en la terminal (TUI), sin servidor:** `kairos status` sobre varias carpetas. Muy barato, pero no se ve con la PC apagada. Podría salir gratis del CLI como modo local.
- **Vista para equipos pequeños:** varios devs en los mismos proyectos. Fuera de v1 (no-meta).

## Alternativas de enfoque descartadas (y por qué)
- **Motor personal con el plan de Claude del autor** (tarea programada o `tablero.py`): atado a una cuenta; Anthropic no permite usar un plan personal para atender a otros.
- **GitHub App como vía principal:** no existe permiso por archivo; pedir el repo entero contradice la promesa de privacidad y deja fuera a GitLab y carpetas sin git.
- **Vista sobre GitHub Projects/Issues en lugar de ROADMAP.md:** ata a GitHub y el avance deja de ser una regla simple y verificable.

## Mejoras pendientes de evaluar
- **CVE desde OSV.dev sin IA:** resultados exactos y gratis; Haiku queda solo para noticias (competencia, país, tecnologías). Baja costo y errores. Propuesta de Claude, por confirmar.
- **Ritmo real del usuario para "en riesgo":** calcular con el historial de snapshots en lugar de un ritmo fijo.
- **Distinguirse de Dependabot:** no competir en alertas de CVE dentro de GitHub; enfocarse en contexto (país, competencia) y en hosts fuera de GitHub.
