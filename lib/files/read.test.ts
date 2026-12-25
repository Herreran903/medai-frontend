import assert from "node:assert/strict";
import { test } from "node:test";
import { readDoc } from "./doc.ts";
import { readPdf } from "./pdf.ts";
import { readNoteFile } from "./read.ts";

const latin = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

async function deflate(text: string) {
  const stream = new Blob([latin(text)]).stream().pipeThrough(new CompressionStream("deflate"));
  return String.fromCharCode(...new Uint8Array(await new Response(stream).arrayBuffer()));
}

/** The smallest PDF with one page. */
async function pdf(content: string, extra = "") {
  const body = await deflate(content);
  return latin(
    `%PDF-1.4
1 0 obj <</Type /Catalog /Pages 2 0 R>> endobj
2 0 obj <</Type /Pages /Kids [3 0 R] /Count 1>> endobj
3 0 obj <</Type /Page /Parent 2 0 R /MediaBox [0 0 400 400] /Contents 4 0 R
/Resources <</Font <</F1 5 0 R>>>>>> endobj
4 0 obj <</Length ${body.length} /Filter /FlateDecode>> stream
${body}
endstream endobj
5 0 obj <</Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding>> endobj
trailer <</Root 1 0 R /Size 6 ${extra}>>
%%EOF`
  ).buffer;
}

/** The smallest Word 97 file, with every stream in full sectors. */
function doc(text: string, flags = 0x200) {
  const SECTOR = 512;
  const file = new DataView(new ArrayBuffer(SECTOR * 19));
  const chain = (from: number, count: number) => {
    for (let i = 0; i < count; i++)
      file.setUint32(SECTOR + (from + i) * 4, i === count - 1 ? 0xfffffffe : from + i + 1, true);
  };
  file.setUint32(0, 0xd0cf11e0);
  file.setUint32(4, 0xa1b11ae1);
  file.setUint16(30, 9, true);
  file.setUint16(32, 6, true);
  file.setUint32(48, 1, true);
  file.setUint32(56, 4096, true);
  file.setUint32(60, 0xfffffffe, true);
  file.setUint32(68, 0xfffffffe, true);
  for (let i = 0; i < 109; i++) file.setUint32(76 + i * 4, i ? 0xffffffff : 0, true);
  chain(0, 1);
  chain(1, 1);
  chain(2, 8);
  chain(10, 8);
  const entry = (i: number, name: string, start: number, size: number) => {
    const at = SECTOR * 2 + i * 128;
    [...name].forEach((c, k) => file.setUint16(at + k * 2, c.charCodeAt(0), true));
    file.setUint16(at + 64, (name.length + 1) * 2, true);
    file.setUint32(at + 116, start, true);
    file.setUint32(at + 120, size, true);
  };
  entry(0, "Root Entry", 0xfffffffe, 0);
  entry(1, "WordDocument", 2, 4096);
  entry(2, "1Table", 10, 4096);
  const main = SECTOR * 3;
  const table = SECTOR * 11;
  file.setUint16(main, 0xa5ec, true);
  file.setUint16(main + 10, flags, true);
  file.setUint32(main + 0x4c, text.length, true);
  file.setUint32(main + 0x1a2, 0, true);
  [...text].forEach((c, i) => file.setUint16(main + 1024 + i * 2, c.charCodeAt(0), true));
  file.setUint8(table, 2);
  file.setUint32(table + 1, 16, true);
  file.setUint32(table + 9, text.length, true);
  file.setUint32(table + 15, 1024, true);
  return file.buffer;
}

test("a PDF keeps its accents and joins the lines cut by the margin", async () => {
  const text = await readPdf(
    await pdf(
      "BT /F1 12 Tf 40 300 Td (Neumon\\355a, FC 92 y) Tj 0 -14 Td [(PE) 20 (EP 8)] TJ 0 -40 Td (Dx: sepsis) Tj ET"
    )
  );
  assert.deepEqual(text.split(/\n+/), ["Neumonía, FC 92 y PEEP 8", "Dx: sepsis"]);
});

test("a picture inside the text of a PDF is skipped", async () => {
  const picture = "BI /W 4 /H 1 /BPC 8 /CS /G ID \xa0(\xa0< EI";
  const text = await readPdf(await pdf(`${picture} BT /F1 12 Tf 40 300 Td (FC 92) Tj ET`));
  assert.equal(text, "FC 92");
});

test("a PDF without text or with a password says so", async () => {
  assert.equal(await readPdf(await pdf("0 0 200 200 re f")), "");
  await assert.rejects(pdf("", "/Encrypt 9 0 R").then(readPdf), /locked/);
});

test("an old Word file is read", () => {
  assert.equal(readDoc(doc("Neumonía\rFC 92")), "Neumonía\nFC 92");
  assert.throws(() => readDoc(doc("FC 92", 0x300)), /locked/);
  assert.equal(readDoc(latin("no es un documento").buffer), null);
});

test("each kind of file ends as a note or as a clear message", async () => {
  const read = (body: BlobPart, name: string) => readNoteFile(new File([body], name));
  assert.equal((await read("FC 92", "a.txt")).trim(), "FC 92");
  assert.equal((await read(latin("Neumon\xeda"), "vieja.txt")).trim(), "Neumonía");
  assert.equal(await read(doc("FC 92"), "a.DOC"), "FC 92");
  assert.equal(await read(await pdf("BT /F1 12 Tf 40 300 Td (FC 92) Tj ET"), "a.pdf"), "FC 92");
  await assert.rejects(async () => read(await pdf("0 0 9 9 re f"), "foto.pdf"), /es una imagen/);
  await assert.rejects(async () => read(await pdf("", "/Encrypt 9 0 R"), "b.pdf"), /contraseña/);
  await assert.rejects(read("nada", "roto.pdf"));
  await assert.rejects(read("nada", "roto.doc"), /No se pudo leer/);
  await assert.rejects(read("nada", "foto.png"), /Word, PDF o TXT/);
});
