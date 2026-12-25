"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { entityInfo } from "@/lib/entities";
import type { Entity } from "@/lib/types";

type Props = {
  id: number;
  text: string;
  entities: Entity[];
  /** Entity to bring into view, chosen from the values. */
  focus: { entity: Entity; turn: number } | null;
  activeType: string | null;
  onActive: (type: string | null) => void;
  onChange: (text: string) => void;
  onPaste: () => void;
  onFiles: () => void;
};

/**
 * The note, always editable. The text field is transparent and sits on top of a copy of the text
 * that carries the marks, so both share every line break.
 */
export default function NoteSheet({
  id,
  text,
  entities,
  focus,
  activeType,
  onActive,
  onChange,
  onPaste,
  onFiles,
}: Props) {
  const page = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const [tag, setTag] = useState<{ x: number; y: number; type: string } | null>(null);

  const pieces = useMemo(() => {
    const out: React.ReactNode[] = [];
    let at = 0;
    entities.forEach((entity, i) => {
      if (entity.start < at) return;
      const info = entityInfo(entity.type);
      out.push(text.slice(at, entity.start));
      out.push(
        <mark
          key={i}
          data-type={entity.type}
          data-start={entity.start}
          data-group={info?.group}
          className={`rounded-[2px] bg-(--mark) [box-decoration-break:clone] text-transparent ring-(--mark) transition-shadow duration-150 ${
            activeType === entity.type ? "shadow-[0_0_0_2px_var(--deep)]" : "ring-2"
          }`}
        >
          {text.slice(entity.start, entity.end)}
        </mark>
      );
      at = entity.end;
    });
    // The last line break needs something after it to take up space.
    out.push(text.slice(at) + "\u200b");
    return out;
  }, [text, entities, activeType]);

  useEffect(() => {
    if (!focus) return;
    const mark = copy.current?.querySelector(`[data-start="${focus.entity.start}"]`);
    mark?.scrollIntoView({ block: "center", behavior: "smooth" });
    // The other marks of the same kind are outlined too, so this one gets a thicker line for a while.
    const line = (width: number) => ({ boxShadow: `0 0 0 ${width}px var(--deep)` });
    mark?.animate([line(5), { ...line(5), offset: 0.7 }, line(2)], 1800);
  }, [focus]);

  // A new note is ready to be written.
  useEffect(() => {
    if (!field.current?.value) field.current?.focus();
  }, [id]);

  const point = (event: React.PointerEvent) => {
    const mark = document
      .elementsFromPoint(event.clientX, event.clientY)
      .find((el): el is HTMLElement => el instanceof HTMLElement && el.dataset.type !== undefined);
    const type = mark?.dataset.type ?? null;
    if (type !== (tag?.type ?? null)) onActive(type);
    if (!mark || !type) return setTag(null);
    const box = mark.getClientRects()[0];
    const sheet = page.current!.getBoundingClientRect();
    setTag({ x: box.left - sheet.left, y: box.top - sheet.top + page.current!.scrollTop, type });
  };

  const info = tag && entityInfo(tag.type);
  const shared =
    "col-start-1 row-start-1 w-full whitespace-pre-wrap break-words px-8 pt-4 pb-8 max-sm:px-5";

  return (
    <div
      ref={page}
      className={`thin-scroll relative min-h-0 flex-1 overflow-y-auto text-[17px] leading-[30px] ${text ? "max-sm:min-h-72" : "max-lg:min-h-[240px]"}`}
      onPointerMove={point}
      onPointerLeave={() => {
        setTag(null);
        onActive(null);
      }}
    >
      <div className="grid min-h-full">
        <div ref={copy} aria-hidden className={`${shared} text-transparent`}>
          {pieces}
        </div>
        <textarea
          ref={field}
          value={text}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label="Nota clínica"
          placeholder="Escribe aquí la nota clínica"
          className={`${shared} placeholder:text-soft h-full resize-none overflow-hidden bg-transparent outline-none`}
        />
      </div>
      {!text && (
        <div className="absolute inset-x-8 top-18 text-[16px] leading-snug max-sm:inset-x-5">
          <button type="button" onClick={onPaste} className="button">
            Pegar lo copiado
          </button>
          <p className="mt-5 max-w-[36ch]">
            O{" "}
            <button type="button" onClick={onFiles} className="link">
              sube una o varias notas
            </button>{" "}
            en Word, PDF o TXT. También puedes arrastrarlas hasta aquí. Se guarda solo en este
            navegador.
          </p>
        </div>
      )}
      {tag && info && (
        <span
          data-group={info.group}
          className="pointer-events-none absolute z-10 -translate-y-full bg-(--deep) px-2 py-0.5 text-[13px] leading-snug whitespace-nowrap text-white"
          style={{ left: Math.max(tag.x, 8), top: tag.y - 5 }}
        >
          {info.full}
        </span>
      )}
    </div>
  );
}
