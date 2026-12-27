"use client";

import { Fragment } from "react";
import { byEpisode, isUsed, showDate } from "@/lib/notes";
import type { Note } from "@/lib/types";
import { Caret } from "./model-picker";

type Props = {
  notes: Note[];
  /** Null while the notes are being compared. */
  open: number | null;
  onOpen: (id: number) => void;
  onNew: () => void;
  onFiles: () => void;
  onRemove: (ids: number[]) => void;
};

/** The own notes, first the ones without an episode and then one group per episode. */
const split = (notes: Note[]) =>
  byEpisode(notes.filter((n) => !n.sample)).map(({ episode, notes }) => ({
    title: episode && `Episodio ${episode}`,
    notes,
  }));

/** Every note. The open one is as white as the sheet next to it. */
export default function NoteList({ notes, open, onOpen, onNew, onFiles, onRemove }: Props) {
  const own = notes.filter((n) => !n.sample);
  const row = (note: Note) => (
    <li key={note.id} className="group relative">
      <button
        type="button"
        aria-current={note.id === open}
        onClick={() => onOpen(note.id)}
        className="side-row py-2"
      >
        <span className="block truncate text-[16px] leading-snug font-[540]">{note.name}</span>
        <span className="text-soft block truncate text-[14px] leading-snug">
          {showDate(note.date) || note.text.slice(0, 90) || "Sin texto"}
        </span>
      </button>
      {!note.sample && (
        <button
          type="button"
          onClick={() => onRemove([note.id])}
          aria-label={`Quitar ${note.name}`}
          className="text-soft hover:text-ink bg-paper absolute top-2 right-3 px-1.5 text-[14px] underline underline-offset-2 opacity-0 group-hover:opacity-100 focus-visible:opacity-100"
        >
          Quitar
        </button>
      )}
    </li>
  );

  return (
    <aside aria-label="Notas" className="bg-side flex min-h-0 flex-col max-xl:hidden">
      <div className="grid shrink-0 gap-2 px-4 pt-4">
        <button type="button" onClick={onNew} className="button">
          Nueva nota
        </button>
        <button type="button" onClick={onFiles} className="button button-soft">
          Subir varias notas
        </button>
        <p className="text-soft px-2 text-[14px]">En Word, PDF o TXT</p>
      </div>
      <div className="thin-scroll min-h-0 flex-1 overflow-y-auto pb-4">
        <section aria-labelledby="own-notes">
          <div className="flex items-baseline justify-between pt-5 pr-4 pb-1.5 pl-6">
            <h2 id="own-notes" className="text-[16px] font-[660]">
              Tus notas
            </h2>
            {own.length > 1 && (
              <button
                type="button"
                onClick={() => onRemove(own.map((n) => n.id))}
                className="text-soft hover:text-ink text-[14px] underline underline-offset-2"
              >
                Quitar todas
              </button>
            )}
          </div>
          {split(notes).map(({ title, notes }) => (
            <Fragment key={title}>
              {title && <h3 className="text-soft truncate px-6 pt-3 pb-1 text-[14px]">{title}</h3>}
              <ul>{notes.map(row)}</ul>
            </Fragment>
          ))}
          {!own.some(isUsed) && (
            <p className="text-soft px-6 pt-1 text-[14px] leading-snug">
              Se guardan aquí, solo en este navegador.
            </p>
          )}
        </section>
        <section aria-labelledby="sample-notes">
          <h2 id="sample-notes" className="px-6 pt-6 pb-1.5 text-[16px] font-[660]">
            Ejemplos
          </h2>
          <ul>{notes.filter((n) => n.sample).map(row)}</ul>
        </section>
      </div>
    </aside>
  );
}

/** The same list in one line, for narrow screens. */
export function NoteBar({ notes, open, onOpen, onNew, onFiles }: Omit<Props, "onRemove">) {
  return (
    <div className="bg-side flex h-12 shrink-0 xl:hidden">
      <label className="hover:bg-paper/50 relative min-w-0 flex-1 lg:max-w-sm">
        <select
          aria-label="Nota"
          value={open ?? ""}
          onChange={(e) => onOpen(Number(e.target.value))}
          className="size-full appearance-none truncate pr-9 pl-8 text-[16px] font-[540] max-sm:pl-5"
        >
          {open === null && <option value="">Elegir nota</option>}
          {[...split(notes), { title: "Ejemplos", notes: notes.filter((n) => n.sample) }].map(
            (group) => (
              <optgroup key={group.title} label={group.title || "Tus notas"}>
                {group.notes.map((note) => (
                  <option key={note.id} value={note.id}>
                    {note.name}
                  </option>
                ))}
              </optgroup>
            )
          )}
        </select>
        <Caret className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2" />
      </label>
      <button
        type="button"
        onClick={onNew}
        className="hover:bg-paper/50 px-4 text-[16px] whitespace-nowrap max-sm:px-3"
      >
        <span className="max-sm:hidden">Nueva nota</span>
        <span className="sm:hidden">Nueva</span>
      </button>
      <button
        type="button"
        onClick={onFiles}
        className="hover:bg-paper/50 px-4 text-[16px] whitespace-nowrap max-sm:px-3"
      >
        <span className="max-sm:hidden">Subir varias notas</span>
        <span className="sm:hidden">Subir varias</span>
      </button>
    </div>
  );
}
