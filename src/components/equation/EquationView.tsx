import { animate } from "motion";
import { AnimatePresence, motion } from "motion/react";
import { useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { Tex } from "../../components/Tex";
import { smooth } from "../../core/animation";
import { C } from "../../theme/colors";
import { bodyTex, factorTex, itemSign, sideTex, type Item, type Side, type Status, type Term } from "./model";
import type { Frame, Pending } from "./moves";
import { abs, ratTex, ratTexParen } from "./rational";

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
      if (idx > 0 || neg) {
        tokens.push({ key: `${it.id}:s`, itemId: it.id, label, side, tex: neg ? "-" : "+", role: idx > 0 ? "sign" : "lead-sign" });
      }
      if (it.type === "term") {
        const tex = annotate(bodyTex(it.kind, abs(it.coef)), it.id, frame.pending);
        tokens.push({ key: it.id, itemId: it.id, label, side, tex, role: "body", kind: it.kind });
        return;
      }
      const f = annotate(factorTex(abs(it.factor)), it.id, frame.pending);
      if (f) tokens.push({ key: it.id, itemId: it.id, label, side, tex: f, role: "factor", kind: "g" });
      tokens.push({ key: `${it.id}:(`, itemId: it.id, label, side, tex: "\\big(", role: "paren", kind: "g" });
      it.terms.forEach((t: Term, j) => {
        const tn = t.coef.n < 0;
        if (j > 0 || tn) {
          tokens.push({ key: `${t.id}:s`, itemId: it.id, label, side, tex: tn ? "-" : "+", role: j > 0 ? "sign" : "lead-sign", inner: true });
        }
        const tex = annotate(bodyTex(t.kind, abs(t.coef)), t.id, frame.pending);
        tokens.push({ key: t.id, itemId: it.id, label, side, tex, role: "body", kind: t.kind, inner: true });
      });
      tokens.push({ key: `${it.id}:)`, itemId: it.id, label, side, tex: "\\big)", role: "paren", kind: "g" });
    });
  };
  pushSide("left", frame.eq.left);
  tokens.push({ key: "eq", itemId: null, side: null, tex: "=", role: "eq" });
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

interface EquationViewProps {
  frame: Frame;
  selected: string | null;
  interactive: boolean;
  structure: boolean;
  status: Status;
  baseFont: number;
  onPick: (side: Side, itemId: string, inner: boolean) => void;
}

export function EquationView({ frame, selected, interactive, structure, status, baseFont, onPick }: EquationViewProps) {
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
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: cancel.has(ownerId) ? 1.6 : 0.3, transition: { duration: 0.35 } }}
                transition={{ duration: 0.45, ease: smooth, layout: { duration: 0.7, ease: smooth } }}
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
