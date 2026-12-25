"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Download, FolderOpen } from "lucide-react";
import { downloadExcel } from "@/lib/files/excel";
import { ACCEPTED, readNoteFile } from "@/lib/files/read";
import { readNote, type ModelId } from "@/lib/models";
import { SAMPLES } from "@/lib/samples";
import { shiftEntities } from "@/lib/shift";
import type { Entity } from "@/lib/types";
import Logo from "./logo";
import ManyNotes, { type Note } from "./many-notes";
import ModelPicker from "./model-picker";
import Monitor from "./monitor";
import NoteSheet from "./note-sheet";

type View = "una" | "varias";

type Sheet = { name: string; text: string; episode: string; date: string };

const OWN = SAMPLES.length;
const SHEETS: Sheet[] = [...SAMPLES, { name: "Tu nota", text: "" }].map((s) => ({
  ...s,
  episode: "",
  date: "",
}));

let nextId = 1;

export default function Workbench() {
  const [view, setView] = useState<View>("una");
  const [model, setModel] = useState<ModelId>("crf");
  const [sheets, setSheets] = useState(SHEETS);
  const [open, setOpen] = useState(0);
  const [entities, setEntities] = useState<Entity[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ entity: Entity; turn: number } | null>(null);
  const [notes, setNotes] = useState<Note[]>([]);
  const [dropping, setDropping] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const typing = useRef(false);
  const sheet = sheets[open];
  const { text } = sheet;

  // While someone types, the note is read again a moment after the last key.
  useEffect(() => {
    if (!text.trim()) return;
    let stale = false;
    const wait = setTimeout(
      () => {
        readNote(model, text).then(
          (reading) => {
            if (stale) return;
            setEntities(reading);
            setError(null);
            // The other examples are read ahead, so changing sheets is immediate.
            for (const sample of SAMPLES) readNote(model, sample.text).catch(() => {});
          },
          (problem: Error) => !stale && setError(problem.message)
        );
      },
      typing.current ? 180 : 0
    );
    return () => {
      stale = true;
      clearTimeout(wait);
    };
  }, [text, model]);

  /** Changes a sheet and puts it on top. The marks follow the text until the model answers. */
  const show = useCallback(
    (index: number, change: Partial<Sheet> = {}) => {
      const next = change.text ?? sheets[index].text;
      setEntities((now) => (index === open && next.trim() ? shiftEntities(now, text, next) : []));
      typing.current = index === open;
      setFocus(null);
      setError(null);
      setOpen(index);
      setSheets((now) => now.map((s, i) => (i === index ? { ...s, ...change } : s)));
    },
    [sheets, open, text]
  );

  const pick = useCallback(
    (type: string) => {
      const found = entities.filter((e) => e.type === type);
      if (!found.length) return;
      setFocus((now) => {
        const at =
          now?.entity.type === type ? found.findIndex((e) => e.start === now.entity.start) : -1;
        return { entity: found[(at + 1) % found.length], turn: (now?.turn ?? 0) + 1 };
      });
    },
    [entities]
  );

  const editNote = useCallback((id: number, change: Partial<Note>) => {
    setNotes((now) => now.map((n) => (n.id === id ? { ...n, ...change } : n)));
  }, []);

  const addNotes = useCallback(
    async (incoming: { name: string; read: () => Promise<string> }[]) => {
      const added = incoming.map(({ name, read }) => ({
        read,
        note: { id: nextId++, name, text: "", episode: "", date: "", entities: null } as Note,
      }));
      setNotes((now) => [...now, ...added.map((a) => a.note)]);
      for (const { read, note } of added) {
        try {
          const content = await read();
          const reading = await readNote(model, content);
          editNote(note.id, { text: content, entities: reading });
        } catch (problem) {
          editNote(note.id, { error: (problem as Error).message });
        }
      }
    },
    [model, editNote]
  );

  const changeModel = (next: ModelId) => {
    setModel(next);
    for (const note of notes) {
      if (note.error) continue;
      editNote(note.id, { entities: null });
      readNote(next, note.text).then(
        (reading) => editNote(note.id, { entities: reading }),
        (problem: Error) => editNote(note.id, { error: problem.message })
      );
    }
  };

  const take = useCallback(
    async (list: FileList | null) => {
      const chosen = [...(list ?? [])];
      if (!chosen.length) return;
      if (chosen.length > 1 || view === "varias") {
        setView("varias");
        await addNotes(chosen.map((file) => ({ name: file.name, read: () => readNoteFile(file) })));
        return;
      }
      try {
        show(OWN, { text: await readNoteFile(chosen[0]), episode: "", date: "" });
      } catch (problem) {
        setError((problem as Error).message);
      }
    },
    [view, addNotes, show]
  );

  const ready = notes.filter((n) => n.entities);
  const canDownload = view === "una" ? entities.length > 0 : ready.length > 0;
  const download = () =>
    downloadExcel(
      view === "una"
        ? [{ ...sheet, entities }]
        : ready.map((n) => ({ ...n, entities: n.entities! }))
    );

  return (
    <div
      className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropping(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDropping(false);
        void take(e.dataTransfer.files);
      }}
    >
      <header className="bg-bar grid shrink-0 grid-cols-[1fr_auto_1fr] items-center gap-x-3 px-8 py-3 text-white max-md:grid-cols-[1fr_auto] max-sm:px-5">
        <h1>
          <Logo />
        </h1>
        <nav className="flex gap-7 max-md:order-last max-md:col-span-2">
          {(
            [
              ["una", "Una nota"],
              ["varias", "Varias notas"],
            ] as const
          ).map(([id, name]) => (
            <button
              key={id}
              type="button"
              aria-pressed={view === id}
              onClick={() => setView(id)}
              className="tab tab-bar"
            >
              {name}
            </button>
          ))}
        </nav>
        <div className="flex gap-2 justify-self-end">
          <ModelPicker model={model} onChange={changeModel} />
          <button
            type="button"
            disabled={!canDownload}
            onClick={download}
            className="button button-bar-main"
            title="Descargar los datos en Excel"
          >
            <Download className="size-5" strokeWidth={2.4} />
            <span className="max-sm:hidden">Descargar</span>
          </button>
        </div>
      </header>

      <input
        ref={files}
        type="file"
        multiple
        accept={ACCEPTED}
        className="hidden"
        onChange={(e) => {
          void take(e.target.files);
          e.target.value = "";
        }}
      />

      {view === "varias" ? (
        <main className="flex min-h-0 flex-1 flex-col">
          <ManyNotes
            notes={notes}
            onFiles={() => files.current?.click()}
            onSamples={() =>
              addNotes(SAMPLES.map((s) => ({ name: s.name, read: async () => s.text })))
            }
            onOpen={(note) => {
              show(OWN, { text: note.text, episode: note.episode, date: note.date });
              setView("una");
            }}
            onEdit={editNote}
            onRemove={(id) => setNotes((now) => now.filter((n) => n.id !== id))}
          />
        </main>
      ) : (
        <main className="grid min-h-0 flex-1 max-lg:grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(360px,.5fr)_minmax(0,1fr)]">
          <section className="flex min-h-0 flex-col">
            <div className="border-line mx-8 mt-2 flex shrink-0 gap-6 border-b text-[15px] max-sm:mx-5">
              {sheets.map((s, i) => (
                <button
                  key={s.name}
                  type="button"
                  aria-pressed={i === open}
                  onClick={() => show(i)}
                  className="tab -mb-px"
                >
                  {s.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => files.current?.click()}
                aria-label="Abrir archivo"
                title="Abrir archivo TXT o DOCX"
                className="text-teal hover:bg-mist my-1 ml-auto rounded-md px-1.5"
              >
                <FolderOpen className="size-5" />
              </button>
            </div>
            <div className="flex shrink-0 gap-6 px-8 pt-4 text-[15px] max-sm:px-5">
              <label className="text-soft flex min-w-0 flex-1 items-baseline gap-2">
                Episodio
                <input
                  value={sheet.episode}
                  onChange={(e) => show(open, { episode: e.target.value })}
                  placeholder="Sin número"
                  className="text-ink placeholder:text-soft/60 w-full min-w-0 bg-transparent font-[560] outline-none placeholder:font-[400]"
                />
              </label>
              <label className="text-soft flex items-baseline gap-2">
                Fecha
                <input
                  type="date"
                  value={sheet.date}
                  onChange={(e) => show(open, { date: e.target.value })}
                  className={`bg-transparent outline-none ${sheet.date ? "text-ink font-[560]" : "text-soft/70"}`}
                />
              </label>
            </div>
            <NoteSheet
              text={text}
              entities={entities}
              focus={focus}
              activeType={activeType}
              onActive={setActiveType}
              onChange={(next) => show(open, { text: next })}
            />
            {error && (
              <p
                role="alert"
                className="mx-8 mb-6 shrink-0 text-[15px] font-[560] text-[#a33a2c] max-sm:mx-5"
              >
                {error}
              </p>
            )}
          </section>
          <Monitor
            entities={entities}
            activeType={activeType}
            onActive={setActiveType}
            onPick={pick}
          />
        </main>
      )}

      {dropping && (
        <div className="bg-screen/95 text-teal-deep pointer-events-none fixed inset-0 z-40 grid place-items-center text-[28px] font-[620]">
          Suelta las notas
        </div>
      )}
    </div>
  );
}
