import { COLORS } from "./stories";
import { S } from "./strings";

const W = S.play;

interface Props {
  counts: readonly number[];
  grab: readonly number[];
  /** Leave out for a picture. */
  onChange?: (grab: number[]) => void;
  disabled?: boolean;
  label: string;
}

/** What's there of each color, with what's been taken filled in. Each color has its letter. */
export function Grab({ counts, grab, onChange, disabled = false, label }: Props) {
  const set = (i: number, by: number) => onChange?.(grab.map((n, j) => (i === j ? n + by : n)));
  return (
    <div className="cbd-grab" role={onChange ? "group" : "img"} aria-label={label}>
      {counts.map((all, i) => {
        const { name, letter, fill } = COLORS[i];
        return (
          <div key={name} className="cbd-color" role={onChange && "group"} aria-label={onChange && name}>
            {onChange && (
              <button
                type="button"
                aria-label={W.fewer(name)}
                disabled={disabled || grab[i] === 0}
                onClick={() => set(i, -1)}
              >
                −
              </button>
            )}
            <span className="cbd-items" aria-hidden="true">
              {Array.from({ length: all }, (_, n) => (
                <i
                  key={n}
                  className={!onChange || n < grab[i] ? "on" : ""}
                  style={{ "--item": fill } as React.CSSProperties}
                >
                  {letter}
                </i>
              ))}
            </span>
            {onChange && (
              <button
                type="button"
                aria-label={W.more(name)}
                disabled={disabled || grab[i] === all}
                onClick={() => set(i, 1)}
              >
                +
              </button>
            )}
            <output>{onChange ? W.ofColor(grab[i], all, name) : `${all} ${name}`}</output>
          </div>
        );
      })}
    </div>
  );
}
