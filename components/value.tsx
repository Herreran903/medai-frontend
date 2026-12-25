"use client";

import { entityInfo } from "@/lib/entities";
import type { Entity } from "@/lib/types";

/** PaCO₂ and friends. The typeface has no small numbers, so they are lowered here. */
export function Name({ children }: { children: string }) {
  return children.split(/([₂₃])/).map((part, i) =>
    part === "₂" || part === "₃" ? (
      <sub key={i} className="bottom-[-0.2em] text-[0.72em]">
        {part === "₂" ? 2 : 3}
      </sub>
    ) : (
      part
    )
  );
}

export type ValueProps = {
  type: string;
  entities: Entity[];
  size: "lead" | "small";
  /** Hides the meaning when the name already says it. */
  plain?: boolean;
  activeType: string | null;
  onActive: (type: string | null) => void;
  /** Shows the next place where this value was written. */
  onPick: (type: string) => void;
};

const SIZES = {
  lead: "text-[clamp(34px,calc(11.5vh-37px),72px)] leading-[.98] tracking-[-0.045em]",
  small: "text-[clamp(20px,2.9vh,27px)] leading-[1.12] tracking-[-0.02em]",
};

/** One reading of the monitor. The unit goes with the name, as in a bedside monitor. */
export default function Value({
  type,
  entities,
  size,
  plain,
  activeType,
  onActive,
  onPick,
}: ValueProps) {
  const info = entityInfo(type)!;
  const found = entities.filter((e) => e.type === type);
  const last = found.at(-1);
  const value = last?.code ?? last?.text;
  return (
    <button
      type="button"
      disabled={!last}
      title={info.means}
      onPointerEnter={() => last && onActive(type)}
      onPointerLeave={() => onActive(null)}
      onFocus={() => last && onActive(type)}
      onBlur={() => onActive(null)}
      onClick={() => onPick(type)}
      className="block min-w-0 self-start text-left tabular-nums"
    >
      <span className="text-soft block truncate text-[13.5px] leading-snug">
        <b className={`font-[620] ${last ? "text-(--deep)" : "opacity-60"}`}>
          <Name>{info.name}</Name>
        </b>{" "}
        {last && info.unit && <Name>{info.unit}</Name>}
      </span>
      <span
        className={`block w-fit max-w-full truncate rounded-[2px] font-[620] transition-[background-color,box-shadow] duration-150 first-letter:uppercase ${SIZES[size]} ${(value?.length ?? 0) > 8 ? "text-[20px]!" : ""} ${last ? "text-(--deep)" : "text-[#9db4c0]"} ${activeType === type ? "bg-(--mark) shadow-[0_0_0_4px_var(--mark)]" : ""}`}
      >
        {value ?? "––"}
      </span>
      {!plain && (
        <span className="text-soft mt-[.25vh] block text-[13px] leading-[1.15]">
          <Name>{info.short}</Name>
        </span>
      )}
    </button>
  );
}
