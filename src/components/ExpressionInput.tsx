import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { MAX_LENGTH, parseExpr, render } from "../core/math/expr";
import { Tex } from "./Tex";
import "./ExpressionInput.css";

interface Props {
  value: string;
  onChange: (value: string) => void;
  /** Enter was pressed on something readable. */
  onSubmit?: () => void;
  variable?: string;
  disabled?: boolean;
  label?: string;
  /** Buttons to put beside the preview's line. */
  children?: ReactNode;
}

const ROWS = [
  ["7", "8", "9", "(", ")"],
  ["4", "5", "6", "+", "−"],
  ["1", "2", "3", "×", "^"],
];
const NAMES: Record<string, string> = { "−": "minus", "×": "times", "^": "to the power of", "/": "divided by" };
/** Don't complain while they're still typing. */
const COMPLAIN_AFTER_MS = 900;

/**
 * Type or tap an expression, and see it set properly as you go. For keyboards and touch screens.
 * It checks only that the expression can be read; what it means is up to the caller.
 */
export function ExpressionInput({
  value,
  onChange,
  onSubmit,
  variable = "x",
  disabled = false,
  label = "Your expression",
  children,
}: Props) {
  const input = useRef<HTMLInputElement>(null);
  const caret = useRef<number | null>(null);
  const parsed = useMemo(() => parseExpr(value, { variable }), [value, variable]);
  const shown = useMemo(() => (parsed.ok ? render(parsed.expr).tex : null), [parsed]);
  /** The last thing that could be read, kept on show (dimmed) while the next bit is typed. */
  const [last, setLast] = useState(shown);
  if (shown !== null && shown !== last) setLast(shown);
  if (value.trim() === "" && last !== null) setLast(null);

  const [settled, setSettled] = useState("");
  useEffect(() => {
    const t = setTimeout(() => setSettled(value), COMPLAIN_AFTER_MS);
    return () => clearTimeout(t);
  }, [value]);
  const problem = !parsed.ok && value.trim() !== "" && settled === value ? parsed : null;

  // Put the caret back after a keypad press changed the text.
  useEffect(() => {
    if (caret.current === null) return;
    input.current?.setSelectionRange(caret.current, caret.current);
    caret.current = null;
  }, [value]);

  const edit = (insert: string | null) => {
    const el = input.current;
    let from = el?.selectionStart ?? value.length;
    const to = el?.selectionEnd ?? value.length;
    if (insert === null && from === to) from = Math.max(0, from - 1);
    const next = value.slice(0, from) + (insert ?? "") + value.slice(to);
    if (next.length > 2 * MAX_LENGTH) return;
    caret.current = from + (insert?.length ?? 0);
    onChange(next);
    el?.focus({ preventScroll: true });
  };
  const key = (k: string, extra = "") => (
    <button
      key={k}
      type="button"
      className={`xi-key ${/\d/.test(k) ? "" : "xi-op"} ${extra}`}
      aria-label={NAMES[k]}
      disabled={disabled}
      // Keep the caret where it is instead of moving focus to the button.
      onPointerDown={(e) => e.preventDefault()}
      onClick={() => edit(k)}
    >
      {k === variable ? <Tex>{k}</Tex> : k}
    </button>
  );

  return (
    <div className="xi">
      <div className={`xi-preview ${problem ? "xi-wobble" : ""} ${parsed.ok ? "" : "xi-stale"}`} aria-hidden="true">
        {last !== null && (
          <span key={last} className="xi-morph">
            <Tex>{last}</Tex>
          </span>
        )}
      </div>
      <input
        ref={input}
        className="xi-text"
        type="text"
        // The keypad below replaces the on-screen keyboard. A real keyboard still works.
        inputMode="none"
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        aria-label={label}
        aria-invalid={!!problem}
        placeholder={`Type here, like 2${variable} + 1`}
        maxLength={2 * MAX_LENGTH}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && parsed.ok && onSubmit?.()}
      />
      <p className="xi-problem" role="status">
        {problem && (
          <>
            {problem.error}{" "}
            {problem.at !== null && problem.at < value.length && (
              <code>
                {value.slice(0, problem.at)}
                <mark>{value.slice(problem.at, problem.at + 1)}</mark>
                {value.slice(problem.at + 1)}
              </code>
            )}
          </>
        )}
      </p>
      <div className="xi-pad">
        {ROWS.flatMap((row) => row.map((k) => key(k)))}
        {key(variable, "xi-var")}
        {key("0")}
        {key(".")}
        {key("/")}
        <button
          type="button"
          className="xi-key xi-op"
          aria-label="Backspace"
          disabled={disabled || !value}
          onPointerDown={(e) => e.preventDefault()}
          onClick={() => edit(null)}
        >
          ⌫
        </button>
      </div>
      <div className="xi-foot">
        <button type="button" disabled={disabled || !value} onClick={() => onChange("")}>
          Clear
        </button>
        {children}
      </div>
    </div>
  );
}
