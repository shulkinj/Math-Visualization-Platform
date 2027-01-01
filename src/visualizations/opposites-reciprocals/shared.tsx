import { useState, type ReactNode } from "react";
import { Tex, TexText } from "../../components/Tex";
import { WhyButton } from "../../components/why";
import { numText, numTex, parseNum, type Found, type Num } from "./logic";

export interface PanelProps {
  /** Starting numbers offered as buttons. */
  numbers: Num[];
  /** Students may type their own numbers. */
  allowOwn: boolean;
  showNudge: boolean;
  /** Record things the student has just discovered. */
  onFound: (found: Found) => void;
}

/** "Start at" buttons, with an optional box for any number the student likes. */
export function Starts({
  numbers,
  current,
  allowOwn,
  onPick,
}: {
  numbers: Num[];
  current: Num;
  allowOwn: boolean;
  onPick: (x: Num) => void;
}) {
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const go = () => {
    const r = parseNum(text);
    if (!r.ok) return setError(r.error);
    setError(null);
    setText("");
    onPick(r.num);
  };
  return (
    <div className="wb-starts">
      <span className="wb-dim">Start at</span>
      {numbers.map((x) => (
        <button
          key={numText(x)}
          className={x.n === current.n && x.d === current.d ? "active" : ""}
          aria-label={`Start at ${numText(x)}`}
          onClick={() => onPick(x)}
        >
          <Tex>{numTex(x)}</Tex>
        </button>
      ))}
      {allowOwn && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            go();
          }}
        >
          <input
            type="text"
            value={text}
            placeholder="your own"
            aria-label="Your own starting number"
            onChange={(e) => {
              setText(e.target.value);
              setError(null);
            }}
          />
          <button type="submit" disabled={!text.trim()}>
            Go
          </button>
        </form>
      )}
      {error && <span className="wb-oops">{error}</span>}
    </div>
  );
}

/** The rows every page shares: arithmetic, number line, what happened, and the controls. */
export function Page({
  starts,
  ask,
  sum,
  line,
  note,
  controls,
}: {
  starts: ReactNode;
  ask: string;
  sum: ReactNode;
  line: ReactNode;
  note: string | null;
  controls: ReactNode;
}) {
  return (
    <>
      {starts}
      <TexText className="wb-ask">{ask}</TexText>
      <div className="wb-sum">{sum}</div>
      <div className="wb-main">{line}</div>
      <div className="wb-note" aria-live="polite">
        {note && <TexText>{note}</TexText>}
      </div>
      <div className="wb-controls">{controls}</div>
    </>
  );
}

/** − value + */
export function Stepper({
  label,
  value,
  less,
  more,
  onLess,
  onMore,
  disabled,
  words,
}: {
  label?: string;
  value: ReactNode;
  /** Why it can't go further that way, once it can't. */
  less: string | false;
  more: string | false;
  onLess: () => void;
  onMore: () => void;
  disabled: boolean;
  /** Text for the two buttons. */
  words: [string, string];
}) {
  return (
    <span className="wb-stepper">
      {label && <span>{label}</span>}
      <WhyButton why={less} disabled={disabled} onClick={onLess} aria-label={label ? `${label}: fewer` : undefined}>
        {words[0]}
      </WhyButton>
      <span className="wb-stepper-value">{value}</span>
      <WhyButton why={more} disabled={disabled} onClick={onMore} aria-label={label ? `${label}: more` : undefined}>
        {words[1]}
      </WhyButton>
    </span>
  );
}
