"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { entityInfo } from "@/lib/entities";
import type { Entity } from "@/lib/types";

type Props = {
  text: string;
  entities: Entity[];
  /** Entity to bring into view, chosen from the values. */
  focus: { entity: Entity; turn: number } | null;
  activeType: string | null;
  onActive: (type: string | null) => void;
  onChange: (text: string) => void;
};

/**
 * The note, always editable. The text field is transparent and sits on top of a copy of the text
 * that carries the marks, so both share every line break.
 */
export default function NoteSheet({
  text,
  entities,
  focus,
  activeType,
  onActive,
  onChange,
}: Props) {
  const page = useRef<HTMLDivElement>(null);
  const copy = useRef<HTMLDivElement>(null);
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
          className={`rounded-[4px] bg-(--mark) [box-decoration-break:clone] text-transparent ring-(--mark) transition-shadow duration-150 ${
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
  }, [focus]);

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
      className="thin-scroll relative min-h-0 flex-1 overflow-y-auto text-[17px] leading-[30px] max-sm:min-h-72"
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
          value={text}
          onChange={(e) => onChange(e.target.value)}
          spellCheck={false}
          aria-label="Nota clínica"
          placeholder="Escribe o pega aquí la nota clínica"
          className={`${shared} placeholder:text-soft h-full resize-none overflow-hidden bg-transparent outline-none`}
        />
      </div>
      {tag && info && (
        <span
          data-group={info.group}
          className="pointer-events-none absolute z-10 -translate-y-full rounded-md bg-(--deep) px-2 py-0.5 text-[13px] leading-snug whitespace-nowrap text-white"
          style={{ left: Math.max(tag.x, 8), top: tag.y - 5 }}
        >
          {info.about}
        </span>
      )}
    </div>
  );
}
