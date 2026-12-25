import { readWeights, type Matrix } from "./weights.ts";

/** Clinical BiLSTM of the thesis: word and capitalization embeddings, two layers and a softmax. */

type Header = {
  clases: string[];
  mayus: Record<string, number>;
  vocabulario: string[];
  largo: number;
};

type Cell = { W: Matrix; U: Matrix; b: Matrix };

function capitalization(word: string): string {
  if (/\p{N}/u.test(word)) return "has_digit";
  const letters = [...word].filter((c) => /\p{L}/u.test(c));
  if (!letters.length) return /[\p{L}\p{N}]/u.test(word) ? "other" : "punctuation";
  const lower = (c: string) => /\p{Lowercase}/u.test(c);
  const upper = (c: string) => /\p{Uppercase}/u.test(c);
  if (letters.every(lower)) return "all_lower";
  if (letters.every(upper)) return "all_upper";
  return upper(letters[0]) && letters.slice(1).every(lower) ? "initial_upper" : "mixed_case";
}

const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

/** One direction of a Keras LSTM. Gates come in the order input, forget, cell, output. */
function run(x: Float32Array, n: number, { W, U, b }: Cell, backward: boolean): Float32Array {
  const inputs = W.rows;
  const units = U.rows;
  const gates = units * 4;
  const out = new Float32Array(n * units);
  const cell = new Float32Array(units);
  let h = new Float32Array(units);
  const z = new Float32Array(gates);
  for (let step = 0; step < n; step++) {
    const t = backward ? n - 1 - step : step;
    z.set(b.data);
    for (let i = 0; i < inputs; i++) {
      const v = x[t * inputs + i];
      if (v === 0) continue;
      const row = i * gates;
      for (let g = 0; g < gates; g++) z[g] += v * W.data[row + g];
    }
    for (let i = 0; i < units; i++) {
      const v = h[i];
      const row = i * gates;
      for (let g = 0; g < gates; g++) z[g] += v * U.data[row + g];
    }
    const next = out.subarray(t * units, (t + 1) * units);
    for (let u = 0; u < units; u++) {
      cell[u] = sigmoid(z[units + u]) * cell[u] + sigmoid(z[u]) * Math.tanh(z[2 * units + u]);
      next[u] = sigmoid(z[3 * units + u]) * Math.tanh(cell[u]);
    }
    h = next as Float32Array<ArrayBuffer>;
  }
  return out;
}

function both(x: Float32Array, n: number, forward: Cell, backward: Cell): Float32Array {
  const a = run(x, n, forward, false);
  const b = run(x, n, backward, true);
  const units = a.length / n;
  const out = new Float32Array(n * units * 2);
  for (let t = 0; t < n; t++) {
    out.set(a.subarray(t * units, (t + 1) * units), t * units * 2);
    out.set(b.subarray(t * units, (t + 1) * units), (t * 2 + 1) * units);
  }
  return out;
}

export function loadBilstm(buffer: ArrayBuffer) {
  const file = readWeights<Header>(buffer);
  const vocabulary = new Map(file.vocabulario.map((word, i) => [word, i]));
  const words = file.matrix("palabras");
  const caps = file.matrix("mayus");
  const cell = (name: string): Cell => ({
    W: file.matrix(`${name}w`),
    U: file.matrix(`${name}u`),
    b: file.matrix(`${name}b`),
  });
  const layers = [0, 1].map((i) => [cell(`forward${i}`), cell(`backward${i}`)]);
  const W = file.matrix("salidaW");
  const B = file.matrix("salidaB");
  const width = words.cols + caps.cols;

  function window(tokens: string[]): string[] {
    const n = tokens.length;
    let x: Float32Array = new Float32Array(n * width);
    tokens.forEach((token, t) => {
      const word = vocabulary.get(token.normalize("NFC").toLowerCase()) ?? 1;
      const cap = file.mayus[capitalization(token)] ?? 0;
      x.set(words.data.subarray(word * words.cols, (word + 1) * words.cols), t * width);
      x.set(caps.data.subarray(cap * caps.cols, (cap + 1) * caps.cols), t * width + words.cols);
    });
    for (const [forward, backward] of layers) x = both(x, n, forward, backward);
    return tokens.map((_, t) => {
      let best = -Infinity;
      let label = 0;
      for (let c = 0; c < W.cols; c++) {
        let sum = B.data[c];
        for (let i = 0; i < W.rows; i++) sum += x[t * W.rows + i] * W.data[i * W.cols + c];
        if (sum > best) [best, label] = [sum, c];
      }
      return file.clases[label];
    });
  }

  /** The network was trained with notes of up to `largo` tokens, so longer ones go in pieces. */
  return function tag(tokens: string[]): string[] {
    const tags: string[] = [];
    for (let i = 0; i < tokens.length; i += file.largo)
      tags.push(...window(tokens.slice(i, i + file.largo)));
    return tags;
  };
}
