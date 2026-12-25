import type { Entity } from "../types.ts";

export type Token = { text: string; start: number; end: number };

/** Words and single symbols, with their place in the note. */
export function tokenize(text: string): Token[] {
  return [...text.matchAll(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu)].map((m) => ({
    text: m[0],
    start: m.index,
    end: m.index + m[0].length,
  }));
}

const WORDS = new Set(["DX", "POSTURA", "MODO", "EDAD"]);

/** Joins B-/I- tags into entities that point to the note. */
export function toEntities(text: string, tokens: Token[], tags: string[]): Entity[] {
  const entities: Entity[] = [];
  let last = 0;
  for (let i = 0; i < tags.length; ) {
    if (!/^[BI]-/.test(tags[i]) || tokens[i].start < last) {
      i++;
      continue;
    }
    const type = tags[i].slice(2);
    let j = i + 1;
    while (tags[j] === `I-${type}`) j++;
    const { start } = tokens[i];
    let { end } = tokens[j - 1];
    i = j;
    // The models sometimes stop at the decimal point and leave "7" out of "7.36".
    if (/\d/.test(text[end - 1])) end += /^[.,]\d+/.exec(text.slice(end, end + 8))?.[0].length ?? 0;
    const found = text.slice(start, end);
    // A name without its number, such as a lone "pH:", says nothing.
    if (!WORDS.has(type) && !/\d/.test(found.replace(/[a-z]+\d/gi, ""))) continue;
    last = end;
    entities.push({ type, text: found, start, end, code: normalizeValue(found, type) });
  }
  return entities;
}

/** The value inside an entity: "FiO2 40%" gives 40, "PA 120/80" gives 120/80, "modo AC" gives AC. */
export function normalizeValue(text: string, type: string): string | null {
  const clean = text.trim();
  if (type !== "DX" && type !== "POSTURA" && type !== "MODO") {
    // The digit in PaCO2 or HCO3 belongs to the name.
    const values = clean.replace(/(?<=[a-z])[23](?!\d)/gi, "");
    const number = String.raw`\d+(?:[.,]\d+)?`;
    const found =
      values.match(new RegExp(`${number}\\s*[/:]\\s*${number}`))?.[0].replace(/\s/g, "") ??
      values.match(new RegExp(`-?${number}`))?.[0];
    if (found) return found.replaceAll(",", ".");
  }
  const name =
    type === "POSTURA"
      ? /^(?:en\s+)?posici[oó]n(?:\s+(?:en|de))?\s+/i
      : /^(?:en\s+)?(?:modo|vmi|dx|peso|edad)[\s:]+/i;
  return clean.replace(name, "").trim() || null;
}
