"use client";

import { useEffect, useRef, useState } from "react";
import { MODELS, isAvailable, type ModelId } from "@/lib/models";

export function Caret({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 10 6" width="10" className={className} fill="currentColor" aria-hidden>
      <path d="M0 0h10L5 6z" />
    </svg>
  );
}

type Props = { model: ModelId; onChange: (model: ModelId) => void };

const missing = MODELS.filter((m) => !isAvailable(m));

function CodeLink() {
  return (
    <a className="text-ink underline" href="https://github.com/Herreran903/medai-frontend#modelos">
      código del proyecto
    </a>
  );
}

/** Under the list of notes: the models that can read them, one click away. */
export function ModelList({ model, onChange }: Props) {
  return (
    <section aria-label="Modelo" className="shrink-0 pb-4">
      <h2 className="text-soft px-6 pt-4 pb-1.5 text-[14px]">Modelo que lee la nota</h2>
      {MODELS.filter(isAvailable).map((m) => (
        <button
          key={m.id}
          type="button"
          title={m.about}
          aria-pressed={m.id === model}
          onClick={() => onChange(m.id)}
          className="side-row py-1.5 text-[16px] font-[540]"
        >
          {m.name}
        </button>
      ))}
      {missing.length > 0 && (
        <p className="text-soft pt-2 pr-3 pl-6 text-[13.5px] leading-snug [@media(max-height:760px)]:hidden">
          Hay otros {missing.length} que necesitan un servidor propio. Están en el <CodeLink />.
        </p>
      )}
    </section>
  );
}

/** The same choice as a menu, for narrow screens. */
export default function ModelPicker({ model, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    const escape = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("pointerdown", outside);
    addEventListener("keydown", escape);
    return () => {
      removeEventListener("pointerdown", outside);
      removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div ref={box} className="relative flex xl:hidden">
      <button
        type="button"
        className="tab flex items-center gap-1.5 max-sm:px-2"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="max-sm:hidden">Modelo</span>
        {MODELS.find((m) => m.id === model)?.name}
        <Caret />
      </button>
      {open && (
        <div className="bg-paper text-ink absolute top-full right-0 z-30 w-80 py-1.5 shadow-[0_6px_16px_rgba(0,0,0,.22)]">
          {MODELS.map((m) => (
            <button
              key={m.id}
              type="button"
              disabled={!isAvailable(m)}
              aria-pressed={m.id === model}
              onClick={() => {
                onChange(m.id);
                setOpen(false);
              }}
              className="enabled:hover:bg-side aria-pressed:bg-side block w-full px-5 py-2 text-left disabled:opacity-50"
            >
              <span className="block font-[560]">{m.name}</span>
              <span className="text-soft block text-[14px] leading-snug">{m.about}</span>
            </button>
          ))}
          {missing.length > 0 && (
            <p className="text-soft px-5 pt-1.5 pb-2 text-[14px] leading-snug">
              Los modelos en gris necesitan un servidor propio. Puedes correrlos con el <CodeLink />
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
