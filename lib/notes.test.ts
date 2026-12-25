import assert from "node:assert/strict";
import { test } from "node:test";
import { byEpisode, createNote, isUsed, pack, showDate, unpack } from "./notes.ts";

const note = (id: number, episode = "", date = "", text = "FC 92 lpm") => ({
  ...createNote(id, `Nota ${id}`, text),
  episode,
  date,
});

test("a saved note comes back with its episode, date and time", () => {
  const [back] = unpack(pack([note(7, "A-1", "2026-03-02T08:15")]));
  assert.deepEqual(back, note(7, "A-1", "2026-03-02T08:15"));
});

test("samples and empty notes are not saved", () => {
  const empty = createNote(1, "Nota 1", "  ");
  assert.equal(isUsed(empty), false);
  assert.equal(pack([empty, { ...note(2), sample: true }]), "[]");
});

test("damaged storage does not break the page", () => {
  for (const saved of [null, "", "{", "3", "null", '[null,{"id":"x"},{"id":1}]'])
    assert.deepEqual(unpack(saved), []);
  assert.equal(unpack('[{"id":1,"text":"a","date":"ayer"}]')[0].date, "");
});

test("each episode has its notes in order of time", () => {
  const groups = byEpisode([
    note(1, "B", "2026-03-03T08:00"),
    note(2),
    note(3, "A"),
    note(4, "A", "2026-03-02T20:00"),
    note(5, " A ", "2026-03-02T08:00"),
  ]);
  assert.deepEqual(
    groups.map((g) => [g.episode, ...g.notes.map((n) => n.id)]),
    [
      ["", 2],
      ["B", 1],
      ["A", 5, 4, 3],
    ]
  );
});

test("the date is shown with the month in letters", () => {
  assert.match(showDate("2026-03-02T08:15"), /^2 mar 2026, 8:15/);
  assert.equal(showDate(""), "");
});
