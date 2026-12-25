import { loadBilstm } from "./bilstm.ts";
import { loadCrf } from "./crf.ts";
import { loadGrammar } from "./grammar.ts";
import { toEntities, tokenize } from "./text.ts";

export type LocalModel = "crf" | "bilstm";

export type Job = { id: number; model: LocalModel; text: string };

type Tagger = (words: string[]) => string[];

const ready = new Map<LocalModel, Promise<Tagger>>();

async function get(path: string): Promise<Response> {
  const response = await fetch(`/modelos/${path}`);
  if (!response.ok) throw new Error(`No se pudo cargar el modelo (${response.status}).`);
  return response;
}

const loaders: Record<LocalModel, () => Promise<Tagger>> = {
  async crf() {
    const [grammar, crf] = await Promise.all([
      get("gramatica.bin").then((r) => r.arrayBuffer()),
      get("crf.json").then((r) => r.json()),
    ]);
    return loadCrf(crf, loadGrammar(grammar));
  },
  bilstm: () =>
    get("bilstm.bin")
      .then((r) => r.arrayBuffer())
      .then(loadBilstm),
};

self.onmessage = async ({ data: { id, model, text } }: MessageEvent<Job>) => {
  try {
    if (!ready.has(model)) ready.set(model, loaders[model]());
    const tag = await ready.get(model)!;
    const tokens = tokenize(text);
    const entities = toEntities(text, tokens, tag(tokens.map((t) => t.text)));
    self.postMessage({ id, entities });
  } catch (error) {
    // A failed download should not leave the model broken for the rest of the visit.
    ready.delete(model);
    self.postMessage({ id, error: error instanceof Error ? error.message : String(error) });
  }
};
