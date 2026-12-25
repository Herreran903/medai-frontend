/** Just enough of the ZIP format to open a .docx and to write an .xlsx. */

export async function readZip(buffer: ArrayBuffer, wanted: string): Promise<string | null> {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) return null;
  let at = view.getUint32(end + 16, true);
  for (let i = view.getUint16(end + 10, true); i > 0; i--) {
    const [size, nameSize, extra, comment] = [20, 28, 30, 32].map((o) =>
      o === 20 ? view.getUint32(at + o, true) : view.getUint16(at + o, true)
    );
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameSize));
    if (name === wanted) {
      const local = view.getUint32(at + 42, true);
      const from = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
      const packed = new Blob([new Uint8Array(buffer, from, size)]);
      if (view.getUint16(at + 10, true) === 0) return packed.text();
      return new Response(
        packed.stream().pipeThrough(new DecompressionStream("deflate-raw"))
      ).text();
    }
    at += 46 + nameSize + extra + comment;
  }
  return null;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});

const crc32 = (bytes: Uint8Array) =>
  (bytes.reduce((crc, byte) => CRC[(crc ^ byte) & 255] ^ (crc >>> 8), 0xffffffff) ^ 0xffffffff) >>>
  0;

/** Packs text files without compressing them. */
export function writeZip(files: Record<string, string>): Uint8Array<ArrayBuffer> {
  const encoder = new TextEncoder();
  const body: number[][] = [];
  const index: number[][] = [];
  const parts: Uint8Array[] = [];
  let offset = 0;
  const u16 = (n: number) => [n & 255, (n >> 8) & 255];
  const u32 = (n: number) => [...u16(n & 0xffff), ...u16(n >>> 16)];
  for (const [path, text] of Object.entries(files)) {
    const name = encoder.encode(path);
    const data = encoder.encode(text);
    // Version, UTF-8 names, stored, a fixed date, checksum, sizes and name length.
    const common = [
      ...[20, 0, 0, 8, 0, 0, 0, 0, 0x21, 0x5c],
      ...u32(crc32(data)),
      ...u32(data.length),
      ...u32(data.length),
      ...u16(name.length),
      ...u16(0),
    ];
    body.push([...u32(0x04034b50), ...common, ...name]);
    parts.push(data);
    index.push([
      ...u32(0x02014b50),
      20,
      0,
      ...common,
      ...u16(0),
      ...u16(0),
      ...u16(0),
      ...u32(0),
      ...u32(offset),
      ...name,
    ]);
    offset += body.at(-1)!.length + data.length;
  }
  const directory = index.flat();
  const count = u16(index.length);
  const tail = [
    ...directory,
    ...u32(0x06054b50),
    0,
    0,
    0,
    0,
    ...count,
    ...count,
    ...u32(directory.length),
    ...u32(offset),
    0,
    0,
  ];
  const out = new Uint8Array(offset + tail.length);
  let at = 0;
  body.forEach((head, i) => {
    out.set(head, at);
    out.set(parts[i], at + head.length);
    at += head.length + parts[i].length;
  });
  out.set(tail, at);
  return out;
}
