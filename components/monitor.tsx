"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { airAt, pulseAt, readVitals } from "@/lib/breath";
import { createLungs, type LungScene } from "@/lib/lungs/scene";
import { drawTrace } from "@/lib/trace";
import type { Entity } from "@/lib/types";
import { Mark } from "./logo";
import Value, { type ValueProps } from "./value";

type Props = { entities: Entity[] } & Pick<ValueProps, "activeType" | "onActive" | "onPick">;

/** Seconds that fit in each trace. */
const PULSE = 5;
const BREATH = 12;

/**
 * A bedside monitor with what the note says. The heart beats at the heart rate and the lungs
 * breathe with the rate, volume and I:E ratio of the ventilator.
 */
export default function Monitor({ entities, ...events }: Props) {
  const lungs = useRef<HTMLCanvasElement>(null);
  const pulse = useRef<HTMLCanvasElement>(null);
  const air = useRef<HTMLCanvasElement>(null);
  const scene = useRef<LungScene | null>(null);
  const vitals = useMemo(() => readVitals(entities), [entities]);
  const current = useRef(vitals);
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    current.current = vitals;
  }, [vitals]);

  useEffect(() => {
    try {
      scene.current = createLungs(lungs.current!);
    } catch {
      setFlat(true);
    }
    const calm = matchMedia("(prefers-reduced-motion: reduce)");
    let breath = 0;
    let beat = 0;
    let clock = 0;
    let before = performance.now();
    let frame = requestAnimationFrame(function loop(now) {
      const passed = Math.min((now - before) / 1000, 0.1);
      before = now;
      const v = current.current;
      const still = calm.matches;
      if (still) {
        breath = v.inhale * 0.7;
        beat = 0;
      } else {
        clock += passed;
        breath = (breath + (passed * v.rate) / 60) % 1;
        beat = (beat + (passed * v.heart) / 60) % 1;
      }
      scene.current?.draw(v, breath, beat, clock);
      const wrap = (n: number) => n - Math.floor(n);
      if (pulse.current)
        drawTrace(pulse.current, {
          at: (ago) => pulseAt(wrap(beat - (ago * v.heart) / 60), v.heart),
          seconds: PULSE,
          color: "#d8553f",
          empty: !v.read.has("FC"),
          clock,
          still,
        });
      if (air.current)
        drawTrace(air.current, {
          at: (ago) =>
            airAt(wrap(breath - (ago * v.rate) / 60), v.inhale) *
            Math.min(0.5 + v.volume / 1000, 1),
          seconds: BREATH,
          color: "#0e7f7a",
          fill: "rgba(143, 208, 194, .38)",
          empty: !v.read.has("FR"),
          clock,
          still,
        });
      frame = requestAnimationFrame(loop);
    });
    return () => {
      cancelAnimationFrame(frame);
      scene.current = null;
    };
  }, []);

  const value = (type: string, size: ValueProps["size"], plain = false) => (
    <Value key={type} type={type} size={size} plain={plain} entities={entities} {...events} />
  );
  const readings = (leads: string[], rest: string[]) => (
    <div className="self-center">
      <div className="grid grid-cols-2 gap-x-3">{leads.map((t) => value(t, "lead"))}</div>
      <div className="mt-[1vh] grid grid-cols-[1.2fr_1fr_1fr_1.1fr] gap-x-2 max-sm:grid-cols-[repeat(4,auto)] max-sm:justify-between">
        {rest.map((t) => value(t, "small"))}
      </div>
    </div>
  );
  const diagnoses = [
    ...new Map(
      entities.filter((e) => e.type === "DX").map((e) => [e.text.toLowerCase(), e.text])
    ).values(),
  ];
  const row =
    "grid min-h-0 gap-x-8 lg:grid-cols-[minmax(0,.7fr)_minmax(0,1.3fr)] min-[1700px]:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] border-t border-rule px-8 max-sm:px-5 max-lg:py-4";

  return (
    <section
      aria-label="Datos encontrados en la nota"
      className="thin-scroll bg-screen flex min-h-0 flex-1 flex-col overflow-y-auto"
    >
      <div className="grid shrink-0 items-start gap-x-8 gap-y-2 px-8 py-[1.8vh] max-sm:px-5 min-[1700px]:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div data-group="paciente" className="flex flex-wrap gap-x-4 gap-y-1 min-[1700px]:gap-x-5">
          {["EDAD", "PESO", "TALLA", "POSTURA"].map((t) => value(t, "small", true))}
        </div>
        <div
          data-group="diagnostico"
          onPointerEnter={() => diagnoses.length && events.onActive("DX")}
          onPointerLeave={() => events.onActive(null)}
          onClick={() => events.onPick("DX")}
        >
          <b
            className={`block text-[14px] leading-snug font-[620] ${diagnoses.length ? "text-(--deep)" : "text-soft opacity-60"}`}
          >
            Diagnóstico
          </b>
          <p className="line-clamp-2 text-[17px] leading-snug font-[560] first-letter:uppercase [@media(min-height:800px)]:line-clamp-3">
            {diagnoses.length ? diagnoses.join(", ") : <span className="text-[#9db4c0]">––</span>}
          </p>
        </div>
      </div>

      <div
        data-group="signos"
        className={`${row} lg:flex-[1.55] [@media(min-height:880px)]:lg:flex-[1.15]`}
      >
        <div className="relative max-lg:h-24">
          <canvas ref={pulse} className="absolute inset-0 size-full" aria-hidden />
        </div>
        {readings(["FC", "SAO2"], ["PA", "PAM", "TEMP", "GLICEMIA"])}
      </div>

      <div
        data-group="gases"
        className={`${row} lg:flex-[1.75] [@media(min-height:880px)]:lg:flex-[1.9]`}
      >
        <div className="relative min-h-0 max-lg:h-80">
          {flat ? (
            <Mark className="mx-auto h-full p-6" />
          ) : (
            <canvas
              ref={lungs}
              role="img"
              aria-label={`Pulmones a ${vitals.rate} respiraciones por minuto y corazón a ${vitals.heart} latidos por minuto`}
              className="absolute inset-0 size-full cursor-grab touch-pan-y active:cursor-grabbing"
              onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
              onPointerMove={(e) => {
                if (e.buttons) scene.current?.turn(e.movementX * 0.008);
              }}
            />
          )}
        </div>
        {readings(["PH", "PAO2"], ["PACO2", "HCO3", "BE", "PAFI"])}
      </div>

      <div
        data-group="ventilador"
        className={`${row} lg:flex-[1.55] [@media(min-height:880px)]:lg:flex-[1.15]`}
      >
        <div className="relative max-lg:h-24">
          <canvas ref={air} className="absolute inset-0 size-full" aria-hidden />
        </div>
        {readings(["FR", "VT"], ["MODO", "FIO2", "PEEP", "I_E"])}
      </div>
    </section>
  );
}
