import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { DotFigure, FIGURE_PAD, hexOf, type FigureTools } from "../../components/dots";
import { useStageSize } from "../../components/Stage";
import { Tex } from "../../components/Tex";
import { boundsOf, exprParts, P, type Bubble, type Figure, type KindRule } from "../../core/patterns";
import { strings as S } from "./strings";

const group = (digits: bigint) => digits.toLocaleString("en-US");
export const num = (n: number) => group(BigInt(n));

/** The exact value of a rule at figure n, with commas. */
export function valueText(rule: P.Poly, n: number): string {
  const { num: top, den } = P.evaluateBig(rule, n);
  const text = den === 1n ? group(top) : `${group(top)}/${group(den)}`;
  return text.replace("-", "−");
}

/** A rule with each part in the color of its groups. */
export function RuleTex({ kinds }: { kinds: readonly KindRule[] }) {
  return (
    <Tex className="vp-rule">
      {exprParts(kinds)
        .map((part, i) => `\\textcolor{${hexOf(kinds[i].id)}}{${part}}`)
        .join(" + ")}
    </Tex>
  );
}

/** Whole number in the box, or null. Commas and spaces are fine. */
export function parseWhole(text: string): bigint | null {
  const digits = text.replace(/[,\s]/g, "");
  return /^\d{1,15}$/.test(digits) ? BigInt(digits) : null;
}

/** A place to try an answer. It says whether it's right, and never what the answer is. */
export function AnswerBox({
  figure,
  truth,
  right,
  wrong,
  onRight,
}: {
  figure: number;
  truth: P.Poly;
  right: string;
  wrong: string;
  onRight?: () => void;
}) {
  const [text, setText] = useState("");
  const [status, setStatus] = useState<"right" | "wrong" | "unreadable" | null>(null);
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const answer = parseWhole(text);
    if (answer === null) return setStatus("unreadable");
    const { num: top, den } = P.evaluateBig(truth, figure);
    const ok = den === 1n && top === answer;
    setStatus(ok ? "right" : "wrong");
    if (ok) onRight?.();
  };
  return (
    <form className="vp-answer" onSubmit={submit}>
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={20}
        value={text}
        aria-label={S.solve.answerLabel(num(figure))}
        onChange={(e) => (setText(e.target.value), setStatus(null))}
      />
      <button type="submit" disabled={!text.trim()}>
        {S.solve.check}
      </button>
      <span role="status" className={status === "right" ? "vp-good" : "vp-nudge"}>
        {status === "right" && right}
        {status === "wrong" && wrong}
        {status === "unreadable" && S.solve.notANumber}
      </span>
    </form>
  );
}

const GAP = 10;
/** Below this many pixels between dots, the figures wrap onto more rows instead of shrinking. */
const MIN_SPACING = 34;
const TOUCH_SPACING = 44;

/** One dot spacing for all the figures, so they can be compared by eye. */
function fitSpacing(figures: readonly Figure[], width: number, stageHeight: number, max: number): number {
  const bounds = figures.map(boundsOf);
  const cols = bounds.map((b) => b.cols + 2 * FIGURE_PAD);
  const rows = Math.max(...bounds.map((b) => b.rows)) + 2 * FIGURE_PAD;
  const oneRow = (width - GAP * figures.length) / cols.reduce((a, b) => a + b, 0);
  const cap = Math.min(max, Math.max(TOUCH_SPACING, (0.5 * stageHeight) / rows));
  if (oneRow >= Math.min(MIN_SPACING, max)) return Math.min(oneRow, cap);
  return Math.min(max, TOUCH_SPACING, (width - GAP) / Math.max(...cols));
}

/** Figures 1 to 4 next to each other. Without `toolsFor`, it's only a picture. */
export function FigureRow({
  figures,
  bubbles,
  toolsFor,
  maxSpacing = 60,
}: {
  figures: readonly Figure[];
  bubbles: readonly (readonly Bubble[])[];
  toolsFor?: (index: number) => FigureTools;
  maxSpacing?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const { height } = useStageSize();
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const spacing = fitSpacing(figures, width, height, maxSpacing);
  return (
    <div className="vp-figures" ref={ref} style={{ gap: GAP }}>
      {width > 0 &&
        figures.map((figure, i) => (
          <div className="vp-figure" key={i}>
            <DotFigure
              figure={figure}
              bubbles={bubbles[i] ?? []}
              spacing={spacing}
              label={S.figure(i + 1)}
              tools={toolsFor?.(i)}
            />
            <span aria-hidden>{S.figure(i + 1)}</span>
          </div>
        ))}
    </div>
  );
}

export function Panel({ label, children, className = "" }: { label: string; children: ReactNode; className?: string }) {
  return (
    <section className={`vp-panel ${className}`} aria-label={label}>
      {children}
    </section>
  );
}
