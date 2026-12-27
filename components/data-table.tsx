"use client";

import { Fragment } from "react";
import { GROUPS } from "@/lib/entities";
import type { Entity } from "@/lib/types";
import { Name } from "./value";

type Props = {
  entities: Entity[];
  activeType: string | null;
  onActive: (type: string | null) => void;
  /** Shows that place of the note. */
  onFind: (entity: Entity) => void;
};

const head =
  "bg-screen border-rule sticky top-0 z-10 h-10 border-b px-3 text-left text-[14px] font-[560] text-soft";
const cell = "border-line/70 border-b px-3 py-px max-lg:py-1.5";
const mark =
  "rounded-[2px] bg-(--mark) px-1.5 text-left text-[14px] leading-[21px] hover:shadow-[0_0_0_1.5px_var(--deep)]";

/** Every kind of reading with its meaning, its value and the words of the note it came from. */
export default function DataTable({ entities, activeType, onActive, onFind }: Props) {
  return (
    <section
      aria-label="Datos encontrados en la nota"
      className="thin-scroll min-h-0 flex-1 overflow-auto"
    >
      <table className="h-full w-full border-separate border-spacing-0 tabular-nums">
        <thead>
          <tr>
            <th className={`${head} pl-6 max-sm:pl-5`} colSpan={2}>
              Dato
            </th>
            <th className={`${head} w-[46%] max-sm:hidden`}>Qué significa</th>
            <th className={head}>Valor</th>
            <th className={`${head} max-[1500px]:hidden`}>En la nota</th>
          </tr>
        </thead>
        <tbody>
          {GROUPS.map((group) => (
            <Fragment key={group.id}>
              {group.items.map((item, i) => {
                const found = entities.filter((e) => e.type === item.type);
                const first = [
                  ...new Map(
                    found.toReversed().map((e) => [(e.code ?? e.text).toLowerCase(), e])
                  ).values(),
                ].reverse();
                const long = item.type === "DX";
                return (
                  <tr
                    key={item.type}
                    data-group={group.id}
                    onPointerEnter={() => found.length && onActive(item.type)}
                    onPointerLeave={() => onActive(null)}
                    className={activeType === item.type ? "bg-(--mark)/40" : ""}
                  >
                    {i === 0 && (
                      <th
                        scope="rowgroup"
                        rowSpan={group.items.length}
                        className="w-28 border-b-4 border-white bg-(--mark)/70 py-1.5 pr-3 pl-6 text-left align-top text-[14px] font-[660] text-(--deep) max-sm:w-3 max-sm:p-0 max-sm:text-[0px]"
                      >
                        {group.title}
                      </th>
                    )}
                    <th
                      scope="row"
                      className={`${cell} text-left text-[14px] font-[600] whitespace-nowrap`}
                    >
                      {long ? (
                        <span className="sm:hidden">{item.name}</span>
                      ) : (
                        <Name>{item.name}</Name>
                      )}
                      <span className="text-soft block text-[14px] leading-tight font-normal whitespace-normal sm:hidden">
                        {item.means}
                      </span>
                    </th>
                    <td className={`${cell} text-[14px] leading-[17px] max-sm:hidden`}>
                      {item.full !== item.name && !item.means.startsWith(item.full) && (
                        <b className="font-[600]">
                          <Name>{item.full}</Name>.{" "}
                        </b>
                      )}
                      <span className="text-soft">{item.means}</span>
                    </td>
                    <td
                      colSpan={long ? 2 : 1}
                      className={`${cell} ${long ? "min-w-44 max-sm:max-w-44" : "whitespace-nowrap"}`}
                    >
                      {!found.length && <span className="text-[#9db4c0]">––</span>}
                      {long ? (
                        <span className="flex flex-wrap gap-1 py-1">
                          {first.map((entity) => (
                            <button
                              key={entity.start}
                              type="button"
                              title="Ver en la nota"
                              onClick={() => onFind(entity)}
                              className={`${mark} first-letter:uppercase`}
                            >
                              {entity.text}
                            </button>
                          ))}
                        </span>
                      ) : (
                        found.length > 0 && (
                          <button
                            type="button"
                            title="Ver en la nota"
                            onClick={() => onFind(first[0])}
                          >
                            <span className="text-[18px] leading-[22px] font-[640] text-(--deep)">
                              {first.map((e) => e.code ?? e.text).join(", ")}
                            </span>
                            {item.unit && (
                              <span className="text-soft text-[14px]">
                                {" "}
                                <Name>{item.unit}</Name>
                              </span>
                            )}
                          </button>
                        )
                      )}
                    </td>
                    {!long && (
                      <td className={`${cell} pr-6 max-[1500px]:hidden`}>
                        <span className="flex flex-wrap gap-x-2 gap-y-0.5">
                          {found.map((entity) => (
                            <button
                              key={entity.start}
                              type="button"
                              title="Ver en la nota"
                              onClick={() => onFind(entity)}
                              className={`${mark} whitespace-nowrap`}
                            >
                              {entity.text}
                            </button>
                          ))}
                        </span>
                      </td>
                    )}
                  </tr>
                );
              })}
            </Fragment>
          ))}
        </tbody>
      </table>
    </section>
  );
}
