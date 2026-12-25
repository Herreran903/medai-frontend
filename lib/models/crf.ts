import { loadGrammar } from "./grammar.ts";
import { ANCHOR_UNITS, GAZETTEERS } from "./clinical-words.ts";

/** Clinical CRF of the thesis. Features must match `word2features` in the ner-crf service. */

type CrfFile = { clases: string[]; pasos: number[][]; rasgos: Record<string, number[]> };

const DIGIT = /[\p{Nd}²³¹⁰⁴-⁹₀-₉]/u;
const isDigits = (w: string) => [...w].every((c) => DIGIT.test(c));
const isUpper = (w: string) => /\p{Uppercase}/u.test(w) && !/\p{Lowercase}/u.test(w);

const normalize = (word: string) =>
  word
    .toLowerCase()
    .trim()
    .replaceAll("²", "2")
    .replaceAll("°", "o")
    .replace(/^[.,;()[\]{}\\]+|[.,;()[\]{}\\]+$/g, "");

function compactShape(word: string): string {
  let shape = "";
  for (const ch of word) {
    const kind = DIGIT.test(ch)
      ? "d"
      : /\p{Uppercase}/u.test(ch)
        ? "X"
        : /\p{Lowercase}/u.test(ch)
          ? "x"
          : "/:.,%+-".includes(ch)
            ? ch
            : "o";
    if (shape.at(-1) !== kind) shape += kind;
  }
  return shape.slice(0, 10);
}

function anchorUnit(word: string): string | null {
  const w = normalize(word);
  for (const [unit, words] of Object.entries(ANCHOR_UNITS)) if (words.has(w)) return unit;
  if (w.endsWith("%")) return "saturation";
  return /^\d+(?:[.,]\d+)?:\d+(?:[.,]\d+)?$/.test(w) ? "ratio_ie" : null;
}

/** Names of the active features of word `i`. */
function features(words: string[], pos: string[], i: number): string[] {
  const active: string[] = ["bias"];
  const flag = (name: string, on: boolean) => on && active.push(name);
  const slice = (w: string, from: number, to?: number) => [...w].slice(from, to).join("");
  const groups = (w: string, prefix: string) => {
    const n = normalize(w);
    for (const [group, list] of Object.entries(GAZETTEERS))
      flag(`${prefix}gaz.${group}`, list.has(n));
  };

  const word = words[i];
  const hasDigit = DIGIT.test(word);
  active.push(
    `word.lower():${word.toLowerCase()}`,
    `word[-3:]:${slice(word, -3)}`,
    `word[-2:]:${slice(word, -2)}`,
    `word[:3]:${slice(word, 0, 3)}`,
    `word[:2]:${slice(word, 0, 2)}`,
    `shape.compact:${compactShape(word)}`,
    `pos:${pos[i]}`
  );
  flag("word.isupper()", isUpper(word));
  flag("word.isdigit()", isDigits(word));
  flag("word.has_digit", hasDigit);
  flag("word.has_hyphen", word.includes("-"));
  groups(word, "");

  for (const d of [-2, -1, 1, 2]) {
    const near = words[i + d];
    if (near === undefined) continue;
    const at = d > 0 ? `+${d}` : `${d}`;
    active.push(
      `${at}:pos:${pos[i + d]}`,
      `${at}:word.lower():${near.toLowerCase()}`,
      `${at}:word[-3:]:${slice(near, -3)}`
    );
    if (Math.abs(d) === 1) {
      active.push(`${at}:word[-2:]:${slice(near, -2)}`);
      flag(`${at}:word.isupper()`, isUpper(near));
      flag(`${at}:word.isdigit()`, isDigits(near));
      groups(near, `${at}:`);
    }
  }
  flag("BOS", i === 0);
  flag("EOS", i === words.length - 1);

  if (hasDigit) {
    let first = 0;
    for (let d = 1; d <= 3 && i + d < words.length; d++) {
      const unit = anchorUnit(words[i + d]);
      if (!unit) continue;
      active.push(`num.anchor.next.${unit}`);
      first ||= d;
    }
    flag(`num.anchor.next.d${first}`, first > 0);
  }
  return active;
}

export function loadCrf(file: CrfFile, grammar: ReturnType<typeof loadGrammar>) {
  const K = file.clases.length;
  const steps = Float64Array.from(file.pasos.flat());
  const weights = new Map(Object.entries(file.rasgos));

  return function tag(words: string[]): string[] {
    const n = words.length;
    if (!n) return [];
    const pos = grammar(words);
    const back = new Uint8Array(n * K);
    let score = new Float64Array(K);
    for (let t = 0; t < n; t++) {
      const state = new Float64Array(K);
      for (const name of new Set(features(words, pos, t))) {
        const pairs = weights.get(name);
        if (pairs) for (let i = 0; i < pairs.length; i += 2) state[pairs[i]] += pairs[i + 1];
      }
      if (t > 0)
        for (let to = 0; to < K; to++) {
          let best = -Infinity;
          for (let from = 0; from < K; from++) {
            const s = score[from] + steps[from * K + to];
            if (s > best) [best, back[t * K + to]] = [s, from];
          }
          state[to] += best;
        }
      score = state;
    }
    let label = score.indexOf(Math.max(...score));
    const path = new Array<string>(n);
    for (let t = n - 1; t >= 0; t--) {
      path[t] = file.clases[label];
      label = back[t * K + label];
    }
    return path;
  };
}
