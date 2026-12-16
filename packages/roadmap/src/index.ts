/** Versión del formato de ROADMAP que implementa este lector (spec/roadmap-v1.md). */
export const ROADMAP_FORMAT = "roadmap/v1";

/** Versión del snapshot que produce este lector (spec/snapshot-v1.schema.json). */
export const SNAPSHOT_SCHEMA = "kairos.snapshot/v1";

export { parseRoadmap, isValidDate } from "./parse.js";
export { roundHalfEven, summarizeProject, summarizeTrack, type SummarizeOptions } from "./summarize.js";
export type * from "./types.js";
