/** Just enough of the old Word format (1997 to 2003) to read the text of a note. */

const END = 0xfffffff0;

/** The file is a small disk: sectors, a table that chains them and a directory. */
function openDisk(view: DataView) {
  const sector = 1 << view.getUint16(30, true);
  const place = (id: number) => (id + 1) * sector;
  const table: number[] = [];
  const addTable = (id: number) => {
    for (let i = 0; i < sector; i += 4) table.push(view.getUint32(place(id) + i, true));
  };
  for (let i = 0; i < 109; i++) {
    const id = view.getUint32(76 + i * 4, true);
    if (id < END) addTable(id);
  }
  for (let next = view.getUint32(68, true); next < END && table.length < view.byteLength; ) {
    for (let i = 0; i < sector - 4; i += 4) {
      const id = view.getUint32(place(next) + i, true);
      if (id < END) addTable(id);
    }
    next = view.getUint32(place(next) + sector - 4, true);
  }
  const chain = (start: number) => {
    const bytes: Uint8Array[] = [];
    for (let id = start; id < END && bytes.length <= table.length; id = table[id])
      bytes.push(
        new Uint8Array(view.buffer, place(id), Math.min(sector, view.byteLength - place(id)))
      );
    const out = new Uint8Array(bytes.length * sector);
    bytes.forEach((b, i) => out.set(b, i * sector));
    return out;
  };
  const directory = new DataView(chain(view.getUint32(48, true)).buffer);
  const files = new Map<string, { start: number; size: number }>();
  let root = 0;
  for (let at = 0; at < directory.byteLength; at += 128) {
    const length = directory.getUint16(at + 64, true);
    if (!length) continue;
    const name = new TextDecoder("utf-16le").decode(
      new Uint8Array(directory.buffer, at, Math.max(length - 2, 0))
    );
    const start = directory.getUint32(at + 116, true);
    if (at === 0) root = start;
    files.set(name, { start, size: directory.getUint32(at + 120, true) });
  }
  return (name: string): DataView | null => {
    const file = files.get(name);
    if (!file) return null;
    if (file.size >= view.getUint32(56, true))
      return new DataView(chain(file.start).buffer, 0, file.size);
    // Files under 4 KB live in smaller sectors inside another file.
    const small = chain(root);
    const next = new DataView(chain(view.getUint32(60, true)).buffer);
    const size = 1 << view.getUint16(32, true);
    const out = new Uint8Array(Math.ceil(file.size / size) * size);
    for (let id = file.start, at = 0; id < END && at < out.length; at += size) {
      out.set(small.subarray(id * size, (id + 1) * size), at);
      id = next.getUint32(id * 4, true);
    }
    return new DataView(out.buffer, 0, file.size);
  };
}

/** Null when the file is not a Word document. */
export function readDoc(buffer: ArrayBuffer): string | null {
  const view = new DataView(buffer);
  if (view.byteLength < 512 || view.getUint32(0) !== 0xd0cf11e0) return null;
  const open = openDisk(view);
  const main = open("WordDocument");
  const flags = main?.getUint16(10, true) ?? 0;
  const table = open(flags & 0x200 ? "1Table" : "0Table");
  if (!main || !table) return null;
  if (flags & 0x100) throw new Error("locked");
  let left = main.getUint32(0x4c, true);
  let at = main.getUint32(0x1a2, true);
  while (table.getUint8(at) === 1) at += 3 + table.getUint16(at + 1, true);
  const pieces = (table.getUint32(at + 1, true) - 4) / 12;
  const first = at + 5;
  let text = "";
  for (let i = 0; i < pieces && left > 0; i++) {
    const count = Math.min(
      table.getUint32(first + (i + 1) * 4, true) - table.getUint32(first + i * 4, true),
      left
    );
    left -= count;
    const where = table.getUint32(first + (pieces + 1) * 4 + i * 8 + 2, true);
    const narrow = (where & 0x40000000) !== 0;
    const start = narrow ? (where & 0x3fffffff) / 2 : where;
    text += new TextDecoder(narrow ? "windows-1252" : "utf-16le").decode(
      new Uint8Array(main.buffer, main.byteOffset + start, narrow ? count : count * 2)
    );
  }
  return (
    text
      // A field keeps its instruction before the text that is seen.
      .replace(/\x13[^\x13\x14\x15]*\x14?/g, "")
      .replace(/\x07+/g, "\n")
      .replace(/[\r\x0b\x0c]/g, "\n")
      .replace(/\x1e/g, "-")
      .replace(/[\x00-\x08\x0e-\x1f]/g, "")
      .trim()
  );
}
