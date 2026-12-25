/** A clinical fact found in a note, with its place in the text. */
export type Entity = {
  type: string;
  text: string;
  /** Normalized value, such as "40" for "FiO2 40%". */
  code: string | null;
  start: number;
  end: number;
};

/** A note in the list, written by the person or brought from a file. */
export type Note = {
  id: number;
  name: string;
  text: string;
  episode: string;
  /** Day and time, such as "2026-03-02T08:00". */
  date: string;
  sample: boolean;
  /** Null until the model has read it. */
  entities: Entity[] | null;
  error?: string;
};

/** Answer of the MedAI backend, used only when NEXT_PUBLIC_MODELS_URL is set. */
export type ExtractAck = {
  id: string;
  result?: { text: string; entities: Entity[] } | null;
};
