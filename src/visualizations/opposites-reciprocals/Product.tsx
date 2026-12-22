import { Tex } from "../../components/Tex";
import { C } from "../../theme/colors";
import { applyStretch, lowest, numTex, ONE, same, type Num } from "./logic";

/**
 * x × by, worked out in stages: 0 side by side, 1 joined into one fraction,
 * 2 numbers on both the top and bottom crossed out, 3 the answer.
 */
export function Product({ x, by, blank, stage }: { x: Num; by: Num; blank: boolean; stage: 0 | 1 | 2 | 3 }) {
  const land = applyStretch(x, { copies: Math.abs(by.n), parts: by.d, turn: by.n < 0 });
  // The same number above and below the line: multiplying by it and sharing by it undo each other.
  const cancelA = x.n === by.d && x.n > 1;
  const cancelB = x.d === by.n && x.d > 1;
  const cell = (n: number, color: string, cancels: boolean, quiet: boolean) => (
    <span className={`wb-cell${cancels && stage >= 2 ? " struck" : ""}${quiet ? " quiet" : ""}`} style={{ color }}>
      <span>{n < 0 ? `−${-n}` : n}</span>
    </span>
  );
  const small = lowest(land);
  return (
    <span className="wb-product">
      <span className={`wb-frac${stage >= 1 ? " joined" : ""}`}>
        <span className="wb-row">
          {cell(x.n, C.BLUE, cancelA, false)}
          <span className="wb-times">×</span>
          {blank ? cell(0, "transparent", false, false) : cell(by.n, C.YELLOW, cancelB, false)}
        </span>
        <span className="wb-bars">
          <i style={{ background: C.BLUE }} />
          <i className="wb-bar-middle" />
          <i style={{ background: blank ? "transparent" : C.YELLOW }} />
        </span>
        <span className="wb-row">
          {cell(x.d, C.BLUE, cancelB, x.d === 1)}
          <span className="wb-times below">×</span>
          {blank ? cell(0, "transparent", false, false) : cell(by.d, C.YELLOW, cancelA, by.d === 1)}
        </span>
        {blank && <span className="wb-blank">?</span>}
      </span>
      <span>
        <Tex>
          {stage < 3
            ? "= \\;?"
            : `= ${same(land, small) && land.d === small.d ? "" : `${numTex(land)} = `}${numTex(small, same(land, ONE) ? C.GREEN : C.WHITE)}`}
        </Tex>
      </span>
    </span>
  );
}
