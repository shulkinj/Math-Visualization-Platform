import { animate } from "motion";
import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import {
  abs,
  bodyTex,
  factorTex,
  itemSign,
  ratTex,
  ratTexParen,
  relOf,
  relTex,
  sideTex,
  type Frame,
  type Item,
  type Pending,
  type Side,
  type Status,
  type Term,
} from "../../core/algebra";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { Tex } from "../Tex";
import "./equation.css";

// The equation is drawn as one flat row of tokens (signs, terms, parentheses, "=").
// Every token has a stable key, so when a term moves to the other side or
// parentheses disappear, motion's layout animation glides each piece to its
// new place instead of re-drawing the equation.

interface Token {
  key: string;
  /** Top-level item this token belongs to (for selection). */
  itemId: string | null;
  side: Side | null;
  tex: string;
  role: "sign" | "lead-sign" | "body" | "factor" | "paren" | "eq" | "zero";
  kind?: "x" | "c" | "g";
  /** Belongs to a term inside parentheses. */
  inner?: boolean;
  /** Screen-reader name of the item, e.g. "2(x + 3)". */
  label?: string;
  /** Invisible but still taking up space (see Frame.hideGroup). */
  ghost?: boolean;
}

/** TeX → readable text for screen readers. */
const plain = (tex: string) =>
  tex
    .replace(/\\frac\{([^}]*)\}\{([^}]*)\}/g, "$1/$2")
    .replace(/\\(left|right|big)/g, "")
    .replace(/-/g, "minus ")
    .replace(/\s+/g, " ")
    .trim();

function annotate(tex: string, id: string, pending?: Pending): string {
  if (!pending || !pending.ids.includes(id)) return tex;
  const color = pending.tone === "both" ? C.GREEN : C.GOLD;
  const k = `\\color{${color}}{${ratTexParen(pending.k)}}`;
  if (pending.op === "div") return `\\frac{${tex || "1"}}{\\color{${color}}{${ratTex(pending.k)}}}`;
  return tex ? `${k} \\cdot ${tex}` : k;
}

function buildTokens(frame: Frame): Token[] {
  const tokens: Token[] = [];
  const pushSide = (side: Side, items: Item[]) => {
    if (items.length === 0) {
      tokens.push({ key: `zero-${side}`, itemId: null, side, tex: "0", role: "zero", kind: "c" });
      return;
    }
    items.forEach((it, idx) => {
      const neg = itemSign(it) < 0;
      const label = plain(sideTex([it]));
      // A hidden group's own sign is dropped: its first term carries the sign it has without parentheses.
      const ghost = it.type === "group" && it.id === frame.hideGroup;
      if ((idx > 0 || neg) && !ghost) {
        tokens.push({
          key: `${it.id}:s`,
          itemId: it.id,
          label,
          side,
          tex: neg ? "-" : "+",
          role: idx > 0 ? "sign" : "lead-sign",
          ghost,
        });
      }
      if (it.type === "term") {
        const tex = annotate(bodyTex(it.kind, abs(it.coef)), it.id, frame.pending);
        tokens.push({ key: it.id, itemId: it.id, label, side, tex, role: "body", kind: it.kind });
        return;
      }
      const innerSign = (t: Term, j: number, outer: boolean) => {
        const tn = t.coef.n < 0;
        if (!(j > 0 || tn || (outer && idx > 0))) return;
        tokens.push({
          key: `${t.id}:s`,
          itemId: it.id,
          label,
          side,
          tex: tn ? "-" : "+",
          role: j > 0 || (outer && idx > 0) ? "sign" : "lead-sign",
          inner: true,
        });
      };
      // With the group hidden, its first sign goes before the invisible number and "(" so it stays
      // next to the term before it, and the gap opens up after it.
      if (ghost) innerSign(it.terms[0], 0, true);
      const f = annotate(factorTex(abs(it.factor)), it.id, frame.pending);
      if (f) tokens.push({ key: it.id, itemId: it.id, label, side, tex: f, role: "factor", kind: "g", ghost });
      tokens.push({ key: `${it.id}:(`, itemId: it.id, label, side, tex: "\\big(", role: "paren", kind: "g", ghost });
      it.terms.forEach((t: Term, j) => {
        if (!(ghost && j === 0)) innerSign(t, j, false);
        const tex = annotate(bodyTex(t.kind, abs(t.coef)), t.id, frame.pending);
        tokens.push({ key: t.id, itemId: it.id, label, side, tex, role: "body", kind: t.kind, inner: true });
      });
      tokens.push({ key: `${it.id}:)`, itemId: it.id, label, side, tex: "\\big)", role: "paren", kind: "g", ghost });
    });
  };
  pushSide("left", frame.eq.left);
  tokens.push({ key: "eq", itemId: null, side: null, tex: relTex(relOf(frame.eq)), role: "eq" });
  pushSide("right", frame.eq.right);
  return tokens;
}

/** Re-renders TeX and gives it a little "pop" whenever it changes (a coefficient updating, a sign flipping). */
function Pulse({ tex }: { tex: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const prev = useRef(tex);
  useLayoutEffect(() => {
    if (prev.current === tex || !ref.current) return;
    prev.current = tex;
    animate(ref.current, { scale: [1.35, 1] }, { duration: 0.5, ease: smooth });
  }, [tex]);
  return (
    <span ref={ref} className="eqv-pulse">
      <Tex>{tex}</Tex>
    </span>
  );
}

/** Manim's Flash: short lines bursting outward. */
function Flash() {
  return (
    <span className="eqv-flash" aria-hidden>
      {Array.from({ length: 12 }, (_, i) => (
        <span key={i} style={{ "--a": `${i * 30}deg` } as React.CSSProperties} />
      ))}
    </span>
  );
}

export interface EquationViewProps {
  /** The equation to draw, plus any in-between move state (pending ops, cancelling or new terms). */
  frame: Frame;
  /** Id of the selected top-level item, if any. */
  selected?: string | null;
  /** Whether terms can be clicked or focused. */
  interactive?: boolean;
  /** Underline each term so the structure of each side is visible. */
  structure?: boolean;
  /** "solved" draws the surrounding rectangle and flash on x. */
  status?: Status;
  /** Font size in px; it shrinks automatically if the equation is too wide. */
  baseFont: number;
  onPick?: (side: Side, itemId: string, inner: boolean) => void;
}

const SOLVING: Status = { kind: "solving" };

/** An animated, clickable equation. Terms glide to their new places between frames. */
export function EquationView({
  frame,
  selected = null,
  interactive = false,
  structure = false,
  status = SOLVING,
  baseFont,
  onPick = () => {},
}: EquationViewProps) {
  const tokens = buildTokens(frame);
  const [hover, setHover] = useState<string | null>(null);
  const wrapRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const [font, setFont] = useState(baseFont);

  // Shrink the font if the equation gets wider than the space available.
  const signature = tokens.map((t) => t.key + t.tex).join("|");
  useLayoutEffect(() => {
    const wrap = wrapRef.current;
    const row = rowRef.current;
    if (!wrap || !row) return;
    const avail = wrap.clientWidth * 0.94;
    const w = row.offsetWidth;
    if (w > avail) setFont((f) => Math.max(12, (f * avail) / w));
    else if (font < baseFont && w < avail * 0.8) setFont((f) => Math.min(baseFont, (f * avail * 0.9) / w));
  }, [signature, baseFont, font]);

  const solved = status.kind === "solved";
  const cancel = new Set(frame.cancel ?? []);
  const merge = new Set(frame.merge ?? []);
  const fresh = new Set(frame.fresh ?? []);
  const flashId = status.kind === "solved" ? status.xId : null;

  const onKey = (e: KeyboardEvent, tok: Token) => {
    if ((e.key === "Enter" || e.key === " ") && tok.itemId && tok.side) {
      e.preventDefault();
      onPick(tok.side, tok.itemId, !!tok.inner);
    }
  };

  return (
    <div className="eqv-eq-wrap" ref={wrapRef}>
      <div className={`eqv-eq${solved ? " solved" : ""}`} ref={rowRef} style={{ fontSize: font }}>
        <AnimatePresence mode="popLayout" initial={false}>
          {tokens.map((tok) => {
            const clickable = interactive && tok.itemId !== null;
            const ownerId = tok.role === "sign" || tok.role === "lead-sign" ? tok.key.replace(/:s$/, "") : tok.key;
            const cls = [
              "eqv-tok",
              `r-${tok.role}`,
              tok.kind && `k-${tok.kind}`,
              clickable && "clickable",
              tok.itemId && tok.itemId === selected && "selected",
              tok.itemId && tok.itemId === hover && interactive && "hover",
              structure && tok.itemId && tok.role !== "sign" && `struct struct-${tok.inner ? "g" : (tok.kind ?? "g")}`,
              (cancel.has(ownerId) || (tok.itemId && cancel.has(tok.itemId) && !tok.inner)) && "cancel",
              merge.has(ownerId) && "merge",
              frame.flip && tok.role === "eq" && "flip",
              (fresh.has(ownerId) || (tok.itemId && fresh.has(tok.itemId))) && "fresh",
            ]
              .filter(Boolean)
              .join(" ");
            const isFresh = tok.itemId !== null && fresh.has(tok.itemId);
            return (
              <motion.span
                key={tok.key}
                layout="position"
                className={cls}
                initial={{ opacity: 0, scale: 0.4, y: isFresh ? "-0.9em" : 0 }}
                animate={{ opacity: tok.ghost ? 0 : 1, scale: 1, y: 0 }}
                exit={{
                  opacity: 0,
                  scale: cancel.has(ownerId) ? 1.6 : 0.3,
                  transition: { duration: frame.slow || cancel.has(ownerId) || merge.has(ownerId) ? 0.7 : 0.35 },
                }}
                transition={{
                  duration: frame.slow || frame.hideGroup ? 0.7 : 0.45,
                  ease: smooth,
                  layout: { duration: frame.slow || frame.hideGroup ? 1 : 0.7, ease: smooth },
                }}
                role={clickable ? "button" : undefined}
                tabIndex={clickable ? 0 : undefined}
                aria-label={clickable ? `${tok.label} on the ${tok.side}` : undefined}
                onClick={clickable ? () => onPick(tok.side!, tok.itemId!, !!tok.inner) : undefined}
                onKeyDown={clickable ? (e) => onKey(e, tok) : undefined}
                onMouseEnter={() => setHover(tok.itemId)}
                onMouseLeave={() => setHover(null)}
              >
                <Pulse tex={tok.tex} />
                {flashId === tok.key && <Flash />}
              </motion.span>
            );
          })}
        </AnimatePresence>
        {solved && (
          <svg className="eqv-surround" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden>
            <motion.rect
              x="1"
              y="1"
              width="98"
              height="98"
              rx="4"
              vectorEffect="non-scaling-stroke"
              initial={{ pathLength: 0 }}
              animate={{ pathLength: 1 }}
              transition={{ duration: 1.1, ease: smooth, delay: 0.3 }}
            />
          </svg>
        )}
      </div>
    </div>
  );
}
