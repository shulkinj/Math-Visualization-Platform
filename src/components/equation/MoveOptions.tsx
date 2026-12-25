import { useState } from "react";
import {
  addCode,
  addToBoth,
  codeOf,
  isZero,
  parseTerm,
  rat,
  scaleBoth,
  scaleCode,
  sideTex,
  type Equation,
  type Item,
  type MoveCode,
  type MoveOption,
  type MoveResult,
  type Tag,
} from "../../core/algebra";
import { Tex, TexText } from "../Tex";
import "./equation.css";

const TAG_LABEL: Record<Tag, string> = { shortcut: "shortcut", both: "both sides", structure: "structure" };

export interface MoveOptionsProps {
  eq: Equation;
  options: MoveOption[];
  selectedItem: Item | null;
  hint?: string | null;
  /** Greys out and disables everything (e.g. while a move plays). */
  busy?: boolean;
  /** Show the "Or try anything" form for free both-sides moves. */
  freeMoves?: boolean;
  /** `code` is the same move as plain data, for saving a student's steps. */
  onPlay: (move: MoveResult, code: MoveCode | null) => void;
  onCancel: () => void;
}

/** The move buttons for the selected term (or the whole equation), tagged shortcut / both sides / structure. */
export function MoveOptions({
  eq,
  options,
  selectedItem,
  hint,
  busy = false,
  freeMoves = false,
  onPlay,
  onCancel,
}: MoveOptionsProps) {
  return (
    <div className={`eqv-options${busy ? " busy" : ""}`}>
      {hint && <TexText className="eqv-hint">{hint}</TexText>}
      <div className="eqv-options-head">
        {selectedItem ? (
          <>
            With <Tex>{sideTex([selectedItem])}</Tex> you can:
          </>
        ) : (
          `Click a term, or work on the whole ${eq.rel ? "inequality" : "equation"}:`
        )}
      </div>
      <div className="eqv-option-list">
        {options.map((o) => (
          <button
            key={o.key}
            className={`eqv-option t-${o.tag}`}
            disabled={busy}
            onClick={() => onPlay(o.run(), codeOf(eq, o.key, selectedItem?.id ?? null))}
          >
            <span className="eqv-tag">{TAG_LABEL[o.tag]}</span>
            <TexText>{o.label}</TexText>
          </button>
        ))}
        {selectedItem && (
          <button className="eqv-option ghost" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
      {!selectedItem && freeMoves && <FreeMove eq={eq} disabled={busy} onPlay={onPlay} />}
    </div>
  );
}

/** "Do anything to both sides": the moves that aren't suggested, for students who want to experiment. */
export function FreeMove({
  eq,
  disabled,
  onPlay,
}: {
  eq: Equation;
  disabled: boolean;
  onPlay: (m: MoveResult, code: MoveCode) => void;
}) {
  const [op, setOp] = useState<"+" | "-" | "*" | "/">("+");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  const apply = (e: React.FormEvent) => {
    e.preventDefault();
    const r = parseTerm(text);
    if (!r.ok) return setMsg(r.error);
    const t = r.term;
    if (op === "+" || op === "-") {
      setMsg(null);
      setText("");
      const k = op === "+" ? t.coef : rat(-t.coef.n, t.coef.d);
      return onPlay(addToBoth(eq, t.kind, k), addCode(t.kind, k));
    }
    if (t.kind === "x") {
      return setMsg(
        "Multiplying or dividing by $x$ would create $x^2$ or $\\frac{1}{x}$: a different kind of equation.",
      );
    }
    if (isZero(t.coef)) {
      return setMsg(
        op === "*"
          ? eq.rel
            ? "Multiplying both sides by $0$ makes both of them $0$, so all the information about $x$ is destroyed. It's not allowed!"
            : "Multiplying both sides by $0$ turns every equation into $0 = 0$. That's true, but all the information about $x$ is destroyed, so it's not allowed!"
          : "Dividing by $0$ isn't defined.",
      );
    }
    setMsg(null);
    setText("");
    const scale = op === "*" ? "mul" : "div";
    onPlay(scaleBoth(eq, scale, t.coef), scaleCode(scale, t.coef));
  };

  return (
    <form className="eqv-free" onSubmit={apply}>
      <span className="eqv-why">Or try anything:</span>
      <select value={op} onChange={(e) => setOp(e.target.value as typeof op)} aria-label="Operation">
        <option value="+">add</option>
        <option value="-">subtract</option>
        <option value="*">multiply by</option>
        <option value="/">divide by</option>
      </select>
      <input
        type="text"
        value={text}
        placeholder="5 or 2x"
        onChange={(e) => (setText(e.target.value), setMsg(null))}
        aria-label="Amount"
      />
      <button type="submit" disabled={disabled || !text.trim()}>
        on both sides
      </button>
      {msg && <TexText className="eqv-hint">{msg}</TexText>}
    </form>
  );
}
