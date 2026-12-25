import { useState } from "react";
import { parseLine, type Direction } from "../../core/math";
import type { Point } from "./board";

/** What a student has typed for one of their lines. Only `parseLine`'s numbers ever leave this page. */
export interface Draft extends Direction {
  typed?: string;
}

export const minus = (n: number | string) => String(n).replace("-", "−");
export const place = ([x, y]: Point) => `(${minus(x)}, ${minus(y)})`;

/** The optional bonus: write each line's equation, then lock in. It never says whether an answer is right. */
export function EquationBox({
  lines,
  base,
  unit,
  disabled,
  onType,
  onLock,
  onBack,
}: {
  lines: Draft[];
  base: Point;
  unit: "coin" | "point";
  disabled: boolean;
  onType: (index: number, typed: string) => void;
  onLock: () => void;
  onBack: () => void;
}) {
  return (
    <form
      className="ss-aim"
      onSubmit={(e) => {
        e.preventDefault();
        if (!disabled) onLock();
      }}
    >
      <p className="ss-big">Crack the code</p>
      <p className="hint">
        Write the equation before the game shows it: 1 extra {unit} for each one you get right. A wrong answer costs
        nothing, and you can leave any blank. Your base is {place(base)}.
      </p>
      {lines.map((line, i) => (
        <EquationField key={`${line.rise},${line.run}`} line={line} first={i === 0} onType={(t) => onType(i, t)} />
      ))}
      <button type="submit" className="primary ss-main" disabled={disabled}>
        Lock in
      </button>
      <button type="button" disabled={disabled} onClick={onBack}>
        Back to aiming
      </button>
    </form>
  );
}

function EquationField({ line, first, onType }: { line: Draft; first: boolean; onType: (typed: string) => void }) {
  const [left, setLeft] = useState(false);
  const typed = line.typed ?? "";
  const unreadable = left && typed.trim() !== "" && !parseLine(typed);
  return (
    <label className="ss-write">
      <span>{line.run === 0 ? "Straight up and down" : `Rise ${minus(line.rise)}, run ${line.run}`}</span>
      <input
        type="text"
        value={typed}
        autoFocus={first}
        placeholder="Your equation"
        maxLength={60}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => onType(e.target.value)}
        onBlur={() => setLeft(true)}
        onFocus={() => setLeft(false)}
      />
      {unreadable && (
        <span className="ss-refused" role="status">
          The game can't read that. Write an equation with an equals sign, and fractions like 3/4.
        </span>
      )}
    </label>
  );
}
