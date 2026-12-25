import type { Note } from "./types.ts";

const KEY = "medai-notas";

export const createNote = (id: number, name: string, text: string): Note => ({
  id,
  name,
  text,
  episode: "",
  date: "",
  sample: false,
  entities: text.trim() ? null : [],
});

/** A new note that was left empty goes away by itself. */
export const isUsed = (n: Note) =>
  n.sample || [n.text, n.episode, n.date].some((written) => written.trim() !== "");

/** Notes without a name are numbered after the last one. */
export const lastNumber = (notes: Note[]) =>
  Math.max(0, ...notes.map((n) => Number(/^Nota (\d+)$/.exec(n.name)?.[1] ?? 0)));

/** The notes of each episode from the first to the last. Those without a date go at the end. */
export function byEpisode(notes: Note[]): { episode: string; notes: Note[] }[] {
  const groups = new Map<string, Note[]>([["", []]]);
  for (const note of notes) {
    const episode = note.episode.trim();
    groups.set(episode, [...(groups.get(episode) ?? []), note]);
  }
  return [...groups]
    .filter(([, group]) => group.length)
    .map(([episode, group]) => ({
      episode,
      notes: episode
        ? group.toSorted((a, b) => (a.date || "9999").localeCompare(b.date || "9999"))
        : group,
    }));
}

const MONTHS = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");
const time = new Intl.DateTimeFormat("es-CO", { timeStyle: "short" });

/** "2026-03-02T08:00" as people read it. The month has letters, so nobody takes it for the day. */
export function showDate(date: string) {
  if (!date) return "";
  const at = new Date(date);
  return `${at.getDate()} ${MONTHS[at.getMonth()]} ${at.getFullYear()}, ${time.format(at)}`;
}

/** What is kept of each note. The readings are not, because the model finds them again. */
export const pack = (notes: Note[]) =>
  JSON.stringify(
    notes
      .filter((n) => !n.sample && isUsed(n))
      .map(({ id, name, text, episode, date }) => ({ id, name, text, episode, date }))
  );

export function unpack(saved: string | null): Note[] {
  try {
    const list: unknown = JSON.parse(saved ?? "[]");
    if (!Array.isArray(list)) return [];
    return list
      .filter((n) => typeof n?.id === "number" && typeof n.text === "string")
      .map((n) => ({
        ...createNote(n.id, String(n.name ?? "Nota"), n.text),
        episode: String(n.episode ?? ""),
        date: Number.isNaN(Date.parse(n.date)) ? "" : n.date,
      }));
  } catch {
    return [];
  }
}

/** The notes stay in this browser. They are never sent anywhere. */
export function loadNotes(): Note[] {
  try {
    return unpack(localStorage.getItem(KEY));
  } catch {
    return [];
  }
}

/** False when the browser has no room left or does not allow it. */
export function saveNotes(notes: Note[]): boolean {
  try {
    const packed = pack(notes);
    if (packed === "[]") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, packed);
    return true;
  } catch {
    return false;
  }
}

/** Calls back when another tab changes the notes. */
export function onNotesChanged(listen: (notes: Note[]) => void): () => void {
  const changed = (event: StorageEvent) =>
    (event.key === KEY || event.key === null) && listen(unpack(event.newValue));
  addEventListener("storage", changed);
  return () => removeEventListener("storage", changed);
}
