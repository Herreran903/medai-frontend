"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { downloadExcel } from "@/lib/files/excel";
import { ACCEPTED, readNoteFile } from "@/lib/files/read";
import { readNote, type ModelId } from "@/lib/models";
import { SAMPLES } from "@/lib/samples";
import { shiftEntities } from "@/lib/shift";
import type { Entity, Note } from "@/lib/types";
import DataTable from "./data-table";
import Logo from "./logo";
import ManyNotes from "./many-notes";
import ModelPicker, { ModelList } from "./model-picker";
import Monitor from "./monitor";
import NoteList, { NoteBar } from "./note-list";
import NoteSheet from "./note-sheet";
import ViewSwitch, { type View } from "./view-switch";

const note = (id: number, name: string, text: string, sample = false): Note => ({
  id,
  name,
  text,
  episode: "",
  date: "",
  sample,
  entities: null,
});

const EXAMPLES = SAMPLES.map((s, i) => note(i, s.name, s.text, true));

/** Notes without a name are numbered after the last one. */
const lastNumber = (notes: Note[]) =>
  Math.max(0, ...notes.map((n) => Number(/^Nota (\d+)$/.exec(n.name)?.[1] ?? 0)));

/** The bar and the page share their columns, so each control sits above what it changes. */
const columns =
  "lg:grid-cols-[minmax(340px,.5fr)_minmax(0,1fr)] xl:grid-cols-[232px_minmax(340px,.46fr)_minmax(0,1fr)]";

/** A new note that was left empty goes away by itself. */
const isUsed = (n: Note) => n.sample || n.text.trim() !== "";

export default function Workbench() {
  const [view, setView] = useState<View>("monitor");
  const [model, setModel] = useState<ModelId>("crf");
  const [notes, setNotes] = useState(EXAMPLES);
  const [openId, setOpenId] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ entity: Entity; turn: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const typing = useRef(false);
  const asked = useRef(new Map<number, string>());
  const nextId = useRef(EXAMPLES.length);

  const open = notes.find((n) => n.id === openId) ?? notes[0];
  const entities = open.entities ?? [];
  const own = notes.filter((n) => !n.sample && isUsed(n));
  const compared = own.length ? own : notes.filter((n) => n.sample);

  const edit = useCallback((id: number, change: Partial<Note>) => {
    setNotes((now) =>
      now.map((n) => {
        if (n.id !== id) return n;
        const next = { ...n, ...change };
        // The marks follow the text until the model answers.
        if (change.text !== undefined)
          next.entities = change.text.trim()
            ? shiftEntities(n.entities ?? [], n.text, change.text)
            : [];
        return next;
      })
    );
  }, []);

  // Reads whatever has changed. The open note goes first, and while someone types it waits for
  // the last key.
  useEffect(() => {
    const byTurn = [...notes].sort((a, b) => Number(b.id === openId) - Number(a.id === openId));
    for (const { id, text } of byTurn) {
      const question = `${model} ${text}`;
      if (asked.current.get(id) === question) continue;
      asked.current.set(id, question);
      if (!text.trim()) continue;
      const read = () => {
        if (asked.current.get(id) !== question) return;
        const answer = (change: Partial<Note>) =>
          asked.current.get(id) === question && edit(id, change);
        readNote(model, text).then(
          (found) => answer({ entities: found, error: undefined }),
          (problem: Error) => answer({ error: problem.message })
        );
      };
      if (id === openId && typing.current) setTimeout(read, 180);
      else read();
    }
    typing.current = false;
  }, [notes, model, openId, edit]);

  const show = useCallback((id: number) => {
    setNotes((now) => now.filter((n) => n.id === id || isUsed(n)));
    setOpenId(id);
    setFocus(null);
    setProblems([]);
    setView((now) => (now === "comparar" ? "monitor" : now));
  }, []);

  /** Puts new notes on top of the list. Without a name they are numbered. */
  const add = useCallback((incoming: { name?: string; text: string }[]) => {
    const added = incoming.map(({ name, text }) => note(nextId.current++, name ?? "", text));
    setNotes((now) => {
      const kept = now.filter(isUsed);
      const first = lastNumber(kept) + 1;
      return [...added.map((n, i) => (n.name ? n : { ...n, name: `Nota ${first + i}` })), ...kept];
    });
    setOpenId(added[0].id);
    setFocus(null);
    setProblems([]);
    setView((now) => (added.length > 1 ? "comparar" : now === "comparar" ? "monitor" : now));
  }, []);

  const create = () => {
    const empty = notes.find((n) => !isUsed(n));
    if (empty) show(empty.id);
    else add([{ text: "" }]);
  };

  const remove = (id: number) => {
    const left = notes.filter((n) => n.id !== id);
    setNotes(left);
    if (id === openId) setOpenId(left[0].id);
  };

  const take = useCallback(
    async (list: Iterable<File> | null) => {
      const chosen = [...(list ?? [])];
      if (!chosen.length) return;
      const wrong: string[] = [];
      const read = await Promise.all(
        chosen.map(async (file) => {
          try {
            return { name: file.name.replace(/\.[^.]+$/, ""), text: await readNoteFile(file) };
          } catch (problem) {
            wrong.push((problem as Error).message);
            return null;
          }
        })
      );
      const good = read.filter((r) => r !== null);
      if (good.length) add(good);
      setProblems(wrong);
    },
    [add]
  );

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim()) edit(open.id, { text });
      else setProblems(["No hay texto copiado. Copia la nota y vuelve a intentarlo."]);
    } catch {
      setProblems(["El navegador no dejó leer lo copiado. Pega con Ctrl y V."]);
    }
  };

  // Pasting anywhere outside a text field starts a new note.
  useEffect(() => {
    const onPaste = (event: ClipboardEvent) => {
      const text = event.clipboardData?.getData("text/plain") ?? "";
      const copied = [...(event.clipboardData?.files ?? [])];
      if (!text && copied.length) {
        event.preventDefault();
        void take(copied);
      } else if (text.trim() && !(event.target as Element).closest?.("input, textarea"))
        add([{ text }]);
    };
    addEventListener("paste", onPaste);
    return () => removeEventListener("paste", onPaste);
  }, [take, add]);

  const find = (entity: Entity) => setFocus((now) => ({ entity, turn: (now?.turn ?? 0) + 1 }));

  /** Goes to the next place where that kind of reading was written. */
  const pick = (type: string) => {
    const found = entities.filter((e) => e.type === type);
    if (!found.length) return;
    const at =
      focus?.entity.type === type ? found.findIndex((e) => e.start === focus.entity.start) : -1;
    find(found[(at + 1) % found.length]);
  };

  const ready = (view === "comparar" ? compared : [open]).filter((n) => n.entities?.length);
  const pickFiles = () => files.current?.click();
  const comparing = view === "comparar";
  const list = {
    notes,
    open: comparing ? null : open.id,
    onOpen: show,
    onNew: create,
    onFiles: pickFiles,
  };
  const alerts = [...problems, ...(!comparing && open.error ? [open.error] : [])];

  return (
    <div
      className="flex min-h-dvh flex-col lg:h-dvh lg:overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDropping(e.dataTransfer.types.includes("Files"));
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && setDropping(false)}
      onDrop={(e) => {
        setDropping(false);
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        void take(e.dataTransfer.files);
      }}
    >
      <header
        className={`bg-bar grid shrink-0 grid-cols-[1fr_auto] text-white lg:h-[60px] ${columns}`}
      >
        <h1 className="flex items-center px-6 max-xl:px-8 max-lg:h-14 max-sm:px-5 xl:col-span-2">
          <Logo />
        </h1>
        <div className="contents lg:flex">
          <ViewSwitch view={view} onChange={setView} />
          <div className="flex items-stretch pr-5 max-sm:pr-4 lg:ml-auto">
            <ModelPicker model={model} onChange={setModel} />
            <button
              type="button"
              disabled={!ready.length}
              onClick={() => downloadExcel(ready.map((n) => ({ ...n, entities: n.entities! })))}
              className="button button-bar self-center max-xl:ml-2 max-sm:ml-0 max-sm:px-3"
              title={comparing ? "Todas las notas" : "Solo esta nota"}
            >
              Descargar<span className="max-sm:hidden"> en Excel</span>
            </button>
          </div>
        </div>
      </header>

      <input
        ref={files}
        type="file"
        multiple
        accept={ACCEPTED}
        aria-label="Archivos de notas"
        className="hidden"
        onChange={(e) => {
          void take(e.target.files);
          e.target.value = "";
        }}
      />

      <NoteBar {...list} />
      <main
        className={`grid min-h-0 flex-1 max-lg:grid-cols-[minmax(0,1fr)] ${
          comparing ? "xl:grid-cols-[232px_minmax(0,1fr)]" : columns
        }`}
      >
        <NoteList {...list} onRemove={remove}>
          <ModelList model={model} onChange={setModel} />
        </NoteList>
        {comparing ? (
          <section aria-label="Comparación de notas" className="flex min-h-0 flex-col">
            {own.length < 2 && (
              <p className="bg-screen shrink-0 px-8 pt-4 text-[16px] leading-snug max-sm:px-5">
                {own.length ? "Aquí solo hay una nota. " : "Estas son las de ejemplo. "}
                <button type="button" onClick={pickFiles} className="link">
                  {own.length ? "Sube más" : "Sube varias tuyas"}
                </button>{" "}
                y quedan una al lado de la otra.
              </p>
            )}
            <Alerts items={alerts} />
            <ManyNotes notes={compared} onOpen={show} onEdit={edit} onRemove={remove} />
          </section>
        ) : (
          <>
            <section aria-label="Nota" className="flex min-h-0 flex-col">
              <div className="shrink-0 px-8 pt-4 max-sm:px-5">
                <h2 className="mb-1.5 truncate text-[20px] leading-tight font-[560] max-xl:sr-only">
                  {open.name}
                </h2>
                <div className="flex gap-6 text-[15px]">
                  <label className="text-soft flex min-w-0 flex-1 items-baseline gap-2">
                    Episodio
                    <input
                      value={open.episode}
                      onChange={(e) => edit(open.id, { episode: e.target.value })}
                      placeholder="––"
                      className="text-ink placeholder:text-soft/60 w-full min-w-0 bg-transparent font-[560] outline-none placeholder:font-[400]"
                    />
                  </label>
                  <label className="text-soft flex items-baseline gap-2">
                    Fecha
                    <input
                      type="date"
                      value={open.date}
                      onChange={(e) => edit(open.id, { date: e.target.value })}
                      className={`bg-transparent outline-none ${open.date ? "text-ink font-[560]" : "text-soft/70"}`}
                    />
                  </label>
                </div>
              </div>
              <Alerts items={alerts} />
              <NoteSheet
                id={open.id}
                text={open.text}
                entities={entities}
                focus={focus}
                activeType={activeType}
                onActive={setActiveType}
                onChange={(text) => {
                  typing.current = true;
                  edit(open.id, { text });
                }}
                onPaste={paste}
                onFiles={pickFiles}
              />
            </section>
            {view === "monitor" ? (
              <Monitor
                entities={entities}
                activeType={activeType}
                onActive={setActiveType}
                onPick={pick}
              />
            ) : (
              <DataTable
                entities={entities}
                activeType={activeType}
                onActive={setActiveType}
                onFind={find}
              />
            )}
          </>
        )}
      </main>

      {dropping && (
        <div className="bg-screen/95 text-ink pointer-events-none fixed inset-0 z-40 grid place-items-center text-[28px] font-[500]">
          Suelta las notas
        </div>
      )}
    </div>
  );
}

function Alerts({ items }: { items: string[] }) {
  if (!items.length) return null;
  return (
    <div
      role="alert"
      className="mx-8 my-3 shrink-0 space-y-1 text-[15px] leading-snug font-[560] text-[#a33a2c] max-sm:mx-5"
    >
      {items.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </div>
  );
}
