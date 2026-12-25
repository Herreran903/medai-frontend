import type { Entity } from "./types.ts";

/** What moves on the monitor, taken from the note. Missing data keeps a calm default. */
export type Vitals = {
  /** Breaths per minute. */
  rate: number;
  /** Share of each breath spent breathing in, from the I:E ratio. */
  inhale: number;
  /** Tidal volume in mL. */
  volume: number;
  /** Pressure left in the lungs after breathing out, in cmH2O. */
  peep: number;
  /** Heartbeats per minute. */
  heart: number;
  /** Which of those values came from the note. */
  read: Set<string>;
};

const inside = (n: number, low: number, high: number) => (n >= low && n <= high ? n : undefined);

export function readVitals(entities: Entity[]): Vitals {
  const read = new Set<string>();
  const last = (type: string) => entities.findLast((e) => e.type === type)?.code ?? "";
  const number = (type: string, low: number, high: number, fallback: number) => {
    // "14/20" is what was set and what was measured. The first one drives the ventilator.
    const value = inside(parseFloat(last(type)), low, high);
    if (value !== undefined) read.add(type);
    return value ?? fallback;
  };
  const [i, e] = last("I_E").split(/[:/]/).map(Number);
  const inhale = inside(i / (i + e), 0.1, 0.8);
  if (inhale !== undefined) read.add("I_E");
  return {
    rate: number("FR", 4, 60, 13),
    inhale: inhale ?? 1 / 3,
    volume: number("VT", 80, 1200, 420),
    peep: number("PEEP", 0, 30, 5),
    heart: number("FC", 25, 230, 70),
    read,
  };
}

/** Air inside the lungs at a moment of the breath, from 0 (rest) to 1 (full). */
export function airAt(phase: number, inhale: number): number {
  if (phase < inhale) {
    const t = phase / inhale;
    return t < 0.82 ? Math.sin(((t / 0.82) * Math.PI) / 2) ** 1.15 : 1;
  }
  const t = (phase - inhale) / (1 - inhale);
  return Math.exp(-4.6 * t) * (1 - t ** 6);
}

const bump = (t: number, at: number, width: number) => Math.exp(-(((t - at) / width) ** 2));

/** Electrocardiogram at a moment of the beat, with the QRS peak at 1. Schematic, not diagnostic. */
export function pulseAt(phase: number, rate: number): number {
  // Fast hearts shorten the rest between beats more than the beat itself.
  const seconds = (phase * 60) / rate;
  const squeeze = Math.min(1, 60 / rate / 0.75);
  const t = seconds / squeeze;
  return (
    0.13 * bump(t, 0.1, 0.035) -
    0.12 * bump(t, 0.2, 0.018) +
    bump(t, 0.24, 0.021) -
    0.26 * bump(t, 0.282, 0.02) +
    0.24 * bump(t, 0.47, 0.055)
  );
}

/** How squeezed the heart is, from 0 to 1. It follows the QRS peak. */
export function squeezeAt(phase: number, rate: number): number {
  const t = (phase * 60) / rate / Math.min(1, 60 / rate / 0.75);
  return t < 0.24 ? 0 : Math.sin(Math.min((t - 0.24) / 0.3, 1) * Math.PI);
}
