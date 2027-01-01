import type { ReactNode } from "react";
import type { Construction, Tool } from "./useConstruction";
import { nextMove } from "./words";
import { namesFor } from "../../core/constructions";

const TOOLS: { id: Tool; name: string; icon: ReactNode }[] = [
  {
    id: "compass",
    name: "Compass",
    icon: (
      <>
        <path d="M12 3v3M12 6 7 20M12 6l5 14" />
        <path d="M5 13c4 3 10 3 14 0" />
      </>
    ),
  },
  { id: "line", name: "Line", icon: <path d="M4 20 20 4M2 14l8 8L22 10l-8-8Z" /> },
  { id: "point", name: "Point", icon: <path d="M12 5v14M5 12h14M12 9a3 3 0 1 1 0 6 3 3 0 0 1 0-6" /> },
  {
    id: "halve",
    name: "Halve a length",
    icon: <path d="M3 15h18M12 3v18M12 11h4v4M7 13v4M17 13v4" />,
  },
  { id: "split", name: "Halve an angle", icon: <path d="M4 20h17M4 20 13 4M4 20 20 11M10 20a6 6 0 0 0-3-5" /> },
  { id: "move", name: "Move", icon: <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" /> },
];

const BASIC: readonly Tool[] = ["compass", "line", "point", "move"];

interface ToolbarProps {
  construction: Construction;
  disabled?: boolean;
  /** Left out, the four that don't do several steps at once. */
  tools?: readonly Tool[];
}
/** The tools, and undo, redo and start over. */
export function Toolbar({ construction: c, disabled = false, tools = BASIC }: ToolbarProps) {
  return (
    <div className="ruler-bar">
      <div className={`ruler-tools${tools.length > BASIC.length ? " many" : ""}`} role="group" aria-label="Tools">
        {TOOLS.filter(({ id }) => tools.includes(id)).map(({ id, name, icon }) => (
          <button key={id} type="button" disabled={disabled} aria-pressed={c.tool === id} onClick={() => c.setTool(id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {icon}
            </svg>
            {name}
          </button>
        ))}
      </div>
      <div className="ruler-tools" role="group" aria-label="Changes">
        <button type="button" disabled={disabled || !c.undo} onClick={() => c.undo?.()}>
          Undo
        </button>
        <button type="button" disabled={disabled || !c.redo} onClick={() => c.redo?.()}>
          Redo
        </button>
        <button type="button" disabled={disabled || !c.clear} onClick={() => c.clear?.()}>
          Start over
        </button>
      </div>
    </div>
  );
}

/** What to do next, and what else the compass can do while it's in hand. */
export function NextMove({ construction: c }: { construction: Construction }) {
  const { letter } = namesFor(c.start, c.steps);
  const { center, width, kept } = c.compass;
  const wide = (ids: readonly number[]) => ids.map(letter).join(" to ");
  return (
    <div className={`ruler-next${c.tool === "compass" ? " compass" : ""}`}>
      <p role="status">{nextMove(c)}</p>
      {c.tool === "compass" && center !== null && (
        <div className="ruler-tools ruler-set">
          {width ? (
            <>
              <button type="button" onClick={() => c.swing(null)}>
                Draw the whole circle
              </button>
              <span>
                <i aria-hidden="true" /> Width: {wide(width)}
              </span>
            </>
          ) : (
            kept && (
              <button type="button" onClick={() => c.openTo(center, kept)}>
                Keep the width, {wide(kept)}
              </button>
            )
          )}
        </div>
      )}
    </div>
  );
}
