import { readZip } from "./zip.ts";

export const ACCEPTED = ".txt,.docx,.doc,.pdf";

const MAX_BYTES = 10_000_000;

const failed = (file: File) => `No se pudo leer ${file.name}. Copia el texto y pégalo aquí.`;

/** Text of a note file. It is read here, in the browser, and never uploaded. */
export async function readNoteFile(file: File): Promise<string> {
  const kind = file.name.toLowerCase().split(".").at(-1);
  if (file.size > MAX_BYTES) throw new Error(`${file.name} pasa de 10 MB.`);
  if (kind === "txt") {
    const bytes = await file.arrayBuffer();
    // Old hospital exports are often Windows-1252.
    const text = new TextDecoder("utf-8").decode(bytes);
    return (text.includes("\ufffd") ? new TextDecoder("windows-1252").decode(bytes) : text).trim();
  }
  if (kind === "docx") {
    const xml = await readZip(await file.arrayBuffer(), "word/document.xml");
    if (!xml) throw new Error(failed(file));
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
  if (kind === "pdf" || kind === "doc") {
    const bytes = await file.arrayBuffer();
    let text: string | null;
    try {
      text =
        kind === "pdf"
          ? await (await import("./pdf.ts")).readPdf(bytes)
          : (await import("./doc.ts")).readDoc(bytes);
    } catch (problem) {
      const locked = (problem as Error).message === "locked";
      throw new Error(
        locked ? `${file.name} tiene contraseña. Quítasela y vuelve a subirlo.` : failed(file)
      );
    }
    if (text === null) throw new Error(failed(file));
    if (!text)
      throw new Error(
        `${file.name} es una imagen, no tiene texto que se pueda leer. Escribe la nota o pégala.`
      );
    return text;
  }
  throw new Error(`${file.name} no es una nota. Usa un archivo Word, PDF o TXT.`);
}
