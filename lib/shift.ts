import type { Entity } from "./types.ts";

/**
 * Moves the marks along with an edit so they stay on their words until the model answers again.
 * Entities touched by the edit are dropped.
 */
export function shiftEntities(entities: Entity[], before: string, after: string): Entity[] {
  if (before === after) return entities;
  const short = Math.min(before.length, after.length);
  let head = 0;
  while (head < short && before[head] === after[head]) head++;
  let tail = 0;
  while (tail < short - head && before.at(-1 - tail) === after.at(-1 - tail)) tail++;
  const delta = after.length - before.length;
  return entities.flatMap((e) => {
    if (e.end <= head) return [e];
    if (e.start >= before.length - tail)
      return [{ ...e, start: e.start + delta, end: e.end + delta }];
    return [];
  });
}
