import { ENTITIES } from "../entities.ts";
import type { Entity } from "../types.ts";
import { writeZip } from "./zip.ts";

export type NoteResult = { name: string; episode: string; date: string; entities: Entity[] };

type Cell = string | number | null;

const escape = (text: string) =>
  // Control characters are not allowed in XML.
  text
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");

const asNumber = (code: string | null): Cell =>
  code !== null && /^-?\d+(\.\d+)?$/.test(code) ? Number(code) : code;

function sheet(rows: Cell[][]): string {
  const widths = rows[0].map((_, c) =>
    Math.min(48, Math.max(8, ...rows.map((row) => String(row[c] ?? "").length + 2)))
  );
  const body = rows
    .map((row, r) => {
      const style = r === 0 ? ' s="1"' : "";
      const cells = row.map((cell) =>
        cell === null || cell === ""
          ? `<c${style}/>`
          : typeof cell === "number"
            ? `<c${style}><v>${cell}</v></c>`
            : `<c t="inlineStr"${style}><is><t xml:space="preserve">${escape(cell)}</t></is></c>`
      );
      return `<row>${cells.join("")}</row>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths
    .map((w, i) => `<col min="${i + 1}" max="${i + 1}" width="${w}" customWidth="1"/>`)
    .join("")}</cols><sheetData>${body}</sheetData></worksheet>`;
}

/** One sheet with a row per note and another with every finding and its place in the text. */
export function buildExcel(notes: NoteResult[]): Uint8Array<ArrayBuffer> {
  const values = (note: NoteResult, type: string) => {
    const found = note.entities.filter((e) => e.type === type).map((e) => e.code ?? e.text);
    const unique = [...new Set(found)];
    return unique.length > 1 ? unique.join(", ") : asNumber(unique[0] ?? null);
  };
  const summary: Cell[][] = [
    ["Nota", "Episodio", "Fecha", ...ENTITIES.map((e) => e.name)],
    ...notes.map((n) => [
      n.name,
      n.episode,
      n.date.replace("T", " "),
      ...ENTITIES.map((e) => values(n, e.type)),
    ]),
  ];
  const detail: Cell[][] = [
    ["Nota", "Tipo", "Texto", "Valor", "Inicio", "Fin"],
    ...notes.flatMap((n) =>
      n.entities.map((e) => [n.name, e.type, e.text, asNumber(e.code), e.start, e.end])
    ),
  ];
  const xml = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
  const office = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
  const main = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
  const pack = "http://schemas.openxmlformats.org/package/2006";
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml";
  return writeZip({
    "[Content_Types].xml": `${xml}<Types xmlns="${pack}/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="${type}.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="${type}.styles+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="${type}.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="${type}.worksheet+xml"/></Types>`,
    "_rels/.rels": `${xml}<Relationships xmlns="${pack}/relationships"><Relationship Id="r1" Type="${office}/officeDocument" Target="xl/workbook.xml"/></Relationships>`,
    "xl/workbook.xml": `${xml}<workbook xmlns="${main}" xmlns:r="${office}"><sheets><sheet name="Valores" sheetId="1" r:id="r1"/><sheet name="Hallazgos" sheetId="2" r:id="r2"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `${xml}<Relationships xmlns="${pack}/relationships"><Relationship Id="r1" Type="${office}/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="r2" Type="${office}/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="r3" Type="${office}/styles" Target="styles.xml"/></Relationships>`,
    "xl/styles.xml": `${xml}<styleSheet xmlns="${main}"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B6B69"/></patternFill></fill></fills><borders count="1"><border/></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="2"><xf/><xf fontId="1" fillId="2" applyFont="1" applyFill="1"/></cellXfs></styleSheet>`,
    "xl/worksheets/sheet1.xml": sheet(summary),
    "xl/worksheets/sheet2.xml": sheet(detail),
  });
}

export function downloadExcel(notes: NoteResult[]) {
  const type = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
  const url = URL.createObjectURL(new Blob([buildExcel(notes)], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download =
    notes.length > 1 ? "medai-notas.xlsx" : `medai-${notes[0].episode || "nota"}.xlsx`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
