import { useEffect, useId, useRef, useState } from "react";

/** One way to narrow the list. A second one, such as course, would be another of these. */
export interface FilterChoice {
  /** What it chooses between: "Subject". */
  by: string;
  options: readonly { name: string; count: number }[];
  /** How many there are with nothing chosen. */
  all: number;
  chosen: string | null;
  onChoose: (name: string | null) => void;
}

/** One button, lit when something is chosen, with its choices in a list that opens over the page. */
export function Filters({ filters, focus = false }: { filters: readonly FilterChoice[]; focus?: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const list = useId();
  const chosen = filters.flatMap((f) => f.chosen ?? []);

  // Choosing a subject opens its page, so the button there takes the focus that this one had.
  useEffect(() => {
    if (focus) button.current?.focus({ preventScroll: true });
    // Only on arriving.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!open) return;
    const elsewhere = (e: Event) => {
      if (!box.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", elsewhere);
    document.addEventListener("focusin", elsewhere);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", elsewhere);
      document.removeEventListener("focusin", elsewhere);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

  return (
    <div className="filters" ref={box}>
      <button
        ref={button}
        className="filters-button"
        data-on={chosen.length > 0 || undefined}
        aria-expanded={open}
        aria-controls={list}
        onClick={() => setOpen(!open)}
      >
        {chosen.length > 0 ? `Filters: ${chosen.join(", ")}` : "Filters"}
      </button>
      <div id={list} className="filters-list" hidden={!open}>
        {filters.map((f) => (
          <div key={f.by} role="group" aria-label={f.by}>
            {[{ name: null, count: f.all }, ...f.options].map(({ name, count }) => (
              <button
                key={name}
                aria-pressed={f.chosen === name}
                onClick={() => {
                  setOpen(false);
                  button.current?.focus({ preventScroll: true });
                  f.onChoose(name);
                }}
              >
                {name ?? "All"} <span>{count}</span>
              </button>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}
