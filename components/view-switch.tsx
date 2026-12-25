"use client";

const VIEWS = [
  { id: "monitor", name: "Monitor" },
  { id: "tabla", name: "Tabla" },
  { id: "comparar", name: "Comparar notas" },
] as const;

export type View = (typeof VIEWS)[number]["id"];

/** The three ways to look at what the notes say. The open one has the colour of its panel. */
export default function ViewSwitch({
  view,
  onChange,
}: {
  view: View;
  onChange: (v: View) => void;
}) {
  return (
    <nav aria-label="Forma de ver los datos" className="flex max-lg:order-last max-lg:col-span-2">
      {VIEWS.map(({ id, name }) => (
        <button
          key={id}
          type="button"
          aria-pressed={view === id}
          onClick={() => onChange(id)}
          className="tab max-lg:h-11 max-lg:flex-1 max-sm:px-2"
        >
          {name}
        </button>
      ))}
    </nav>
  );
}
