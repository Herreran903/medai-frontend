import { readZip } from "./zip.ts";

export const ACCEPTED = ".txt,.docx";

const MAX_BYTES = 5_000_000;

/** Text of a note file. It is read here, in the browser, and never uploaded. */
export async function readNoteFile(file: File): Promise<string> {
  const kind = file.name.toLowerCase().split(".").at(-1);
  if (file.size > MAX_BYTES) throw new Error(`${file.name} pasa de 5 MB.`);
  if (kind === "txt") {
    const bytes = await file.arrayBuffer();
    // Old hospital exports are often Windows-1252.
    const text = new TextDecoder("utf-8").decode(bytes);
    return (text.includes("\ufffd") ? new TextDecoder("windows-1252").decode(bytes) : text).trim();
  }
  if (kind === "docx") {
    const xml = await readZip(await file.arrayBuffer(), "word/document.xml");
    if (!xml) throw new Error(`No se pudo leer ${file.name}.`);
    const page = new DOMParser().parseFromString(xml, "application/xml");
    return [...page.getElementsByTagName("w:p")]
      .map((p) =>
        [...p.getElementsByTagName("*")]
          .map((n) =>
            n.nodeName === "w:t" ? n.textContent : /^w:(tab|br)$/.test(n.nodeName) ? " " : ""
          )
          .join("")
      )
      .join("\n")
      .trim();
  }
  if (kind === "pdf" || kind === "doc")
    throw new Error(
      `${file.name} no se puede abrir aquí. Guárdalo como DOCX o TXT, o pega el texto.`
    );
  throw new Error(`${file.name} no es una nota. Usa un archivo TXT o DOCX.`);
}
