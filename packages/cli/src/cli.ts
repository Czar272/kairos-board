#!/usr/bin/env node
import { ROADMAP_FORMAT, SNAPSHOT_SCHEMA } from "@kairos-board/roadmap";

const AYUDA = `kairos: tablero de avance para tus proyectos

Uso:
  kairos init               (pendiente, H0)
  kairos status --dry-run   (pendiente, H0)

Formato: ${ROADMAP_FORMAT} · Snapshot: ${SNAPSHOT_SCHEMA}`;

console.log(AYUDA);
