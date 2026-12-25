import assert from "node:assert/strict";
import { test } from "node:test";
import { airAt, pulseAt, readVitals } from "./breath.ts";
import { shiftEntities } from "./shift.ts";
import type { Entity } from "./types.ts";

const entity = (type: string, code: string, start = 0, end = 1): Entity => ({
  type,
  text: code,
  code,
  start,
  end,
});

test("the monitor follows the note", () => {
  const vitals = readVitals([
    entity("FC", "80"),
    entity("FC", "92"),
    entity("I_E", "1:3"),
    entity("FR", "14/20"),
  ]);
  assert.equal(vitals.heart, 92);
  assert.equal(vitals.inhale, 0.25);
  assert.equal(vitals.rate, 14);
  assert.deepEqual([...vitals.read].sort(), ["FC", "FR", "I_E"]);
});

test("impossible values leave the calm default", () => {
  const vitals = readVitals([entity("FC", "9200"), entity("FR", "x"), entity("I_E", "0:0")]);
  assert.deepEqual([vitals.heart, vitals.rate, vitals.read.size], [70, 13, 0]);
});

test("a breath starts and ends empty, and a beat has one peak", () => {
  assert.ok(airAt(0, 0.33) < 0.01 && airAt(0.3, 0.33) > 0.98 && airAt(0.999, 0.33) < 0.02);
  for (const rate of [45, 92, 180]) {
    const line = Array.from({ length: 2000 }, (_, i) => pulseAt(i / 2000, rate));
    const peaks = line.filter((v, i) => v > 0.6 && v > line[i - 1] && v >= line[i + 1]);
    assert.equal(peaks.length, 1, `${rate}`);
  }
});

test("marks follow the text while someone types", () => {
  const before = "PEEP 8 y FR 14";
  const marks = [entity("PEEP", "8", 0, 6), entity("FR", "14", 9, 14)];
  assert.deepEqual(
    shiftEntities(marks, before, "PEEP 8 cmH2O y FR 14").map((e) => [e.start, e.end]),
    [
      [0, 6],
      [15, 20],
    ]
  );
  assert.deepEqual(
    shiftEntities(marks, before, "PEEP 9 y FR 14").map((e) => e.type),
    ["FR"]
  );
});
