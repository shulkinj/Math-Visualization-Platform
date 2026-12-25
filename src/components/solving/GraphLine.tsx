import { ratTex, type Rat } from "../../core/algebra";
import { Tex } from "../Tex";

const show = (n: number) => String(n).replace("-", "−");
const at = (v: number, lo: number, hi: number) => `${((v - lo + 0.7) / (hi - lo + 1.4)) * 100}%`;

export interface GraphLineProps {
  /** Whole numbers at each end of what's shown. */
  lo: number;
  hi: number;
  end?: Rat | null;
  /** Undefined until it's been decided. */
  closed?: boolean;
  /** Which way is shaded. "all" is the whole line. */
  dir?: "left" | "right" | "all";
  /** Numbers that have been tried, and whether each is a solution. */
  tried?: ReadonlyMap<number, boolean>;
  /** Makes each number a button. `label` is what the button does. */
  onPick?: (n: number) => void;
  label?: (n: number) => string;
  disabled?: boolean;
}

/** A number line showing every solution of an inequality: an open or filled circle, and shading that goes on forever. */
export function GraphLine({ lo, hi, end, closed, dir, tried, onPick, label, disabled }: GraphLineProps) {
  const v = end ? end.n / end.d : null;
  const from = dir === "right" && v !== null ? at(v, lo, hi) : "0%";
  const to = dir === "left" && v !== null ? at(v, lo, hi) : "100%";
  return (
    <div className="ineq-line">
      <div className="ineq-axis" />
      {dir && (
        <div className={`ineq-shade ${dir}`} data-dir={dir} style={{ left: from, right: `calc(100% - ${to})` }} />
      )}
      {Array.from({ length: hi - lo + 1 }, (_, i) => lo + i).map((n) => {
        const mark = tried?.get(n);
        const className = `ineq-tick${mark === undefined ? "" : mark ? " works" : " fails"}`;
        const style = { left: at(n, lo, hi), width: `${100 / (hi - lo + 1.4)}%` };
        return onPick ? (
          <button
            key={n}
            type="button"
            className={className}
            style={style}
            disabled={disabled}
            aria-label={label?.(n)}
            onClick={() => onPick(n)}
          >
            <span>{show(n)}</span>
          </button>
        ) : (
          <div key={n} className={className} style={style}>
            <span>{show(n)}</span>
          </div>
        );
      })}
      {v !== null && (
        <div
          className={`ineq-end${closed === undefined ? " undecided" : closed ? " closed" : " open"}`}
          style={{ left: at(v, lo, hi) }}
        >
          {end!.d !== 1 && <Tex className="ineq-end-label">{ratTex(end!)}</Tex>}
        </div>
      )}
    </div>
  );
}
