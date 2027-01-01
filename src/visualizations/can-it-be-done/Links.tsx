import { useRef, useState, type PointerEvent } from "react";
import { useStageSize } from "../../components/Stage";
import { countsIn, type Pair } from "./logic";

interface Props {
  names: readonly string[];
  wants: readonly number[];
  pairs: readonly Pair[];
  /** Two of them were chosen: join them, or undo it. Leave out for a picture. */
  onPair?: (a: number, b: number) => void;
  label: string;
  /** "handshakes". */
  many: string;
  disabled?: boolean;
  /** Smaller, to go beside an argument. */
  small?: boolean;
  /** How tall it may be beside the words, as a share of the stage. */
  room?: number;
}

/** People in a circle, each with the number they need. Click two to join them, or drag from one to the other. */
export function Links({
  names,
  wants,
  pairs,
  onPair,
  label,
  many,
  disabled = false,
  small = false,
  room = 0.84,
}: Props) {
  const stage = useStageSize();
  const box = useRef<HTMLDivElement>(null);
  const [chosen, setChosen] = useState<number | null>(null);
  /** The line being dragged, from someone to the pointer. */
  const [line, setLine] = useState<{ from: number; x: number; y: number } | null>(null);
  const press = useRef<{ from: number; x: number; y: number } | null>(null);
  /** A click follows the end of a drag, and mustn't choose anyone. */
  const dragged = useRef(false);
  const size = small
    ? Math.min(300, stage.tall ? stage.height * 0.34 : stage.height * 0.46, stage.width - 40)
    : Math.max(
        290,
        Math.min(stage.tall ? stage.width - 24 : stage.width * 0.48, stage.height * (stage.tall ? 0.48 : room), 560),
      );
  const bubble = small ? 60 : 78;
  const r = (size - bubble) / 2;
  const at = names.map((_, i) => {
    const turn = (i / names.length) * 2 * Math.PI - Math.PI / 2;
    return [size / 2 + r * Math.cos(turn), size / 2 + r * Math.sin(turn)] as const;
  });
  const has = countsIn(names.length, pairs);

  const join = (a: number, b: number) => {
    setChosen(null);
    if (a !== b) onPair?.(a, b);
  };
  const under = (e: PointerEvent) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-who]");
    return el && box.current?.contains(el) ? Number(el.dataset.who) : null;
  };
  const move = (e: PointerEvent) => {
    const p = press.current;
    if (!p || disabled) return;
    if (!line && Math.hypot(e.clientX - p.x, e.clientY - p.y) < 8) return;
    const area = box.current!.getBoundingClientRect();
    dragged.current = true;
    setLine({ from: p.from, x: e.clientX - area.left, y: e.clientY - area.top });
  };
  const drop = (e: PointerEvent) => {
    const to = under(e);
    if (line && to !== null) join(line.from, to);
    press.current = null;
    setLine(null);
  };

  return (
    <div
      ref={box}
      className={`cbd-links${small ? " small" : ""}`}
      role={onPair ? "group" : "img"}
      aria-label={label}
      style={{ width: size, height: size }}
      onPointerMove={move}
      onPointerUp={drop}
      onPointerCancel={() => {
        press.current = null;
        setLine(null);
      }}
    >
      <svg width={size} height={size} aria-hidden="true">
        {pairs.map(([a, b]) => (
          <line key={`${a}-${b}`} x1={at[a][0]} y1={at[a][1]} x2={at[b][0]} y2={at[b][1]} />
        ))}
        {line && <line className="loose" x1={at[line.from][0]} y1={at[line.from][1]} x2={line.x} y2={line.y} />}
      </svg>
      {names.map((name, i) => {
        const style = { left: at[i][0] - bubble / 2, top: at[i][1] - bubble / 2, width: bubble, height: bubble };
        if (!onPair)
          return (
            <span key={i} className="cbd-who" style={style}>
              <b>{name}</b>
              <span>{wants[i]}</span>
            </span>
          );
        const full = has[i] === wants[i];
        const joined = pairs.filter((p) => p.includes(i)).map((p) => names[p[0] === i ? p[1] : p[0]]);
        return (
          <button
            key={i}
            type="button"
            data-who={i}
            className={`cbd-who${full ? " full" : ""}${chosen === i || line?.from === i ? " chosen" : ""}`}
            style={style}
            aria-pressed={chosen === i}
            aria-disabled={disabled}
            aria-label={`${name}, ${has[i]} of ${wants[i]} ${many}${joined.length ? `, joined to ${joined.join(", ")}` : ""}`}
            onPointerDown={(e) => {
              dragged.current = false;
              if (e.isPrimary && !disabled) press.current = { from: i, x: e.clientX, y: e.clientY };
              if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
            }}
            onClick={() => {
              if (disabled) return;
              if (dragged.current) dragged.current = false;
              else if (chosen === null) setChosen(i);
              else join(chosen, i);
            }}
          >
            <b>{name}</b>
            <span>
              {has[i]} of {wants[i]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
