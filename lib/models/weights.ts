/** Reads the files written by `scripts/exportar_modelos.py`: a JSON header plus float16 weights. */

export type Matrix = { data: Float32Array; rows: number; cols: number };

export type WeightFile<H> = H & { matrix: (name: string) => Matrix };

/** float16 -> float32 table, built once. Float16Array is still missing in some browsers. */
let table: Float32Array | null = null;

function halfTable(): Float32Array {
  if (table) return table;
  table = new Float32Array(65536);
  for (let i = 0; i < 65536; i++) {
    const sign = i & 0x8000 ? -1 : 1;
    const exponent = (i >> 10) & 0x1f;
    const fraction = i & 0x3ff;
    table[i] =
      exponent === 0
        ? sign * 2 ** -14 * (fraction / 1024)
        : sign * 2 ** (exponent - 15) * (1 + fraction / 1024);
  }
  return table;
}

export function readWeights<H>(buffer: ArrayBuffer): WeightFile<H> {
  const length = new DataView(buffer).getUint32(0, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 4, length))) as H & {
    matrices: Record<string, number[]>;
  };
  const half = new Uint16Array(buffer, 4 + length);
  const lookup = halfTable();
  return {
    ...header,
    matrix(name) {
      const [start, ...shape] = header.matrices[name];
      const size = shape.reduce((a, b) => a * b, 1);
      const data = new Float32Array(size);
      for (let i = 0; i < size; i++) data[i] = lookup[half[start + i]];
      const cols = shape.length > 1 ? shape[shape.length - 1] : 1;
      return { data, rows: size / cols, cols };
    },
  };
}
