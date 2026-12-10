---
proyecto: Kairos Board
estado: activo
alcance: definido
actualizado: 2026-12-10
---

# ROADMAP — Kairos Board

> **Meta (100 %):** 5 desarrolladores externos usan Kairos con 2 o más proyectos cada uno, con el radar funcionando dentro del presupuesto (fin de H3).

Sin fechas límite: cada hito se abre cuando el anterior pasa su prueba. El formato sigue las reglas del tablero (casillas, `(peso N)`, `[externo]`), así que Kairos se mide a sí mismo.

## H0 — Contrato y lector (prueba: mismo % que tablero.py en los 5 ROADMAP del autor)
- [ ] Verificar si `kairos` está libre en npm y elegir nombre del paquete y dominio
- [ ] Elegir licencia (p. ej. MIT) y si la API también será abierta
- [ ] Confirmar etiqueta `[límite AAAA-MM-DD]` y nivel de detalle por defecto
- [ ] Escribir `spec/roadmap-v1.md` (formato de ROADMAP con fechas límite)
- [ ] Escribir `spec/snapshot-v1.schema.json` (`kairos.snapshot/v1`)
- [ ] Monorepo TypeScript con `packages/roadmap`, `cli`, `api` y `web`
- [ ] Paquete `@kairos/roadmap`: parser y cálculo de %, hito, tarea, fechas y cascada (peso 3)
- [ ] Pruebas contra la salida de `tablero.py` con fixtures anonimizados de los 5 ROADMAP (peso 2)
- [ ] CLI: `kairos init` y `kairos status --dry-run`

## H1 — Tu tablero en línea (prueba: ver los 4 proyectos al día con la PC apagada)
- [ ] Cuenta de Cloudflare, Worker con D1 y migraciones de las tablas
- [ ] Login con GitHub OAuth y sesión en cookie
- [ ] Endpoints: `POST /v1/snapshots`, proyectos (crear, editar, borrar, rotar token) y `GET /v1/board` (peso 2)
- [ ] CLI: `kairos push` y `kairos hook install`
- [ ] Web Vite + React (PWA): tablero, detalle por proyecto e historial de avance (peso 3)
- [ ] Fechas límite y planificador sin IA en la web (peso 2)
- [ ] Despliegue en Cloudflare Pages con API bajo `/api`
- [ ] Conectar OdontoNet, TrafoTrack, RutaGT y Datium

## H2 — Radar (prueba: 4 semanas seguidas bajo 5 USD y con noticias útiles)
- [ ] CVE desde OSV.dev comparando con el `stack` de cada proyecto
- [ ] Workflow semanal en GitHub Actions: temas únicos, Haiku con búsqueda web, salida en esquema JSON (peso 2)
- [ ] Topes por usuario, presupuesto global y registro de costo en `radar_runs`
- [ ] Vista del radar en la web por proyecto
- [ ] Cuatro corridas semanales revisadas por el autor

## H3 — Beta abierta (prueba: 5 devs externos con 2 o más proyectos cada uno)
- [ ] Plugin de Claude Code: `/kairos:definir`, `/kairos:actualizar` y `/kairos:push` (peso 2)
- [ ] GitHub Action `kairos-board/push` y plantilla de GitLab CI
- [ ] Insignia pública `GET /v1/badge/{id}.svg`
- [ ] Demo pública con datos de ejemplo
- [ ] Guía de alta de un proyecto en menos de 10 minutos
- [ ] Invitar a 5 devs y recoger sus comentarios [externo]

## Fuera del alcance
- H4 — Producto: BYOK (API key del usuario, cifrada), suscripción, recomendación de IA para repartir el tiempo, GitHub App opcional.
- Ideas y extensiones: ver IDEAS.md.

## Radar
- **Tecnologías:** Cloudflare Workers, Cloudflare D1, Vite, React, PWA, Claude API, Haiku, OSV.dev, GitHub Actions
- **Competencia:** AppSta.sh, Indie Panel, SideHub, paneles de proyectos para indie devs
- **Datos:** OSV.dev, GitHub Advisory Database
- **Guatemala y regulación:** protección de datos personales

## Siguiente tarea
Verificar si `kairos` está libre en npm y elegir nombre del paquete y dominio.
