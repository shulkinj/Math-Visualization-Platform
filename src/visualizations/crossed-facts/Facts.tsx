import { motion, type PanInfo } from "motion/react";
import { useRef, useState } from "react";
import { kindOf, Split, Test, type Lengths } from "./Bars";
import { S } from "./strings";
import { side, SIGNS } from "./write";

type Slots = readonly [number | null, number | null, number | null];
const BLANK: Slots = [null, null, null];

/** Three lengths to put into a statement, by dragging or by clicking. The bars show whether it's true. */
export function Facts({ lengths }: { lengths: Lengths }) {
  const { parts, total } = lengths;
  const [slots, setSlots] = useState<Slots>(BLANK);
  const [sign, setSign] = useState<"+" | "-">("+");
  /** The slot the next click fills. Null once it's full, when a click starts a new statement. */
  const [at, setAt] = useState<number | null>(0);
  const [found, setFound] = useState<string[]>([]);
  const dragged = useRef(false);

  const [left, right, answer] = slots;
  const full = left !== null && right !== null && answer !== null;
  const ok = full && (sign === "+" ? left + right : left - right) === answer;
  const text = full ? `${side(left, sign, right)} = ${answer}` : "";
  if (ok && !found.includes(text)) setFound([...found, text]);

  const put = (n: number, slot: number, before: Slots) => {
    const next = before.map((m, i) => (i === slot ? n : m)) as unknown as Slots;
    setSlots(next);
    const empty = next.indexOf(null);
    setAt(empty < 0 ? null : empty);
  };
  const drop = (n: number, { point }: PanInfo) => {
    const under = document.elementsFromPoint(point.x - window.scrollX, point.y - window.scrollY);
    const slot = under.find((el) => el instanceof HTMLElement && el.dataset.slot);
    if (slot) put(n, Number((slot as HTMLElement).dataset.slot), slots);
    // The click that ends a drag comes right after this, and isn't a click.
    setTimeout(() => (dragged.current = false));
  };
  const slot = (i: number) => {
    const n = slots[i];
    return (
      <button
        type="button"
        data-slot={i}
        className={`cf-slot${n === null ? " empty" : ` ${kindOf(lengths, n)}`}${i === at ? " chosen" : ""}`}
        aria-label={S.slot(i, n)}
        aria-pressed={i === at}
        onClick={() => setAt(i)}
      >
        {n}
      </button>
    );
  };

  return (
    <div className="cf-board one">
      <Split lengths={lengths} />
      <div className="cf-lengths" role="group" aria-label={S.lengths}>
        {[...parts, total].map((n) => (
          <motion.button
            key={n}
            type="button"
            className={`cf-bar ${kindOf(lengths, n)}`}
            style={{ width: `${(11 * n) / total}em` }}
            drag
            dragSnapToOrigin
            dragMomentum={false}
            whileDrag={{ zIndex: 5 }}
            onDragStart={() => (dragged.current = true)}
            onDragEnd={(_, info) => drop(n, info)}
            onClick={() => {
              if (dragged.current) return;
              if (at === null) put(n, 0, BLANK);
              else put(n, at, slots);
            }}
          >
            {n}
          </motion.button>
        ))}
      </div>
      <div className="cf-line">
        {slot(0)}
        <span className="cf-signs" role="group" aria-label={S.sign}>
          {(["+", "-"] as const).map((s) => (
            <button
              key={s}
              type="button"
              aria-label={SIGNS[s].name}
              aria-pressed={s === sign}
              onClick={() => setSign(s)}
            >
              {SIGNS[s].text}
            </button>
          ))}
        </span>
        {slot(1)}
        <span className="cf-equals">=</span>
        {slot(2)}
      </div>
      <div className="cf-result">
        {full && <Test key={text} lengths={lengths} left={left} sign={sign} right={right} answer={answer} />}
        <div role="status">
          {full && (
            <p className={`pz-said ${ok ? "right-tone" : "wrong-tone"}`}>
              {ok ? S.isTrue(text) : S.isFalse(left, sign, right, answer)}
            </p>
          )}
        </div>
        {found.length > 0 && (
          <p className="cf-dim">
            {S.found} <span className="cf-found">{found.join(",  ")}</span>
          </p>
        )}
      </div>
    </div>
  );
}
