"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { downloadExcel } from "@/lib/files/excel";
import { ACCEPTED, readNoteFile } from "@/lib/files/read";
import { readNote, type ModelId } from "@/lib/models";
import {
  byEpisode,
  createNote,
  isUsed,
  lastNumber,
  loadNotes,
  onNotesChanged,
  saveNotes,
} from "@/lib/notes";
import { SAMPLES } from "@/lib/samples";
import { shiftEntities } from "@/lib/shift";
import type { Entity, Note } from "@/lib/types";
import DataTable from "./data-table";
import Logo from "./logo";
import { DateField, EpisodeField } from "./episode-date";
import ManyNotes from "./many-notes";
import ModelPicker, { Caret } from "./model-picker";
import Monitor from "./monitor";
import NewNotes from "./new-notes";
import NoteList, { NoteBar } from "./note-list";
import NoteSheet from "./note-sheet";
import ViewSwitch, { type View } from "./view-switch";

const EXAMPLES: Note[] = SAMPLES.map((sample, id) => ({
  ...sample,
  id,
  sample: true,
  entities: null,
}));

const field =
  "text-ink border-line focus:border-ink w-full min-w-0 border-b bg-transparent pb-0.5 font-[540] outline-none";

/** The bar and the page share their columns, so each control sits above what it changes. */
const columns =
  "lg:grid-cols-[minmax(340px,.5fr)_minmax(0,1fr)] xl:grid-cols-[232px_minmax(340px,.46fr)_minmax(0,1fr)]";

export default function Workbench() {
  const [view, setView] = useState<View>("monitor");
  const [model, setModel] = useState<ModelId>("crf");
  const [notes, setNotes] = useState(EXAMPLES);
  const [openId, setOpenId] = useState(0);
  const [problems, setProblems] = useState<string[]>([]);
  const [activeType, setActiveType] = useState<string | null>(null);
  const [focus, setFocus] = useState<{ entity: Entity; turn: number } | null>(null);
  const [dropping, setDropping] = useState(false);
  /** Notes that came together and may still need an episode and a date. */
  const [arrived, setArrived] = useState<number[]>([]);
  /** The episode being compared, or all of them. */
  const [episode, setEpisode] = useState<string | null>(null);
  const [removed, setRemoved] = useState<Note[]>([]);
  const [full, setFull] = useState(false);
  const files = useRef<HTMLInputElement>(null);
  const typing = useRef(false);
  const asked = useRef(new Map<number, string>());
  const lastId = useRef(0);

  const open = notes.find((n) => n.id === openId) ?? notes[0];
  const entities = open.entities ?? [];
  const own = notes.filter((n) => !n.sample && isUsed(n));
  const episodes = byEpisode(own);
  const shown = episodes.filter((e) => e.episode === episode);
  const compared = own.length
    ? (shown.length ? shown : episodes).flatMap((e) => e.notes)
    : notes.filter((n) => n.sample);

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

  // The notes of the last visit, and later the changes made in other tabs.
  useEffect(() => {
    const saved = loadNotes();
    if (saved.length) {
      setNotes([...saved, ...EXAMPLES]);
      setOpenId(Math.max(...saved.map((n) => n.id)));
    }
    return onNotesChanged((incoming) =>
      setNotes((now) => [
        ...now.filter((n) => !isUsed(n)),
        ...incoming.map((n) => {
          const known = now.find((k) => k.id === n.id);
          return known?.text === n.text ? { ...n, entities: known.entities } : n;
        }),
        ...now.filter((n) => n.sample),
      ])
    );
  }, []);

  useEffect(() => {
    // Before the saved notes arrive there is nothing to save.
    if (notes !== EXAMPLES) setFull(!saveNotes(notes));
  }, [notes]);

  useEffect(() => {
    if (!removed.length) return;
    const forget = setTimeout(() => setRemoved([]), 8000);
    return () => clearTimeout(forget);
  }, [removed]);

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
    setArrived([]);
    setView((now) => (now === "comparar" ? "monitor" : now));
  }, []);

  /** Puts new notes on top of the list. Without a name they are numbered. */
  const add = useCallback((incoming: { name?: string; text: string }[]) => {
    // The time makes the number different in every tab.
    lastId.current = Math.max(lastId.current + incoming.length, Date.now());
    const added = incoming.map(({ name, text }, i) =>
      createNote(lastId.current - i, name ?? "", text)
    );
    setNotes((now) => {
      const kept = now.filter(isUsed);
      const first = lastNumber(kept) + 1;
      return [...added.map((n, i) => (n.name ? n : { ...n, name: `Nota ${first + i}` })), ...kept];
    });
    setOpenId(added[0].id);
    setFocus(null);
    setProblems([]);
    setEpisode(null);
    setArrived(added.length > 1 ? added.map((n) => n.id) : []);
    setView((now) => (added.length > 1 ? "comparar" : now === "comparar" ? "monitor" : now));
  }, []);

  const create = () => {
    const empty = notes.find((n) => !isUsed(n));
    if (empty) show(empty.id);
    else add([{ text: "" }]);
  };

  const remove = (ids: number[]) => {
    const left = notes.filter((n) => !ids.includes(n.id));
    setNotes(left);
    setRemoved(notes.filter((n) => ids.includes(n.id) && isUsed(n)));
    if (ids.includes(openId)) setOpenId(left[0].id);
  };

  const undo = () => {
    setNotes((now) => [...removed, ...now]);
    setRemoved([]);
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

  /**
   * Goes to the place of the value on the monitor, which is the last one written, and then to the
   * other places with that kind of reading.
   */
  const pick = (type: string) => {
    const found = entities.filter((e) => e.type === type);
    if (!found.length) return;
    const at = found.findIndex(
      (e) => focus?.entity.type === type && e.start === focus.entity.start
    );
    find(at < 0 ? found.at(-1)! : found[(at + 1) % found.length]);
  };

  const ready = (view === "comparar" ? compared : [open]).filter((n) => n.entities?.length);
  const pickFiles = () => files.current?.click();
  const comparing = view === "comparar";
  const filing = notes.filter((n) => arrived.includes(n.id));
  const list = {
    notes,
    open: comparing ? null : open.id,
    onOpen: show,
    onNew: create,
    onFiles: pickFiles,
  };
  const alerts = [
    ...problems,
    ...(full ? ["No queda espacio en este navegador y la última nota no se guardó."] : []),
    ...(!comparing && open.error ? [open.error] : []),
  ];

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
          <ViewSwitch
            view={view}
            onChange={(next) => {
              setView(next);
              setArrived([]);
            }}
          />
          <div className="flex items-stretch gap-2 pr-5 max-sm:pr-4 lg:ml-auto">
            <ModelPicker model={model} onChange={setModel} />
            <button
              type="button"
              disabled={!ready.length}
              onClick={() => downloadExcel(ready.map((n) => ({ ...n, entities: n.entities! })))}
              aria-label="Descargar en Excel"
              title={comparing ? "Descargar todas estas notas" : "Descargar esta nota"}
              className="button button-bar flex items-center gap-2 self-center max-sm:px-3"
            >
              <DownloadMark />
              Excel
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
        <NoteList {...list} onRemove={remove} />
        {comparing && filing.length > 0 ? (
          <section aria-label="Notas nuevas" className="flex min-h-0 flex-col">
            <Alerts items={alerts} />
            <NewNotes notes={filing} onEdit={edit} onDone={() => setArrived([])} />
          </section>
        ) : comparing ? (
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
            {episodes.length > 1 && (
              <label className="bg-screen flex shrink-0 items-center gap-3 px-8 pt-4 text-[16px] max-sm:px-5">
                Episodio
                <span className="relative">
                  <select
                    value={shown.length ? episode! : "*"}
                    onChange={(e) => setEpisode(e.target.value === "*" ? null : e.target.value)}
                    className="bg-paper h-9 max-w-64 appearance-none truncate rounded-[3px] pr-9 pl-3 font-[540]"
                  >
                    <option value="*">Todos</option>
                    {episodes.map((e) => (
                      <option key={e.episode} value={e.episode}>
                        {e.episode || "Sin número"}
                      </option>
                    ))}
                  </select>
                  <Caret className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2" />
                </span>
              </label>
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
                <div className="flex flex-wrap gap-x-6 gap-y-1.5 text-[15px]">
                  <label className="text-soft flex min-w-40 flex-1 items-baseline gap-2">
                    Episodio
                    <EpisodeField note={open} onEdit={edit} className={field} />
                  </label>
                  <label className="text-soft flex items-baseline gap-2">
                    Fecha
                    <DateField note={open} onEdit={edit} className={field} />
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

      {removed.length > 0 && (
        <div
          role="status"
          className="bg-ink fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 gap-5 rounded-[3px] px-5 py-3 text-[16px] whitespace-nowrap text-white"
        >
          {removed.length > 1 ? `Quitaste ${removed.length} notas` : `Quitaste ${removed[0].name}`}
          <button type="button" onClick={undo} className="link">
            Deshacer
          </button>
        </div>
      )}

      {dropping && (
        <div className="bg-screen/95 text-ink pointer-events-none fixed inset-0 z-40 grid place-items-center text-[28px] font-[500]">
          Suelta las notas
        </div>
      )}
    </div>
  );
}

function DownloadMark() {
  return (
    <svg
      viewBox="0 0 16 16"
      width="16"
      aria-hidden
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
    >
      <path d="M8 1v9M3.8 6 8 10.2 12.2 6M1.5 11v3.5h13V11" />
    </svg>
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
