/** Just enough of the PDF format to read the text of a note. */

type Dict = Map<string, Value>;
type Text = { bytes: string };
type Ref = { ref: number };
type Op = { op: string };
type Value = number | string | boolean | null | Text | Ref | Op | Value[] | Dict;
type Stream = { dict: Dict; from: number };

/** Names keep their slash, so they are never confused with operators or text. */
class Reader {
  readonly source: string;
  at: number;

  constructor(source: string, at = 0) {
    this.source = source;
    this.at = at;
  }

  private skip() {
    const { source } = this;
    for (;;) {
      while (this.at < source.length && source.charCodeAt(this.at) <= 32) this.at++;
      if (source[this.at] !== "%") return;
      while (this.at < source.length && !/[\r\n]/.test(source[this.at])) this.at++;
    }
  }

  /** Undefined at the end of the source. */
  next(): Value | undefined {
    this.skip();
    const { source } = this;
    const first = source[this.at];
    if (first === undefined) return undefined;
    if (first === "(") return this.literal();
    if (source.startsWith("<<", this.at)) {
      this.at += 2;
      const dict: Dict = new Map();
      for (;;) {
        const key = this.next();
        if (key === undefined || isOp(key, ">>")) return dict;
        const value = this.next();
        if (value === undefined || isOp(value, ">>")) return dict;
        if (typeof key === "string") dict.set(key, value);
      }
    }
    if (source.startsWith(">>", this.at)) {
      this.at += 2;
      return { op: ">>" };
    }
    if (first === "<") {
      const end = source.indexOf(">", this.at);
      const hex = source.slice(this.at + 1, end).replace(/\s/g, "");
      this.at = end < 0 ? source.length : end + 1;
      return {
        bytes: hex.replace(/..?/g, (h) => String.fromCharCode(parseInt(h.padEnd(2, "0"), 16))),
      };
    }
    if (first === "[") {
      this.at++;
      const list: Value[] = [];
      for (;;) {
        const value = this.next();
        if (value === undefined || isOp(value, "]")) return list;
        list.push(value);
      }
    }
    if ("]{})>".includes(first)) {
      this.at++;
      return { op: first };
    }
    // Not \s, which would also stop at a fixed space (160) and never move on.
    const word = /[^\x00-\x20()<>[\]{}/%]*/y;
    word.lastIndex = this.at + (first === "/" ? 1 : 0);
    const text = word.exec(source)![0];
    this.at = word.lastIndex;
    if (first === "/")
      return "/" + text.replace(/#([0-9a-f]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    if (/^[+-]?(\d+\.?\d*|\.\d+)/.test(text)) {
      const ref = /\s+\d+\s+R(?![A-Za-z])/y;
      ref.lastIndex = this.at;
      if (/^\d+$/.test(text) && ref.test(source)) {
        this.at = ref.lastIndex;
        return { ref: Number(text) };
      }
      return parseFloat(text);
    }
    if (text === "true" || text === "false") return text === "true";
    if (text === "null") return null;
    return { op: text };
  }

  private literal(): Text {
    const { source } = this;
    let bytes = "";
    let depth = 1;
    for (this.at++; this.at < source.length; this.at++) {
      let c = source[this.at];
      if (c === "(") depth++;
      else if (c === ")" && --depth === 0) {
        this.at++;
        break;
      } else if (c === "\\") {
        c = source[++this.at];
        const octal = /[0-7]{1,3}/y;
        octal.lastIndex = this.at;
        const code = octal.exec(source)?.[0];
        if (code) {
          this.at += code.length - 1;
          c = String.fromCharCode(parseInt(code, 8) & 255);
        } else if (c === "\r" || c === "\n") {
          if (c === "\r" && source[this.at + 1] === "\n") this.at++;
          c = "";
        } else c = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f" }[c] ?? c ?? "";
      }
      bytes += c;
    }
    return { bytes };
  }
}

const isDict = (v: Value | undefined): v is Dict => v instanceof Map;
const isRef = (v: Value | undefined): v is Ref => typeof v === "object" && v !== null && "ref" in v;
const isText = (v: Value | undefined): v is Text =>
  typeof v === "object" && v !== null && "bytes" in v;
const isOp = (v: Value | undefined, op?: string): v is Op =>
  typeof v === "object" && v !== null && "op" in v && (op === undefined || v.op === op);

const toBytes = (text: string) => Uint8Array.from(text, (c) => c.charCodeAt(0));

function toBinary(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 8192)
    out += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return out;
}

async function inflate(packed: string): Promise<string> {
  const reader = new Blob([toBytes(packed)])
    .stream()
    .pipeThrough(new DecompressionStream("deflate"))
    .getReader();
  let out = "";
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return out;
      out += toBinary(value);
    }
  } catch {
    // Bytes after the end of the data are an error for the browser, but the text is already here.
    return out;
  }
}

function ascii85(text: string): string {
  let out = "";
  let group: number[] = [];
  const flush = () => {
    const size = group.length;
    if (size < 2) return;
    while (group.length < 5) group.push(84);
    const n = group.reduce((sum, d) => sum * 85 + d, 0);
    for (let i = 0; i < size - 1; i++)
      out += String.fromCharCode(Math.floor(n / 256 ** (3 - i)) & 255);
    group = [];
  };
  for (const c of text.replace(/^\s*<~/, "").split("~>")[0]) {
    if (c === "z" && !group.length) out += "\0\0\0\0";
    else if (c >= "!" && c <= "u") group.push(c.charCodeAt(0) - 33);
    if (group.length === 5) flush();
  }
  flush();
  return out;
}

const ACCENTS: Record<string, string> = {
  acute: "\u0301",
  grave: "\u0300",
  dieresis: "\u0308",
  circumflex: "\u0302",
  tilde: "\u0303",
  cedilla: "\u0327",
};
const GLYPHS = new Map(
  (
    "space:  zero:0 one:1 two:2 three:3 four:4 five:5 six:6 seven:7 eight:8 nine:9 period:. comma:, " +
    "colon:: semicolon:; hyphen:- minus:- endash:– emdash:— slash:/ parenleft:( parenright:) " +
    "bracketleft:[ bracketright:] percent:% plus:+ equal:= less:< greater:> lessequal:≤ " +
    "greaterequal:≥ degree:° ordmasculine:º ordfeminine:ª question:? questiondown:¿ exclam:! " +
    "exclamdown:¡ quotesingle:' quoteright:’ quoteleft:‘ quotedblleft:“ quotedblright:” " +
    'quotedbl:" bullet:• periodcentered:· asterisk:* numbersign:# ampersand:& at:@ underscore:_ ' +
    "bar:| dollar:$ mu:µ multiply:× plusminus:± fi:fi fl:fl ff:ff ffi:ffi ffl:ffl dotlessi:ı"
  )
    .split(/ (?=[a-z])/)
    .map((pair) => [pair.slice(0, pair.indexOf(":")), pair.slice(pair.indexOf(":") + 1)] as const)
);
GLYPHS.set("space", " ");

function glyph(name: string): string {
  const base = name.split(".")[0];
  if (base.length === 1) return base;
  const known = GLYPHS.get(base);
  if (known) return known;
  const code = /^(?:uni|u)([0-9A-F]{4,6})$/.exec(base);
  if (code) return String.fromCodePoint(parseInt(code[1], 16));
  const accent = ACCENTS[base.slice(1)];
  return accent ? (base[0] + accent).normalize("NFC") : "";
}

type Font = { size: 1 | 2; read: (code: number) => string; width: (code: number) => number };

const utf16 = (bytes: string) => {
  let out = "";
  for (let i = 0; i + 1 < bytes.length; i += 2)
    out += String.fromCharCode((bytes.charCodeAt(i) << 8) | bytes.charCodeAt(i + 1));
  return out;
};
const codeOf = (bytes: string) => [...bytes].reduce((n, c) => n * 256 + c.charCodeAt(0), 0);

/** The table that turns the codes of a font into letters. */
function readCMap(source: string): { letters: Map<number, string>; size: 1 | 2 | null } {
  const letters = new Map<number, string>();
  let size: 1 | 2 | null = null;
  const reader = new Reader(source);
  let stack: Value[] = [];
  for (let v = reader.next(); v !== undefined; v = reader.next()) {
    if (!isOp(v)) {
      stack.push(v);
      continue;
    }
    if (v.op === "endcodespacerange" && isText(stack[0])) size = stack[0].bytes.length > 1 ? 2 : 1;
    if (v.op === "endbfchar")
      for (let i = 0; i + 1 < stack.length; i += 2) {
        const [from, to] = [stack[i], stack[i + 1]];
        if (isText(from) && isText(to)) letters.set(codeOf(from.bytes), utf16(to.bytes));
      }
    if (v.op === "endbfrange")
      for (let i = 0; i + 2 < stack.length; i += 3) {
        const [from, last, to] = [stack[i], stack[i + 1], stack[i + 2]];
        if (!isText(from) || !isText(last)) continue;
        const start = codeOf(from.bytes);
        const count = Math.min(codeOf(last.bytes) - start, 65535);
        for (let k = 0; k <= count; k++) {
          const target = Array.isArray(to) ? to[k] : to;
          if (!isText(target)) continue;
          const text = utf16(target.bytes);
          letters.set(
            start + k,
            Array.isArray(to)
              ? text
              : text.slice(0, -1) + String.fromCharCode(text.charCodeAt(text.length - 1) + k)
          );
        }
      }
    stack = [];
  }
  return { letters, size };
}

type Matrix = [number, number, number, number, number, number];
const times = (m: Matrix, n: Matrix): Matrix => [
  m[0] * n[0] + m[1] * n[2],
  m[0] * n[1] + m[1] * n[3],
  m[2] * n[0] + m[3] * n[2],
  m[2] * n[1] + m[3] * n[3],
  m[4] * n[0] + m[5] * n[2] + n[4],
  m[4] * n[1] + m[5] * n[3] + n[5],
];

type Run = { x: number; y: number; end: number; height: number; text: string };

class Document {
  private objects = new Map<number, Value>();
  private streams = new Map<number, Stream>();
  private fonts = new Map<Value, Promise<Font>>();
  private trailers: Dict[] = [];

  private source: string;

  constructor(source: string) {
    this.source = source;
  }

  /** Reads every object of the file in order. The last version of each one wins. */
  async open() {
    const { source } = this;
    const head = /(\d+)\s+\d+\s+obj\b|\btrailer\b/g;
    const packed: number[] = [];
    for (let m = head.exec(source); m; m = head.exec(source)) {
      const reader = new Reader(source, head.lastIndex);
      const value = reader.next() ?? null;
      head.lastIndex = Math.max(reader.at, head.lastIndex);
      if (m[1] === undefined) {
        if (isDict(value)) this.trailers.push(value);
        continue;
      }
      const id = Number(m[1]);
      this.objects.set(id, value);
      this.streams.delete(id);
      const body = /\s*stream\r?\n?/y;
      body.lastIndex = reader.at;
      if (!isDict(value) || !body.test(source)) continue;
      this.streams.set(id, { dict: value, from: body.lastIndex });
      const end = source.indexOf("endstream", body.lastIndex);
      const size = value.get("/Length");
      head.lastIndex = Math.max(
        typeof size === "number" ? body.lastIndex + size : 0,
        end,
        body.lastIndex
      );
      if (value.get("/Type") === "/XRef") this.trailers.push(value);
      if (value.get("/Type") === "/ObjStm") packed.push(id);
    }
    if (this.trailers.some((t) => t.get("/Encrypt"))) throw new Error("locked");
    for (const id of packed) {
      const { dict } = this.streams.get(id) ?? {};
      if (!dict) continue;
      const text = await this.content(id);
      const index = new Reader(text);
      const first = Number(this.get(dict.get("/First")));
      for (let i = Number(this.get(dict.get("/N"))); i > 0; i--) {
        const inner = Number(index.next());
        const at = Number(index.next());
        if (!this.objects.has(inner))
          this.objects.set(inner, new Reader(text, first + at).next() ?? null);
      }
    }
  }

  private get(value: Value | undefined): Value | undefined {
    for (let i = 0; isRef(value) && i < 20; i++) value = this.objects.get(value.ref);
    return value;
  }

  private dict(value: Value | undefined): Dict {
    const found = this.get(value);
    return isDict(found) ? found : new Map();
  }

  private list(value: Value | undefined): Value[] {
    const found = this.get(value);
    return Array.isArray(found) ? found : found === undefined || found === null ? [] : [found];
  }

  private async content(id: number): Promise<string> {
    const stream = this.streams.get(id);
    if (!stream) return "";
    const { dict, from } = stream;
    const size = this.get(dict.get("/Length"));
    let to = typeof size === "number" ? from + size : -1;
    if (to < 0 || !/^\s*endstream/.test(this.source.slice(to, to + 20)))
      to = this.source.indexOf("endstream", from);
    let data = this.source.slice(from, to < 0 ? undefined : to);
    for (const filter of this.list(dict.get("/Filter"))) {
      if (filter === "/FlateDecode" || filter === "/Fl") data = await inflate(data);
      else if (filter === "/ASCII85Decode" || filter === "/A85") data = ascii85(data);
      else if (filter === "/ASCIIHexDecode" || filter === "/AHx")
        data = (new Reader("<" + data).next() as Text).bytes;
      else return "";
    }
    return data;
  }

  private font(value: Value): Promise<Font> {
    const key = isRef(value) ? value.ref : value;
    let font = this.fonts.get(key);
    if (!font) this.fonts.set(key, (font = this.loadFont(this.dict(value))));
    return font;
  }

  private async loadFont(font: Dict): Promise<Font> {
    const table = font.get("/ToUnicode");
    const cmap = isRef(table) ? readCMap(await this.content(table.ref)) : null;
    const widths = new Map<number, number>();
    if (font.get("/Subtype") === "/Type0") {
      const inner = this.dict(this.list(font.get("/DescendantFonts"))[0]);
      const list = this.list(inner.get("/W")).map((v) => this.get(v) ?? null);
      for (let i = 0; i < list.length; ) {
        const [from, next, last] = [Number(list[i]), list[i + 1], list[i + 2]];
        if (Array.isArray(next)) {
          next.forEach((w, k) => widths.set(from + k, Number(this.get(w))));
          i += 2;
        } else {
          for (let c = from; c <= Math.min(Number(next), from + 65535); c++)
            widths.set(c, Number(last));
          i += 3;
        }
      }
      const normal = Number(this.get(inner.get("/DW")) ?? 1000);
      return {
        size: cmap?.size ?? 2,
        read: (c) => cmap?.letters.get(c) ?? "",
        width: (c) => (widths.get(c) ?? normal) / 1000,
      };
    }
    const first = Number(this.get(font.get("/FirstChar")) ?? 0);
    this.list(font.get("/Widths")).forEach((w, i) => widths.set(first + i, Number(this.get(w))));
    const encoding = this.get(font.get("/Encoding"));
    const named = isDict(encoding) ? encoding.get("/BaseEncoding") : encoding;
    const decoder = new TextDecoder(named === "/MacRomanEncoding" ? "macintosh" : "windows-1252");
    const changes = new Map<number, string>();
    let at = 0;
    if (isDict(encoding))
      for (const v of this.list(encoding.get("/Differences"))) {
        if (typeof v === "number") at = v;
        else if (typeof v === "string") {
          // LaTeX calls some letters by their number, which says nothing new.
          if (v !== `/a${at}`) changes.set(at, glyph(v.slice(1)));
          at++;
        }
      }
    // Type 3 fonts measure their letters in units of their own.
    const unit =
      font.get("/Subtype") === "/Type3"
        ? Number(this.list(font.get("/FontMatrix"))[0] ?? 0.001)
        : 0.001;
    return {
      size: 1,
      read: (c) =>
        cmap?.letters.get(c) ?? changes.get(c) ?? (c < 32 ? "" : decoder.decode(Uint8Array.of(c))),
      width: (c) => (widths.get(c) ?? 500) * unit,
    };
  }

  private async draw(source: string, resources: Dict, start: Matrix, runs: Run[], depth = 0) {
    const reader = new Reader(source);
    const fonts = this.dict(resources.get("/Font"));
    let state = {
      ctm: start,
      font: null as Font | null,
      size: 0,
      space: 0,
      word: 0,
      scale: 1,
      leading: 0,
      rise: 0,
    };
    const saved: (typeof state)[] = [];
    let line: Matrix = [1, 0, 0, 1, 0, 0];
    let here = line;
    let stack: Value[] = [];
    const n = (i: number) => Number(stack[i]) || 0;
    const move = (x: number, y: number) => (here = line = times([1, 0, 0, 1, x, y], line));
    const show = (text: Value | undefined) => {
      const { font, size, space, word, scale, rise } = state;
      if (!isText(text) || !font) return;
      let out = "";
      const from = times([1, 0, 0, 1, 0, rise], times(here, state.ctm));
      let along = 0;
      for (let i = 0; i + font.size <= text.bytes.length; i += font.size) {
        const code = codeOf(text.bytes.slice(i, i + font.size));
        out += font.read(code);
        along +=
          (font.width(code) * size + space + (font.size === 1 && code === 32 ? word : 0)) * scale;
      }
      here = times([1, 0, 0, 1, along, 0], here);
      const to = times(here, state.ctm);
      const height = Math.abs(size) * Math.hypot(from[2], from[3]);
      // Text that runs up the side of the page is a margin note of the system that printed it.
      if (out && Math.abs(from[1]) <= Math.abs(from[0]))
        runs.push({ x: from[4], y: from[5], end: to[4], height, text: out });
    };
    for (let v = reader.next(); v !== undefined; v = reader.next()) {
      if (!isOp(v)) {
        stack.push(v);
        continue;
      }
      switch (v.op) {
        case "q":
          saved.push({ ...state });
          break;
        case "Q":
          state = saved.pop() ?? state;
          break;
        case "cm":
          state.ctm = times([n(0), n(1), n(2), n(3), n(4), n(5)], state.ctm);
          break;
        case "BT":
          here = line = [1, 0, 0, 1, 0, 0];
          break;
        case "Tf":
          state.font =
            typeof stack[0] === "string" ? await this.font(fonts.get(stack[0]) ?? null) : null;
          state.size = n(1);
          break;
        case "Tc":
          state.space = n(0);
          break;
        case "Tw":
          state.word = n(0);
          break;
        case "Tz":
          state.scale = n(0) / 100;
          break;
        case "TL":
          state.leading = n(0);
          break;
        case "Ts":
          state.rise = n(0);
          break;
        case "Tm":
          here = line = [n(0), n(1), n(2), n(3), n(4), n(5)];
          break;
        case "Td":
          move(n(0), n(1));
          break;
        case "TD":
          state.leading = -n(1);
          move(n(0), n(1));
          break;
        case "T*":
          move(0, -state.leading);
          break;
        case "Tj":
          show(stack[0]);
          break;
        case "'":
          move(0, -state.leading);
          show(stack[0]);
          break;
        case '"':
          state.word = n(0);
          state.space = n(1);
          move(0, -state.leading);
          show(stack[2]);
          break;
        case "TJ":
          for (const part of Array.isArray(stack[0]) ? stack[0] : [])
            if (typeof part === "number")
              here = times([1, 0, 0, 1, (-part / 1000) * state.size * state.scale, 0], here);
            else show(part);
          break;
        case "Do": {
          const form =
            typeof stack[0] === "string"
              ? this.dict(resources.get("/XObject")).get(stack[0])
              : null;
          const dict = this.dict(form ?? null);
          if (!isRef(form ?? undefined) || dict.get("/Subtype") !== "/Form" || depth > 5) break;
          const matrix = this.list(dict.get("/Matrix")).map(Number);
          const inner = matrix.length === 6 ? times(matrix as Matrix, state.ctm) : state.ctm;
          const own = dict.get("/Resources") ? this.dict(dict.get("/Resources")) : resources;
          await this.draw(await this.content((form as Ref).ref), own, inner, runs, depth + 1);
          break;
        }
        case "ID": {
          // The pixels of a small picture written among the text.
          const end = /\sEI(?=\s)/g;
          end.lastIndex = reader.at;
          reader.at = end.test(source) ? end.lastIndex : source.length;
          break;
        }
      }
      stack = [];
    }
  }

  async pages(): Promise<Run[][]> {
    const root = this.dict(this.trailers.findLast((t) => t.has("/Root"))?.get("/Root"));
    const pages: Run[][] = [];
    const seen = new Set<Value>();
    const walk = async (value: Value | undefined, above: Dict) => {
      const node = this.dict(value);
      if (seen.has(node)) return;
      seen.add(node);
      const resources = node.get("/Resources") ? this.dict(node.get("/Resources")) : above;
      if (node.get("/Kids")) {
        for (const kid of this.list(node.get("/Kids"))) await walk(kid, resources);
        return;
      }
      const parts: string[] = [];
      const contents = node.get("/Contents");
      const single = isRef(contents) && this.streams.has(contents.ref);
      for (const part of single ? [contents] : this.list(contents))
        if (isRef(part)) parts.push(await this.content(part.ref));
      const runs: Run[] = [];
      await this.draw(parts.join("\n"), resources, [1, 0, 0, 1, 0, 0], runs);
      pages.push(runs);
    };
    await walk(root.get("/Pages"), new Map());
    return pages;
  }
}

type Line = { runs: Run[]; y: number; height: number };

/** Puts the pieces of a page back in lines, and the lines that were only cut by the margin together. */
function layout(runs: Run[]): string {
  const lines: Line[] = [];
  for (const run of [...runs].filter((r) => r.text.trim()).sort((a, b) => b.y - a.y || a.x - b.x)) {
    const line = lines.at(-1);
    // Small letters such as the 2 of FiO₂ sit a little lower than the rest.
    if (line && Math.abs(line.y - run.y) < 0.45 * Math.max(line.height, run.height)) {
      line.runs.push(run);
      if (run.height > line.height) Object.assign(line, { y: run.y, height: run.height });
    } else lines.push({ runs: [run], y: run.y, height: run.height });
  }
  const read = lines.map(({ runs: parts, y, height }) => {
    parts.sort((a, b) => a.x - b.x);
    let text = "";
    let end = parts[0].x;
    for (const part of parts) {
      if (text && part.x - end > 0.16 * height && !/\s$/.test(text) && !/^\s/.test(part.text))
        text += " ";
      text += part.text;
      end = part.end;
    }
    return { text: text.replace(/\s+/g, " ").trim(), y, height, from: parts[0].x, end };
  });
  const margin = Math.max(...read.map((l) => l.end));
  let out = "";
  read.forEach((line, i) => {
    const before = read[i - 1];
    if (before) {
      const word = line.text.split(" ")[0];
      const letter = (line.end - line.from) / Math.max(line.text.length, 1);
      const cut = before.end + (word.length + 1) * letter > margin - letter;
      const gap = before.y - line.y;
      out += gap > 1.9 * line.height ? "\n\n" : cut ? " " : "\n";
    }
    out += line.text;
  });
  return out;
}

/** Text of a PDF, or an empty string when its pages are pictures. */
export async function readPdf(buffer: ArrayBuffer): Promise<string> {
  const file = new Document(toBinary(new Uint8Array(buffer)));
  await file.open();
  const pages = await file.pages();
  return pages
    .filter((runs) => runs.some((r) => r.text.trim()))
    .map(layout)
    .join("\n\n");
}
