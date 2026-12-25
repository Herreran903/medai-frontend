import type { Entity, ExtractAck } from "./types";

/**
 * Optional MedAI backend. The heavier models need a server, so they only show up when
 * NEXT_PUBLIC_BACKEND_URL points to one.
 */

export type RemoteModel = "lstm_crf" | "transformer" | "llm";

const base = process.env.NEXT_PUBLIC_BACKEND_URL;

export const hasBackend = Boolean(base);

export async function extractRemote(model: RemoteModel, text: string): Promise<Entity[]> {
  const form = new FormData();
  form.append("text", text);
  form.append("episode_id", "demo");
  form.append("note_date", new Date().toISOString());
  form.append("model", model);
  form.append("expand", "true");
  const response = await fetch(`${base}/extract`, { method: "POST", body: form }).catch(() => {
    throw new Error("El servidor de este modelo no responde. Prueba con CRF o BiLSTM.");
  });
  if (!response.ok) throw new Error(`El servidor respondió con el error ${response.status}.`);
  const data = (await response.json()) as ExtractAck;
  return data.result?.entities ?? [];
}
