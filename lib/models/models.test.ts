import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { SAMPLES } from "../samples.ts";
import { loadBilstm } from "./bilstm.ts";
import { loadCrf } from "./crf.ts";
import { loadGrammar } from "./grammar.ts";
import { toEntities, tokenize } from "./text.ts";

const file = (name: string) =>
  readFileSync(new URL(`../../public/modelos/${name}`, import.meta.url));
const buffer = (name: string) => new Uint8Array(file(name)).buffer;

const models = {
  crf: loadCrf(JSON.parse(file("crf.json").toString()), loadGrammar(buffer("gramatica.bin"))),
  bilstm: loadBilstm(buffer("bilstm.bin")),
};

const expected = [
  { MODO: "AC/VC", FIO2: "60", PEEP: "8", FR: "14", VT: "420", FC: "92", PA: "118/64", PH: "7.36" },
  { MODO: "PSV", FIO2: "40", PEEP: "5", FR: "18", VT: "390", FC: "88", PA: "120/68", PH: "7.41" },
  {
    MODO: "AC/VC",
    FIO2: "90",
    PEEP: "14",
    FR: "28",
    VT: "380",
    FC: "112",
    PA: "98/56",
    PH: "7.24",
  },
];

for (const [name, tag] of Object.entries(models))
  test(`${name} reads the examples`, () => {
    SAMPLES.forEach(({ text }, i) => {
      const tokens = tokenize(text);
      const entities = toEntities(text, tokens, tag(tokens.map((t) => t.text)));
      for (const [type, value] of Object.entries(expected[i]))
        assert.equal(entities.findLast((e) => e.type === type)?.code, value, `${name} ${type}`);
      assert.ok(entities.some((e) => e.type === "DX"));
      for (const e of entities) assert.equal(text.slice(e.start, e.end), e.text);
    });
  });

test("both models accept an odd note", () => {
  for (const tag of Object.values(models)) {
    assert.deepEqual(tag([]), []);
    assert.equal(tag(["🫁", "ñandú", "%"]).length, 3);
    assert.equal(tag(Array(2500).fill("PEEP")).length, 2500);
  }
});
