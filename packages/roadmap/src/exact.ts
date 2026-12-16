import { decimalFromNumber, type Decimal } from "./decimal.js";
import type { Task, Track } from "./types.js";

/**
 * Valores exactos de los objetos que crea el lector, fuera de los objetos mismos, para que nunca lleguen al
 * snapshot ni cambien los tipos públicos. Si un objeto no está en el mapa (por ejemplo, viene de un JSON), se
 * reconstruye desde su `number`.
 */

const taskWeights = new WeakMap<Task, Decimal>();
const trackSums = new WeakMap<Track, { done: Decimal; total: Decimal }>();

export function setExactWeight(task: Task, weight: Decimal): void {
  taskWeights.set(task, weight);
}

export function exactWeight(task: Task): Decimal {
  return taskWeights.get(task) ?? decimalFromNumber(task.weight);
}

export function setExactSums(track: Track, sums: { done: Decimal; total: Decimal }): void {
  trackSums.set(track, sums);
}

export function exactSums(track: Track): { done: Decimal; total: Decimal } {
  return trackSums.get(track) ?? { done: decimalFromNumber(track.weight_done), total: decimalFromNumber(track.weight_total) };
}
