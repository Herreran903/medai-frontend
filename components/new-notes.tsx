"use client";

import type { Note } from "@/lib/types";
import { DateField, EpisodeField } from "./episode-date";

type Props = {
  notes: Note[];
  onEdit: (id: number, change: Partial<Note>) => void;
  onDone: () => void;
};

const field =
  "bg-paper h-11 w-full min-w-0 rounded-[3px] px-3 text-[16px] outline-none focus:outline-2 focus:outline-bar";
const row =
  "grid items-center gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,230px)]";

/** Several files at once: a small table to say which episode and moment each note belongs to. */
export default function NewNotes({ notes, onEdit, onDone }: Props) {
  const episode = notes.find((n) => n.episode)?.episode;
  const missing = notes.filter((n) => !n.episode);

  return (
    <div className="bg-screen thin-scroll min-h-0 flex-1 overflow-y-auto px-8 py-7 max-sm:px-5">
      <div className="max-w-[860px]">
        <h2 className="text-[22px] leading-tight font-[560]">¿De qué episodio es cada nota?</h2>
        <div className={`${row} text-soft mt-5 pb-2 text-[14px] max-sm:hidden`} aria-hidden>
          <span>Nota</span>
          <span>Episodio</span>
          <span>Fecha y hora</span>
        </div>
        <ul className="border-rule border-t max-sm:mt-4">
          {notes.map((note) => (
            <li key={note.id} className={`${row} border-rule border-b py-2.5`}>
              <span className="truncate text-[16px] font-[560]">{note.name}</span>
              <EpisodeField note={note} onEdit={onEdit} className={field} />
              <DateField note={note} onEdit={onEdit} className={field} />
            </li>
          ))}
        </ul>
        <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3 text-[16px]">
          <button type="button" onClick={onDone} className="button">
            Comparar notas
          </button>
          {episode && missing.length > 0 && (
            <button
              type="button"
              onClick={() => missing.forEach((n) => onEdit(n.id, { episode }))}
              className="link"
            >
              Poner {episode} en todas
            </button>
          )}
          <p className="text-soft">
            También puedes llenarlo después. Las notas se guardan solo en este navegador.
          </p>
        </div>
      </div>
    </div>
  );
}
