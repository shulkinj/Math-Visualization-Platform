import "./puzzles.css";
import { useSquares } from "./useSquares";

export interface TrayPiece {
  /** What's on it: 7, −3, or a sign such as ×. */
  text: string;
  /** What to call it aloud, if not its text: "times". */
  name?: string;
  /** Already placed, so it can't be chosen. */
  used?: boolean;
}

export interface NumberTrayProps {
  /** What the pieces are for: "Numbers to place". */
  label: string;
  pieces: readonly TrayPiece[];
  /** The place in `pieces` of the one in hand, or null. */
  picked: number | null;
  /** Called with a piece's place, or null when the one in hand is put back. */
  onPick: (place: number | null) => void;
  disabled?: boolean;
}

/** Numbers or signs to choose from: click one, then click where it goes. Choosing it again puts it back. */
export function NumberTray({ label, pieces, picked, onPick, disabled = false }: NumberTrayProps) {
  // One row, however it wraps, so left and right reach every piece.
  const { squareProps } = useSquares({ cols: Math.max(1, pieces.length), count: pieces.length });
  return (
    <div className="pz-tray" role="group" aria-label={label}>
      {pieces.map(({ text, name = text, used = false }, i) => {
        const off = disabled || used;
        return (
          <button
            key={i}
            type="button"
            {...squareProps(i)}
            className={`pz-piece${used ? " used" : ""}`}
            aria-label={used ? `${name}, used` : name}
            aria-pressed={i === picked}
            aria-disabled={off}
            onClick={() => !off && onPick(i === picked ? null : i)}
          >
            {text}
          </button>
        );
      })}
    </div>
  );
}
