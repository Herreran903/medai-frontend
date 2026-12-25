/** A clinical fact found in a note, with its place in the text. */
export type Entity = {
  type: string;
  text: string;
  /** Normalized value, such as "40" for "FiO2 40%". */
  code: string | null;
  start: number;
  end: number;
};

/** Answer of the MedAI backend, used only when NEXT_PUBLIC_BACKEND_URL is set. */
export type ExtractAck = {
  id: string;
  result?: { text: string; entities: Entity[] } | null;
};
