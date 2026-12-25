"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { MODELS, isAvailable, type ModelId } from "@/lib/models";

export default function ModelPicker({
  model,
  onChange,
}: {
  model: ModelId;
  onChange: (model: ModelId) => void;
}) {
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

  const missing = MODELS.some((m) => !isAvailable(m));

  return (
    <div ref={box} className="relative">
      <button
        type="button"
        className="button button-bar"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span className="font-[500] opacity-75 max-sm:hidden">Modelo</span>
        {MODELS.find((m) => m.id === model)?.name}
        <ChevronDown className={`size-4 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div className="bg-paper text-ink absolute top-full right-0 z-30 mt-1.5 w-80 rounded-xl p-1.5 shadow-[0_18px_50px_-12px_rgba(22,52,58,.35)]">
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
              className="enabled:hover:bg-mist flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left disabled:opacity-50"
            >
              <span className="flex-1">
                <span className="block font-[620]">{m.name}</span>
                <span className="text-soft block text-[14px] leading-snug">{m.about}</span>
              </span>
              {m.id === model && <Check className="text-teal size-5" />}
            </button>
          ))}
          {missing && (
            <p className="text-soft px-3 pt-1.5 pb-2 text-[14px] leading-snug">
              Los modelos en gris necesitan un servidor propio. Puedes correrlos con el{" "}
              <a
                className="text-teal font-[550] underline"
                href="https://github.com/Herreran903/medai-frontend#modelos"
              >
                código del proyecto
              </a>
              .
            </p>
          )}
        </div>
      )}
    </div>
  );
}
