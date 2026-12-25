import assert from "node:assert/strict";
import { test } from "node:test";
import { buildExcel } from "./excel.ts";
import { readZip, writeZip } from "./zip.ts";

test("a zip can be read back", async () => {
  const zip = writeZip({ "a.txt": "uno", "carpeta/ñ.txt": "dos & tres" });
  assert.equal(await readZip(zip.buffer, "carpeta/ñ.txt"), "dos & tres");
  assert.equal(await readZip(zip.buffer, "otro.txt"), null);
  assert.equal(
    await readZip(new TextEncoder().encode("no es un zip, solo es texto").buffer, "a"),
    null
  );
});

test("the Excel file has one row per note and escapes the text", async () => {
  const note = (name: string, code: string) => ({
    name,
    episode: "7",
    date: "2026-01-02",
    entities: [
      { type: "FC", text: `FC ${code}`, code, start: 0, end: 5 },
      { type: "DX", text: "a < b & c", code: "a < b & c", start: 6, end: 15 },
    ],
  });
  const excel = buildExcel([note("Uno", "92"), note("Dos", "88")]);
  const values = await readZip(excel.buffer, "xl/worksheets/sheet1.xml");
  assert.equal(values?.match(/<row>/g)?.length, 3);
  assert.match(values!, /<v>92<\/v>/);
  assert.match(values!, /a &lt; b &amp; c/);
  const detail = await readZip(excel.buffer, "xl/worksheets/sheet2.xml");
  assert.equal(detail?.match(/<row>/g)?.length, 5);
});
