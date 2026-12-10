# Kairos Board

Tablero personal de proyectos: avance, siguiente hito, siguiente tarea y fechas límite de cada proyecto, en una web responsive que se puede ver desde el teléfono.

## Por qué "Kairos"

En griego hay dos palabras para el tiempo: *chronos*, el tiempo que corre, y *kairos*, el momento oportuno. Este tablero no mide horas; ayuda a ver en qué proyecto conviene trabajar ahora para llegar a cada fecha límite.

## Objetivo

- **v1:** tarjetas por proyecto (porcentaje de avance, siguiente hito, siguiente tarea) y un calendario con las fechas límite de cada hito.
- **v2:** radar de noticias relevantes para cada proyecto.
- **v3:** recomendación de IA para repartir el tiempo entre proyectos.

## Cómo funciona

La web (Vite + React) solo lee un archivo `tablero.json`. Ese archivo lo genera un motor local a partir de un `ROADMAP.md` en cada proyecto.

Este repositorio es público y trae únicamente **datos de ejemplo**. Los datos reales nunca se suben a git: se generan en la máquina del autor y se publican directo en un sitio protegido con inicio de sesión.

## Estado

Diseño definido, implementación por empezar.
