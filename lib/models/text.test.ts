import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeValue, toEntities, tokenize } from "./text.ts";

const read = (text: string, tags: string[]) =>
  toEntities(text, tokenize(text), tags).map((e) => [e.type, e.text, e.code]);

test("keeps the place of every word", () => {
  const text = "FiO2 60%, PA 118/64";
  for (const t of tokenize(text)) assert.equal(text.slice(t.start, t.end), t.text);
  assert.equal(tokenize(text).length, 8);
});

test("joins the tags of an entity", () => {
  assert.deepEqual(
    read("PEEP 8 cmH2O y FR 14", ["B-PEEP", "I-PEEP", "I-PEEP", "O", "B-FR", "I-FR"]),
    [
      ["PEEP", "PEEP 8 cmH2O", "8"],
      ["FR", "FR 14", "14"],
    ]
  );
});

test("completes a number that was cut at the decimal point", () => {
  assert.deepEqual(
    read("PH 7.36, T 37,4", ["B-PH", "I-PH", "O", "B-PH", "O", "B-TEMP", "I-TEMP", "O", "O"]),
    [
      ["PH", "PH 7.36", "7.36"],
      ["TEMP", "T 37,4", "37.4"],
    ]
  );
});

test("drops a name that came without its number", () => {
  assert.deepEqual(read("pH: alto, HCO3", ["B-PH", "I-PH", "O", "O", "B-HCO3"]), []);
});

test("takes the value out of an entity", () => {
  const cases: [string, string, string][] = [
    ["PaCO2 44 mmHg", "PACO2", "44"],
    ["PaCO2: 44", "PACO2", "44"],
    ["HCO3 24", "HCO3", "24"],
    ["FiO2 al 60%", "FIO2", "60"],
    ["BE -1.2", "BE", "-1.2"],
    ["TA 118 / 64 mmHg", "PA", "118/64"],
    ["relación I:E 1:2", "I_E", "1:2"],
    ["VT420", "VT", "420"],
    ["65 años", "EDAD", "65"],
    ["modo AC/VC", "MODO", "AC/VC"],
    ["en posición semifowler", "POSTURA", "semifowler"],
    ["decúbito supino", "POSTURA", "decúbito supino"],
    ["SDRA severo", "DX", "SDRA severo"],
  ];
  for (const [text, type, value] of cases) assert.equal(normalizeValue(text, type), value, text);
});
