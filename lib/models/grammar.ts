import { embedKeys, stringId } from "./hash.ts";
import { readWeights, type Matrix } from "./weights.ts";

/**
 * Part of speech tagger. It is spaCy's es_core_news_sm (tok2vec + morphologizer) rewritten for the
 * browser, because the CRF was trained with its tags as features.
 */

const WIDTH = 96;
const PIECES = 3;
const SEEDS = [8, 9, 10, 11, 12, 13];

type Header = { clases: string[]; normas: Record<string, string> };

/** Same shape string spaCy builds: X, x and d, with runs cut at four. */
function wordShape(word: string): string {
  if (word.length >= 100) return "LONG";
  let shape = "";
  let last = "";
  let run = 0;
  for (const ch of word) {
    const kind = /\p{L}/u.test(ch)
      ? /\p{Lu}/u.test(ch)
        ? "X"
        : "x"
      : /\p{Nd}/u.test(ch)
        ? "d"
        : ch;
    run = kind === last ? run + 1 : 0;
    last = kind;
    if (run < 4) shape += kind;
  }
  return shape;
}

/** Maxout over three pieces, followed by layer normalization. */
function maxoutNorm(x: Float32Array, n: number, W: Matrix, b: Matrix, G: Matrix, bias: Matrix) {
  const inputs = W.cols;
  const out = new Float32Array(n * WIDTH);
  for (let t = 0; t < n; t++) {
    const from = t * inputs;
    let mean = 0;
    for (let o = 0; o < WIDTH; o++) {
      let best = -Infinity;
      for (let p = 0; p < PIECES; p++) {
        const row = o * PIECES + p;
        const w = row * inputs;
        let sum = b.data[row];
        for (let i = 0; i < inputs; i++) sum += W.data[w + i] * x[from + i];
        if (sum > best) best = sum;
      }
      out[t * WIDTH + o] = best;
      mean += best;
    }
    mean /= WIDTH;
    let variance = 0;
    for (let o = 0; o < WIDTH; o++) variance += (out[t * WIDTH + o] - mean) ** 2;
    const scale = 1 / Math.sqrt(variance / WIDTH + 1e-8);
    for (let o = 0; o < WIDTH; o++) {
      const at = t * WIDTH + o;
      out[at] = (out[at] - mean) * scale * G.data[o] + bias.data[o];
    }
  }
  return out;
}

export function loadGrammar(buffer: ArrayBuffer) {
  const file = readWeights<Header>(buffer);
  const tables = SEEDS.map((_, i) => file.matrix(`tabla${i}`));
  const layers = [0, 1, 2, 3, 4].map((i) => ({
    W: file.matrix(`maxW${i}`),
    b: file.matrix(`maxB${i}`),
    G: file.matrix(`normG${i}`),
    bias: file.matrix(`normB${i}`),
  }));
  const outW = file.matrix("salidaW");
  const outB = file.matrix("salidaB");
  const cache = new Map<string, Float32Array>();

  /** The six feature vectors of a word, side by side. */
  function embed(word: string): Float32Array {
    const known = cache.get(word);
    if (known) return known;
    const chars = [...word];
    const ids = [
      stringId(file.normas[word] ?? word.toLowerCase()),
      stringId(chars[0]),
      stringId(chars.slice(-3).join("")),
      stringId(wordShape(word)),
      1n,
      0n,
    ];
    const vector = new Float32Array(SEEDS.length * WIDTH);
    ids.forEach((id, column) => {
      const table = tables[column];
      for (const key of embedKeys(id, SEEDS[column])) {
        const row = (key % table.rows) * WIDTH;
        for (let i = 0; i < WIDTH; i++) vector[column * WIDTH + i] += table.data[row + i];
      }
    });
    cache.set(word, vector);
    return vector;
  }

  return function tag(words: string[]): string[] {
    const n = words.length;
    const embedded = new Float32Array(n * SEEDS.length * WIDTH);
    words.forEach((word, t) => embedded.set(embed(word), t * SEEDS.length * WIDTH));
    let x = maxoutNorm(embedded, n, layers[0].W, layers[0].b, layers[0].G, layers[0].bias);
    for (const layer of layers.slice(1)) {
      const window = new Float32Array(n * 3 * WIDTH);
      for (let t = 0; t < n; t++)
        for (let k = -1; k <= 1; k++)
          if (t + k >= 0 && t + k < n)
            window.set(x.subarray((t + k) * WIDTH, (t + k + 1) * WIDTH), (t * 3 + k + 1) * WIDTH);
      const y = maxoutNorm(window, n, layer.W, layer.b, layer.G, layer.bias);
      for (let i = 0; i < y.length; i++) y[i] += x[i];
      x = y;
    }
    return words.map((_, t) => {
      let best = -Infinity;
      let label = 0;
      for (let c = 0; c < outW.rows; c++) {
        let sum = outB.data[c];
        for (let i = 0; i < WIDTH; i++) sum += outW.data[c * WIDTH + i] * x[t * WIDTH + i];
        if (sum > best) [best, label] = [sum, c];
      }
      return file.clases[label];
    });
  };
}
