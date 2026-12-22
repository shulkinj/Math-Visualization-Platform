import "./numberline.css";
import { fmt, relation, transform, type Op } from "../../core/numberline";
import { C } from "../../theme/colors";
import { Tex } from "../Tex";
import { moneyTex, opTex } from "./format";

export interface RelationOverlayProps {
  a: number;
  b: number;
  op: Op;
  shownK: number;
  /** Show the operation and the live relation, not only the original one. */
  showLive?: boolean;
  moneyView?: boolean;
  /** Side by side on one line instead of stacked. */
  inline?: boolean;
  /** Write this k in the operation while shownK is still on its way there. */
  labelK?: number;
}

/** The original relation, the operation, and the relation as it is right now. A changed symbol turns yellow. */
export function RelationOverlay({
  a,
  b,
  op,
  shownK,
  showLive = true,
  moneyView = false,
  inline = false,
  labelK = shownK,
}: RelationOverlayProps) {
  const show = moneyView ? moneyTex : fmt;
  const colored = (color: string, n: number) => `\\color{${color}}{${show(n)}}`;
  const liveA = transform(op, shownK, a) ?? a;
  const liveB = transform(op, shownK, b) ?? b;
  const original = relation(a, b);
  const live = relation(liveA, liveB);
  const first = `${colored(C.BLUE, a)} ${original} ${colored(C.GOLD, b)}`;
  const symbol = live !== original ? `\\mathrel{\\color{${C.YELLOW}}{${live}}}` : live;
  const second = `${colored(C.BLUE, liveA)} ${symbol} ${colored(C.GOLD, liveB)}`;
  // Only money is an amount when adding: ×2 is still just 2.
  const label = opTex(op, labelK, op === "add" ? show : fmt);

  if (inline)
    return (
      <div className="nl-relation">
        <Tex>{first}</Tex>
        <Tex className="nl-relation-op">{`${label}`}</Tex>
        {showLive && (
          <>
            <Tex className="nl-relation-op">{"\\longrightarrow"}</Tex>
            <Tex>{second}</Tex>
          </>
        )}
      </div>
    );
  return (
    <>
      <div style={{ fontSize: "1.45em" }}>
        <Tex>{first}</Tex>
      </div>
      {showLive && (
        <>
          <div className="hint" style={{ margin: "0.1em 0 0.1em 0.6em" }}>
            <Tex>{`\\downarrow \\; ${label}`}</Tex>
          </div>
          <div style={{ fontSize: "1.45em" }}>
            <Tex>{second}</Tex>
          </div>
        </>
      )}
    </>
  );
}
