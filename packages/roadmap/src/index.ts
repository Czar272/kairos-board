/** Versión del formato de ROADMAP que implementa este lector (spec/roadmap-v1.md). */
export const ROADMAP_FORMAT = "roadmap/v1";

/** Versión del snapshot que produce este lector (spec/snapshot-v1.schema.json). */
export const SNAPSHOT_SCHEMA = "kairos.snapshot/v1";

/** Nombre del paquete del lector, para `reader.name` del snapshot. */
export const READER_NAME = "@kairos-board/roadmap";

/**
 * Versión del paquete, para `reader.version` del snapshot. Es un literal (diseño cli-h0, D6): no hay E/S al
 * arrancar y funciona igual desde src, desde dist o empaquetado. Una prueba la compara con package.json.
 */
export const READER_VERSION = "0.1.0";

export { parseRoadmap, isValidDate } from "./parse.js";
export { roundHalfEven, summarizeProject, summarizeTrack, type SummarizeOptions } from "./summarize.js";
export type * from "./types.js";
