// Snapshots de ejemplo generados con el lector real (@kairos-board/roadmap), como los arma `kairos push`.
// Así los nombres de hito («H0 — Catálogo»), los pesos y los estados salen exactamente como en producción.
// Todo es ficticio: proyectos de ejemplo y login «ana-dev».
//
// Cálculos a mano (spec/roadmap-v1.md §3–§6), con el «hoy» del snapshot = 2026-12-15:
//
// Tienda Ceiba (detail full, commit b77c2d0), 2 pistas:
//   Web   H0 — Catálogo [2026-11-30]: 2 de 2 hechas, peso 2/2 → 100 %, completo → met.
//         H1 — Carrito  [2027-01-20]: hechas 1 de 4; pesos 1 + 1 + 2 + 1 = 5, hecho 1 → 20 %; on_time.
//         pista: hecho 3 de 7 → 42,86 → 43 %. Siguiente: «Resumen de compra». Externas pendientes: «Revisión legal de términos».
//   Pagos H0 — Pasarela  [2026-12-30 firme]: 1 de 3 → 33,3 → 33 %; on_time.
//         Con hoy 2026-12-16 faltan 14 días y lleva < 50 % → «en riesgo» anticipado (W18).
//   Proyecto: 4 de 10 → 40 %.
//
// Tesis Sismo (detail summary, sin commit), 1 pista sin nombre:
//   H2 — Capítulo 3 [2027-02-15]: 1 de 2, peso 1/2 → 50 %; on_time. Su única pendiente es externa.
//   H3 — Capítulo 4 (sin fecha): pesos 1 + 0,5 = 1,5, hecho 0 → 0 %.
//   Pista y proyecto: 1 de 3,5 → 28,57 → 29 %. Siguiente tarea: null; esperando «Visto bueno de la asesora»;
//   mientras tanto: «Redactar la metodología» (de «H3 — Capítulo 4»).
//   Aviso del lector: «Estado» difiere de «estado» solo en mayúsculas (§2.1) → aviso en la línea 3.
import { parseRoadmap, READER_NAME, READER_VERSION, ROADMAP_FORMAT, SNAPSHOT_SCHEMA, summarizeProject, summarizeTrack } from "@kairos-board/roadmap";
import type { Detail, Snapshot } from "@kairos-board/roadmap";
import { board, idDe, proyecto, vistoHace } from "./fabricas";

export interface Archivo {
  file: string;
  texto: string;
}

export function snapshotDeRoadmaps(
  nombre: string,
  archivos: Archivo[],
  o: { today?: string; detail?: Detail; commit?: string; generated_at?: string } = {},
): Snapshot {
  const today = o.today ?? "2026-12-15";
  const detail = o.detail ?? "full";
  const leidas = archivos.map((a) => ({ a, parsed: parseRoadmap(a.texto) }));
  const tracks = leidas.map((l) => summarizeTrack(l.parsed, { file: l.a.file, today, detail }));
  const warnings = leidas.flatMap((l) => l.parsed.warnings.map((w) => ({ file: l.a.file, line: w.line, message: w.message })));
  return {
    schema: SNAPSHOT_SCHEMA,
    generated_at: o.generated_at ?? `${today}T10:00:00-06:00`,
    today,
    detail,
    reader: { name: READER_NAME, version: READER_VERSION, format: ROADMAP_FORMAT },
    ...(o.commit !== undefined ? { commit: o.commit } : {}),
    project: summarizeProject(nombre, tracks),
    tracks,
    warnings,
  };
}

export const ROADMAP_WEB = `---
proyecto: Tienda Ceiba
pista: Web
alcance: definido
---

# ROADMAP — Tienda Ceiba

> **Meta (100 %):** Tienda en línea con catálogo y carrito.

## H0 — Catálogo [límite 2026-11-30]
- [x] Listado de productos
- [x] Ficha de producto

## H1 — Carrito [límite 2027-01-20]
- [x] Agregar al carrito
- [ ] Resumen de compra
- [ ] Cupones de descuento (peso 2)
- [ ] Revisión legal de términos [externo]
`;

export const ROADMAP_PAGOS = `---
proyecto: Tienda Ceiba
pista: Pagos
alcance: definido
---

# ROADMAP — Pagos

> **Meta (100 %):** Cobrar con tarjeta.

## H0 — Pasarela [límite 2026-12-30 firme]
- [x] Cuenta de pruebas
- [ ] Webhook de pago confirmado
- [ ] Reembolsos
`;

export const ROADMAP_TESIS = `---
proyecto: Tesis Sismo
Estado: activo
---

# ROADMAP — Tesis Sismo

## H2 — Capítulo 3 [límite 2027-02-15]
- [x] Revisión bibliográfica
- [ ] Visto bueno de la asesora [externo]

## H3 — Capítulo 4
- [ ] Redactar la metodología
- [ ] Figuras (peso 0,5)
`;

export const IDL = { tienda: idDe("tienda"), tesis: idDe("tesis") };

export const snapTienda = snapshotDeRoadmaps(
  "Tienda Ceiba",
  [
    { file: "web/ROADMAP.md", texto: ROADMAP_WEB },
    { file: "pagos/ROADMAP.md", texto: ROADMAP_PAGOS },
  ],
  { detail: "full", commit: "b77c2d0" },
);

export const snapTesis = snapshotDeRoadmaps("Tesis Sismo", [{ file: "ROADMAP.md", texto: ROADMAP_TESIS }], { detail: "summary" });

export const tiendaLector = proyecto({ id: IDL.tienda, name: "Tienda Ceiba", snapshot: snapTienda, last_seen_at: vistoHace(1) });
export const tesisLector = proyecto({ id: IDL.tesis, name: "Tesis Sismo", snapshot: snapTesis, last_seen_at: vistoHace(1) });

export function tableroLector(login = "ana-dev") {
  return board([tiendaLector, tesisLector], login);
}
