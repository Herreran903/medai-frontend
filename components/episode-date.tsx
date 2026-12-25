"use client";

import type { Note } from "@/lib/types";

type Props = {
  note: Note;
  onEdit: (id: number, change: Partial<Note>) => void;
  className: string;
};

const leaveOnEnter = (e: React.KeyboardEvent<HTMLInputElement>) =>
  e.key === "Enter" && e.currentTarget.blur();

/**
 * The episode of a note. It changes when the person leaves the field, because the list groups the
 * notes by episode and would jump with every key.
 */
export function EpisodeField({ note, onEdit, className }: Props) {
  return (
    <input
      key={note.episode}
      aria-label={`Episodio de ${note.name}`}
      defaultValue={note.episode}
      placeholder="Número"
      autoComplete="off"
      onKeyDown={leaveOnEnter}
      onBlur={(e) => {
        const episode = e.target.value.trim();
        if (episode !== note.episode) onEdit(note.id, { episode });
      }}
      className={`${className} placeholder:text-soft/80`}
    />
  );
}

export function DateField({ note, onEdit, className }: Props) {
  return (
    <input
      key={note.date}
      type="datetime-local"
      aria-label={`Fecha y hora de ${note.name}`}
      defaultValue={note.date}
      max="9999-12-31T23:59"
      onKeyDown={leaveOnEnter}
      onBlur={(e) => e.target.value !== note.date && onEdit(note.id, { date: e.target.value })}
      className={`${className} ${note.date ? "" : "text-soft"}`}
    />
  );
}
