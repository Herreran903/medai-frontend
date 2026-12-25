"use client";

import { Fragment } from "react";
import { GROUPS } from "@/lib/entities";
import type { Note } from "@/lib/types";
import { Name } from "./value";

type Props = {
  notes: Note[];
  onOpen: (id: number) => void;
  onEdit: (id: number, change: Partial<Note>) => void;
  onRemove: (id: number) => void;
};

const field =
  "min-w-0 border-b-[1.5px] border-rule bg-transparent text-ink outline-none focus:border-ink placeholder:text-soft";

/** The flow sheet of an intensive care unit: one column per note and one row per reading. */
export default function ManyNotes({ notes, onOpen, onEdit, onRemove }: Props) {
  const values = (note: Note, type: string) => [
    ...new Set(note.entities?.filter((e) => e.type === type).map((e) => e.code ?? e.text)),
  ];

  return (
    <div className="thin-scroll min-h-0 flex-1 overflow-auto">
      <table className="w-full border-separate border-spacing-0 tabular-nums">
        <thead>
          <tr className="align-bottom">
            <th
              colSpan={2}
              className="border-rule bg-screen sticky top-0 left-0 z-20 border-b py-3 pr-4 pl-8 text-left max-sm:pl-5"
            >
              <span className="text-soft text-[14px] font-[560]">Dato</span>
            </th>
            <th className="border-rule bg-screen text-soft sticky top-0 z-10 border-b px-4 py-3 text-left text-[14px] font-[560] max-2xl:hidden">
              Qué significa
            </th>
            {notes.map((note) => (
              <th
                key={note.id}
                style={{ width: `${100 / notes.length}%` }}
                className="border-rule bg-screen sticky top-0 z-10 min-w-56 border-b px-4 pt-3 pb-3 text-left font-normal"
              >
                <span className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onOpen(note.id)}
                    title="Abrir esta nota"
                    className="max-w-60 truncate text-[18px] font-[560] underline-offset-4 hover:underline"
                  >
                    {note.name}
                  </button>
                  {!note.sample && (
                    <button
                      type="button"
                      onClick={() => onRemove(note.id)}
                      aria-label={`Quitar ${note.name}`}
                      className="text-soft hover:text-ink text-[14px] underline underline-offset-2"
                    >
                      Quitar
                    </button>
                  )}
                </span>
                <span className="mt-1.5 flex gap-3 text-[14px]">
                  <input
                    aria-label="Episodio"
                    value={note.episode}
                    onChange={(e) => onEdit(note.id, { episode: e.target.value })}
                    placeholder="Episodio"
                    className={`${field} w-24 flex-1`}
                  />
                  <input
                    aria-label="Fecha"
                    type="date"
                    value={note.date}
                    onChange={(e) => onEdit(note.id, { date: e.target.value })}
                    className={`${field} ${note.date ? "" : "text-soft"}`}
                  />
                </span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((group, g) => (
            <Fragment key={group.id}>
              {group.items.map((item, i) => (
                <tr key={item.type} data-group={group.id} className="group/row">
                  {i === 0 && (
                    <th
                      scope="rowgroup"
                      rowSpan={group.items.length}
                      className="sticky left-0 z-10 w-40 min-w-40 border-b-4 border-white bg-(--mark)/70 py-1.5 pr-3 pl-8 text-left align-top text-[15px] font-[660] text-(--deep) max-sm:static max-sm:w-3 max-sm:min-w-3 max-sm:p-0 max-sm:text-[0px]"
                    >
                      {group.title}
                    </th>
                  )}
                  <th
                    scope="row"
                    title={item.means}
                    className="border-line/70 bg-paper sticky left-40 z-10 w-40 min-w-40 border-b px-4 py-[.3vh] text-left text-[15px] font-[560] whitespace-nowrap max-sm:left-0 max-sm:w-36 max-sm:min-w-36 max-sm:px-3"
                  >
                    {item.type === "DX" ? (
                      <span className="sm:hidden">{item.name}</span>
                    ) : (
                      <Name>{item.name}</Name>
                    )}{" "}
                    {item.unit && (
                      <span className="text-soft text-[13px] font-normal">
                        <Name>{item.unit}</Name>
                      </span>
                    )}
                  </th>
                  <td className="border-line/70 text-soft min-w-52 border-b px-4 py-[.3vh] text-[14px] whitespace-nowrap max-2xl:hidden">
                    {item.short !== item.name && <Name>{item.short}</Name>}
                  </td>
                  {notes.map((note) =>
                    note.error ? (
                      g === 0 &&
                      i === 0 && (
                        <td
                          key={note.id}
                          rowSpan={99}
                          className="px-4 py-3 align-top text-[15px] text-[#ab4335]"
                        >
                          {note.error}
                        </td>
                      )
                    ) : (
                      <td
                        key={note.id}
                        className={`border-line/70 border-b px-4 py-[.3vh] align-top leading-snug group-hover/row:bg-(--mark)/40 ${item.type === "DX" ? "text-[15px] first-letter:uppercase" : "text-[17px] font-[640]"} ${values(note, item.type).length ? "" : "text-line"}`}
                      >
                        {note.entities ? (
                          values(note, item.type).join(", ") || "––"
                        ) : i === 0 && g === 0 ? (
                          <span className="text-soft font-normal">Leyendo…</span>
                        ) : (
                          ""
                        )}
                      </td>
                    )
                  )}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}
