# Kairos Board
> Tablero para desarrolladores con varios proyectos: avance, siguiente hito, siguiente tarea, fechas límite y un radar semanal de noticias por proyecto, sin que el servidor lea su código.

Tipo: software (producto)   ·   Creado: 2026-12-10   ·   Estado: idea definida, implementación por empezar

Diseño detallado (API, tablas, contrato, radar, seguridad): doc «Kairos Board: diseño del producto» (privado del autor). Este archivo es el resumen que vive con el código.

## Problema y porqué
Quien lleva 5 a 10 proyectos a la vez (personales, de tesis o freelance) pierde la vista de conjunto: cuánto falta en cada uno, qué sigue y qué fecha se acerca. Además se entera tarde de lo que cambia alrededor de cada proyecto (vulnerabilidades, tecnologías nuevas, competencia, leyes de su país).

Kairos es proyecto de aprendizaje y de portafolio que queda listo para comercializarse después sin rehacerlo.

## Usuario / cliente
- Desarrolladores con 5 a 10 proyectos personales, de tesis o freelance.
- Usuario n.º 1: el autor, con OdontoNet, TrafoTrack, RutaGT y Datium.

## Propuesta de valor (qué lo hace distinto)
- **Modelo push:** el servidor nunca lee el código. Cada proyecto manda su progreso (un JSON calculado en local, que el usuario puede ver antes con `--dry-run`).
- **Avance verificable:** el porcentaje sale de las casillas de `ROADMAP.md`, nunca de una IA.
- **Radar con contexto local:** competencia, tecnologías y regulación del país del usuario, no solo CVE.
- Funciona con GitHub, GitLab, otro host o una carpeta sin git.

## Éxito: cómo se mide
Cada fase tiene una prueba de paso (ver ROADMAP.md):
- H0: el lector da el mismo % que `tablero.py` en los 5 ROADMAP del autor.
- H1: el autor ve sus 4 proyectos al día con la PC apagada.
- H2: el radar cumple 4 semanas seguidas bajo 5 USD y con noticias útiles.
- H3: 5 devs externos usan Kairos con 2 o más proyectos cada uno.

## Metas · No-metas · Anti-metas
**Metas**
- Agregar un proyecto en menos de 10 minutos, desde cualquier host o sin git.
- Ver el tablero desde cualquier dispositivo aunque la PC del dueño esté apagada.
- Infraestructura en 0 USD durante la beta (capas gratis de Cloudflare y GitHub).
- IA de la beta dentro del presupuesto de créditos de API del mantenedor.

**No-metas (v1)**
- Un gestor de tareas: no reemplaza Jira ni los issues, solo resume.
- Un editor de ROADMAP en la web: el ROADMAP se edita junto al código.
- Un producto para equipos, o con cobro, todavía.

**Anti-metas (fracaso aunque funcione)**
- El servidor pide acceso al código o guarda secretos del usuario sin que él lo vea.
- El porcentaje lo inventa una IA y cambia sin que cambie el ROADMAP.
- Se le pide a un usuario su login de claude.ai o le llega un cobro sorpresa.

## Alcance de la primera versión
H0 + H1 del roadmap: contrato y lector, API, login con GitHub, web PWA con tablero, fechas límite y planificador sin IA. El radar entra en H2.

## Enfoque elegido (y alternativas descartadas con su razón)
- **Elegido: push con contrato abierto.** CLI `kairos` (npm), hook de git, GitHub Action / plantilla de GitLab CI y plugin de Claude Code que usa el Claude del propio usuario. API en Cloudflare Workers + D1, web Vite + React (PWA) en Cloudflare Pages, login con GitHub OAuth (solo perfil público). TypeScript en todas las piezas para compartir un solo lector (`@kairos/roadmap`).
- **GitHub App que lee el repo:** queda como opción futura. El permiso de contenido cubre el repo entero (no hay permiso por archivo) y solo sirve en GitHub.
- **Motor personal (tarea programada o `tablero.py` en la PC):** descartado para el producto. Queda atado a una cuenta y Anthropic no permite usar un plan personal para atender a otros.
- **Tablero solo en terminal, sin servidor:** barato, pero no se ve con la PC apagada.

## Modelo de negocio (si aplica): ingresos, costos, canales
- **Beta:** gratis. Infraestructura en capas gratis; la IA del radar la pagan los créditos de API del mantenedor, con Haiku por defecto, presupuesto global de 80 USD/mes y topes por usuario. Estimado ~0,04 USD por tema por semana; el costo crece con temas únicos, no con usuarios.
- **Después:** BYOK (el usuario pone su API key de Console, cifrada) y/o suscripción que incluye el radar. Nunca login de claude.ai de terceros.
- **Canal:** comunidad dev (portafolio, insignia en READMEs, demo pública, plugin de Claude Code).

## Referentes y competencia
Resumen en `docs/investigacion.md`. Paneles para indie devs (AppSta.sh, Indie Panel, SideHub) no calculan avance desde un ROADMAP ni traen radar. Dependabot ya avisa gratis de CVE en GitHub: el radar debe distinguirse en competencia, país y tecnologías.

## Restricciones y riesgos
- Tiempo: sin fecha límite ni horas fijas; compite con los otros proyectos del autor. Ritmo libre, cada fase se abre al pasar su prueba.
- Costo: 0 USD en infraestructura; IA acotada al presupuesto de créditos.
- Política de Anthropic: el producto usa API key propia; el plan personal del autor no puede atender a terceros.
- Repo público: solo código y datos de ejemplo; llaves en secretos de GitHub y Cloudflare.
- Riesgo: el radar puede traer ruido o costar más de lo estimado (se mide en `radar_runs` y se ajustan topes).
- Riesgo: inyección de instrucciones desde páginas web en el radar (el modelo solo busca y lee; la salida debe cumplir un esquema JSON).

## Decisiones tomadas (fecha · decisión · razón · quién: usuario | propuesta de Claude)
- 2026-12-02 · Nombre Kairos Board, repo público con datos de ejemplo · portafolio y capas gratis de GitHub · usuario
- 2026-12-02 · Vite + React (PWA) para la web · simple y conocido · usuario
- 2026-12-10 · Pasa a ser producto para devs; el autor es usuario n.º 1 · usuario
- 2026-12-10 · Modelo push; el servidor nunca lee código · mínimo permiso, cualquier host · usuario
- 2026-12-10 · % por regla de casillas, nunca IA · verificable · usuario
- 2026-12-10 · IA del radar en la beta con créditos de API del mantenedor; luego BYOK o suscripción · usuario
- 2026-12-10 · Cloudflare Workers + D1, Pages, login con GitHub · capa gratis, escala a varios usuarios · propuesta de Claude
- 2026-12-10 · TypeScript en todas las piezas · un solo lector compartido · propuesta de Claude
- 2026-12-10 · Radar en GitHub Actions, Haiku, 80 USD/mes de tope · límites de CPU de Workers gratis · propuesta de Claude
- 2026-12-10 · API y web en el mismo dominio (`/api`) · cookie de sesión sin CORS · propuesta de Claude
- 2026-12-10 · Roadmap sin fechas, ritmo libre · no hay urgencia · usuario

## Preguntas abiertas
- ¿Está libre `kairos` en npm y qué dominio se usa? Si no, otro nombre de paquete.
- Confirmar la etiqueta `[límite AAAA-MM-DD]` (y `firme`) para fechas límite por hito.
- Nivel de detalle por defecto para proyectos nuevos: `summary` (más privado) o `full` (más útil).
- Licencia del código abierto (p. ej. MIT) y si la API también será abierta.
- ¿CVE desde OSV.dev (sin IA) y Haiku solo para noticias? (propuesta de Claude, ver IDEAS.md)
