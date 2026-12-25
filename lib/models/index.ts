import type { Entity } from "../types";
import type { LocalModel } from "./worker";
import { extractRemote, hasBackend, type RemoteModel } from "../api";

export type ModelId = LocalModel | RemoteModel;

export const MODELS: { id: ModelId; name: string; about: string; local: boolean }[] = [
  { id: "crf", name: "CRF", about: "El más liviano, lee la nota palabra por palabra", local: true },
  {
    id: "bilstm",
    name: "BiLSTM",
    about: "Red neuronal que lee la nota en los dos sentidos",
    local: true,
  },
  { id: "lstm_crf", name: "BiLSTM-CRF", about: "Junta los dos anteriores", local: false },
  { id: "transformer", name: "RoBERTa", about: "Transformer entrenado en español", local: false },
  { id: "llm", name: "LLM", about: "Modelo de lenguaje, la nota sale a internet", local: false },
];

export const isAvailable = (model: { local: boolean }) => model.local || hasBackend;

export type Reading = Entity[];

type Pending = { resolve: (r: Reading) => void; reject: (e: Error) => void };

let worker: Worker | null = null;
let next = 0;
const pending = new Map<number, Pending>();

function local(model: LocalModel, text: string): Promise<Reading> {
  if (!worker) {
    worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }) => {
      const job = pending.get(data.id);
      pending.delete(data.id);
      if (data.error) job?.reject(new Error(data.error));
      else job?.resolve(data.entities);
    };
  }
  const id = ++next;
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve, reject });
    worker!.postMessage({ id, model, text });
  });
}

const known = new Map<string, Promise<Reading>>();

/** Finds the clinical entities of a note. CRF and BiLSTM run in this browser. */
export function readNote(model: ModelId, text: string): Promise<Reading> {
  const key = `${model} ${text}`;
  let reading = known.get(key);
  if (!reading) {
    reading =
      model === "crf" || model === "bilstm" ? local(model, text) : extractRemote(model, text);
    known.set(key, reading);
    reading.catch(() => known.delete(key));
    if (known.size > 40) known.delete(known.keys().next().value!);
  }
  return reading;
}
