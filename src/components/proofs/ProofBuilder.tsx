import { useReducedMotion } from "motion/react";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
} from "react";
import { dropCard, isFull, removeCard, toggleCard, type Placing } from "../../core/proofs";
import { TexText } from "../Tex";
import "./proofs.css";

export interface ProofCard {
  /** What the step says. TexText. */
  says: string;
  /** The step's reason, shown under it. TexText. */
  because?: string;
  picture?: ReactNode;
}

/** Reasons for the student to choose, for proofs where the cards don't all show theirs. */
export interface ReasonChoices {
  /** Every reason to choose from, the same for every step. */
  bank: readonly { id: string; says: string }[];
  /** The cards that ask for one. */
  asks: readonly boolean[];
  /** Each card's chosen reason, or null. It stays with the card when the card moves. */
  chosen: readonly (string | null)[];
  onChoose: (card: number, reason: string) => void;
}

export interface ProofBuilderProps {
  cards: readonly ProofCard[];
  /** Which card is in each space. Start from `emptyPlacing`. */
  placing: Placing;
  onChange: (placing: Placing) => void;
  /** After the proof is sent: the first space that doesn't follow, or null if they all do. Leave out before that. */
  looseAt?: number | null;
  /** What's wrong there, if it isn't that the step comes too early. */
  looseSays?: string;
  reasons?: ReasonChoices;
  /** The student is looking at this card, by pointing at it, moving to it or choosing it. */
  onLook?: (card: number) => void;
  disabled?: boolean;
}

/** A press that moves less than this many pixels is a click. */
const SLOP = 6;
/** Dragging this close to the top or bottom of what scrolls, in pixels, scrolls it. */
const EDGE = 56;
const SLIDE_MS = 230;

interface Drag {
  card: number;
  /** How far the card has moved from its place. */
  x: number;
  y: number;
  /** Where every card would be if it were dropped now. */
  preview: Placing;
  /** Each space, measured from the builder. */
  spaces: readonly DOMRect[];
  /** How tall the dragged card is. */
  tall: number;
}

/** A list that opens near the edge of the screen comes into view. */
const intoView = (el: HTMLElement | null) => el?.scrollIntoView({ block: "nearest" });

function scrollerOf(el: HTMLElement): HTMLElement | null {
  for (let e = el.parentElement; e; e = e.parentElement)
    if (e.scrollHeight > e.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(e).overflowY)) return e;
  return null;
}

/** Where each space goes when the cards are in this order. Cards have different heights, so a swap moves what's between. */
function spacesFor({ card, tall, spaces }: Drag, placing: Placing, order: Placing): { y: number; height: number }[] {
  const gap = spaces.length > 1 ? spaces[1].y - spaces[0].y - spaces[0].height : 0;
  const empty = spaces[placing.indexOf(null)]?.height ?? tall;
  let y = spaces[0].y;
  return order.map((c) => {
    const from = c === null ? -1 : placing.indexOf(c);
    const height = from >= 0 ? spaces[from].height : c === card ? tall : empty;
    const at = { y, height };
    y += height + gap;
    return at;
  });
}

/**
 * Cards to put in order. Clicking a card puts it in the first empty space. In the proof, clicking one card and then
 * another swaps them, and clicking the same one twice takes it out. Cards can also be dragged, by a finger on the grip
 * or a mouse anywhere, and the others move aside as they pass. The up and down arrow keys move a card a space.
 */
export function ProofBuilder({
  cards,
  placing,
  onChange,
  looseAt,
  looseSays = "This step comes too early.",
  reasons,
  onLook,
  disabled = false,
}: ProofBuilderProps) {
  const [drag, setDrag] = useState<Drag | null>(null);
  /** The card in the proof that was clicked, and is waiting to be swapped. */
  const [chosen, setChosen] = useState<number | null>(null);
  /** The card whose reasons are open. */
  const [asking, setAsking] = useState<number | null>(null);
  const [said, setSaid] = useState("");
  const still = useReducedMotion();
  const box = useRef<HTMLDivElement>(null);
  const choices = useRef<(HTMLButtonElement | null)[]>([]);
  const placed = useRef<(HTMLButtonElement | null)[]>([]);
  const spaces = useRef<(HTMLLIElement | null)[]>([]);
  /** The press, from where it started. */
  const press = useRef<{ card: number; x: number; y: number; at: { x: number; y: number }; moved: boolean } | null>(
    null,
  );
  const latest = useRef<Drag | null>(null);
  /** A click follows the end of a drag, and mustn't move the card again. */
  const dragged = useRef(false);
  /** Where the cards were just before a change, so they can slide from there. */
  const before = useRef<(DOMRect | undefined)[] | null>(null);
  const focusNext = useRef<number | null>(null);

  const change = (next: Placing, card: number, focus = false) => {
    before.current = cards.map((_, c) => (placed.current[c] ?? choices.current[c])?.getBoundingClientRect());
    if (focus) focusNext.current = card;
    setChosen(null);
    setAsking(null);
    onChange(next);
    const at = next.indexOf(card);
    setSaid(at < 0 ? "Card taken out." : `Card is now step ${at + 1} of ${placing.length}.`);
  };

  useLayoutEffect(() => {
    const from = before.current;
    before.current = null;
    if (from && !still)
      cards.forEach((_, c) => {
        const card = placed.current[c] ?? choices.current[c];
        // A card in the proof slides with its reason.
        const el = card?.closest<HTMLElement>(".pf-piece") ?? card;
        const [a, b] = [from[c], card?.getBoundingClientRect()];
        if (!el || !a || !b || Math.hypot(a.x - b.x, a.y - b.y) < 2) return;
        el.animate(
          [
            { transform: `translate(${a.x - b.x}px, ${a.y - b.y}px)`, zIndex: 4 },
            { transform: "none", zIndex: 4 },
          ],
          { duration: SLIDE_MS, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" },
        );
      });
    const card = focusNext.current;
    focusNext.current = null;
    // Keep the keyboard on the same card, wherever it went.
    if (card !== null) (placed.current[card] ?? choices.current[card])?.focus({ preventScroll: true });
    // Only a new order moves cards.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [placing]);

  const wasDragged = () => {
    const was = dragged.current;
    dragged.current = false;
    return was || disabled;
  };
  const clickChoice = (card: number) => {
    if (wasDragged()) return;
    const instead = chosen !== null && !placing.includes(card) ? placing.indexOf(chosen) : -1;
    if (instead >= 0)
      return change(
        placing.map((c, i) => (i === instead ? card : c)),
        card,
      );
    if (isFull(placing) && !placing.includes(card))
      return setSaid("Every space is full. Click a step in your proof first, and then this one to use it instead.");
    change(toggleCard(placing, card), card);
  };
  const clickPlaced = (card: number) => {
    if (wasDragged()) return;
    if (chosen === null) {
      setChosen(card);
      setSaid("Card chosen. Click another step to swap them, or this one again to take it out.");
    } else if (chosen === card) change(removeCard(placing, card), card, true);
    else change(dropCard(placing, chosen, placing.indexOf(card)), chosen, true);
  };
  const keyPlaced = (card: number) => (e: KeyboardEvent) => {
    const by = { ArrowUp: -1, ArrowDown: 1 }[e.key];
    if (e.key === "Escape") setChosen(null);
    if (!by || disabled) return;
    e.preventDefault();
    const to = placing.indexOf(card) + by;
    if (to >= 0 && to < placing.length) change(dropCard(placing, card, to), card, true);
  };

  /** The pointer, measured from the builder, so scrolling doesn't matter. */
  const inBox = (x: number, y: number) => {
    const b = box.current!.getBoundingClientRect();
    return { x: x - b.x, y: y - b.y };
  };
  const show = (next: Drag | null) => {
    latest.current = next;
    setDrag(next);
  };
  const follow = () => {
    const from = press.current;
    if (!from?.moved || !latest.current) return;
    const now = inBox(from.x, from.y);
    const at = latest.current.spaces;
    const [first, last] = [at[0], at.at(-1)!];
    const over =
      now.x > first.left - 20 && now.x < first.right + 20 && now.y > first.top - 20 && now.y < last.bottom + 20;
    const space = at.reduce(
      (best, r, i) =>
        Math.abs(r.y + r.height / 2 - now.y) < Math.abs(at[best].y + at[best].height / 2 - now.y) ? i : best,
      0,
    );
    const preview = over ? dropCard(placing, from.card, space) : removeCard(placing, from.card);
    show({ ...latest.current, x: now.x - from.at.x, y: now.y - from.at.y, preview });
  };
  const following = useRef(follow);
  useEffect(() => {
    following.current = follow;
  });
  const dragging = drag !== null;
  useEffect(() => {
    const scroller = dragging && box.current && scrollerOf(box.current);
    if (!scroller) return;
    let frame = 0;
    const tick = () => {
      const y = press.current?.y ?? 0;
      const r = scroller.getBoundingClientRect();
      const by = y < r.top + EDGE ? y - r.top - EDGE : y > r.bottom - EDGE ? y - r.bottom + EDGE : 0;
      const was = scroller.scrollTop;
      if (by) scroller.scrollTop += Math.max(-12, Math.min(12, by / 4));
      if (scroller.scrollTop !== was) following.current();
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [dragging]);

  const finish = (drop: boolean) => {
    const from = press.current;
    const last = latest.current;
    press.current = null;
    if (!from?.moved) return;
    dragged.current = drop;
    // Measures the cards where they were dragged to, so they carry on from there.
    if (drop && last && last.preview.some((c, i) => c !== placing[i])) change(last.preview, from.card);
    show(null);
  };
  const look = (card: number) => ({
    onPointerEnter: () => !press.current?.moved && onLook?.(card),
    onFocus: () => onLook?.(card),
  });
  const handlers = (card: number) => ({
    ...look(card),
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      dragged.current = false;
      if (disabled || e.button !== 0 || !e.isPrimary) return;
      // A finger anywhere else scrolls the page.
      if (e.pointerType === "touch" && !(e.target as Element).closest(".pf-grip")) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      press.current = { card, x: e.clientX, y: e.clientY, at: inBox(e.clientX, e.clientY), moved: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const from = press.current;
      if (!from) return;
      from.x = e.clientX;
      from.y = e.clientY;
      if (!from.moved) {
        const now = inBox(from.x, from.y);
        if (Math.hypot(now.x - from.at.x, now.y - from.at.y) <= SLOP) return;
        from.moved = true;
        setChosen(null);
        const b = box.current!.getBoundingClientRect();
        const rects = spaces.current.slice(0, placing.length).map((el) => {
          const r = el!.getBoundingClientRect();
          return new DOMRect(r.x - b.x, r.y - b.y, r.width, r.height);
        });
        const tall = e.currentTarget.getBoundingClientRect().height;
        latest.current = { card, x: 0, y: 0, preview: placing, spaces: rects, tall };
      }
      follow();
    },
    onPointerUp: () => finish(true),
    onPointerCancel: () => finish(false),
    onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
  });
  const places = drag && spacesFor(drag, placing, drag.preview);
  const moved = (card: number) => {
    if (!drag || !places) return {};
    if (drag.card === card) return { style: { transform: `translate(${drag.x}px, ${drag.y}px)` }, "data-held": true };
    const [from, to] = [placing.indexOf(card), drag.preview.indexOf(card)];
    if (from < 0 || to < 0) return {};
    return { style: { transform: `translateY(${places[to].y - drag.spaces[from].y}px)` }, "data-aside": true };
  };
  const next = placing.indexOf(null);
  const landing = drag ? drag.preview.indexOf(drag.card) : -1;

  // When the proof is marked, bring the step to look at into view.
  useEffect(() => {
    if (looseAt !== undefined && looseAt !== null) spaces.current[looseAt]?.scrollIntoView({ block: "nearest" });
  }, [looseAt]);

  const reasonFor = (card: number) => {
    if (!reasons?.asks[card]) return null;
    const { bank, chosen: picked, onChoose } = reasons;
    const now = bank.find((r) => r.id === picked[card]);
    const open = asking === card && !disabled;
    const step = placing.indexOf(card) + 1;
    return (
      <div className="pf-why">
        <button
          type="button"
          className={`pf-why-now${now ? "" : " empty"}`}
          aria-expanded={open}
          aria-disabled={disabled}
          aria-label={`Reason for step ${step}: ${now?.says ?? "choose one"}`}
          onClick={() => !disabled && setAsking(open ? null : card)}
        >
          <span>{now ? now.says : "Why? Choose a reason"}</span>
        </button>
        {open && (
          <ul className="pf-bank" ref={intoView} aria-label={`Reasons for step ${step}`}>
            {bank.map((r) => (
              <li key={r.id}>
                <button
                  type="button"
                  aria-pressed={r.id === picked[card]}
                  onClick={(e) => {
                    onChoose(card, r.id);
                    setAsking(null);
                    // The list goes away, so the keyboard goes back to the button that opened it.
                    e.currentTarget.closest(".pf-why")!.querySelector("button")!.focus({ preventScroll: true });
                  }}
                >
                  {r.says}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };
  const inside = ({ says, because, picture }: ProofCard, small: boolean) => (
    <>
      {picture && <span className={`pf-picture${small ? " small" : ""}`}>{picture}</span>}
      <span className="pf-says">
        <TexText>{says}</TexText>
        {because && (
          <small className="pf-because">
            <TexText>{because}</TexText>
          </small>
        )}
      </span>
      {!disabled && <span className="pf-grip" aria-hidden="true" />}
    </>
  );

  return (
    <div className={`pf-builder${drag ? " dragging" : ""}`} ref={box}>
      <section className="pf-side" aria-label="Steps to choose from">
        <h2>Steps</h2>
        <ul className="pf-cards">
          {cards.map((c, card) => {
            const at = placing.indexOf(card);
            return (
              <li key={card}>
                <button
                  type="button"
                  ref={(el) => void (choices.current[card] = el)}
                  className={`pf-card${at >= 0 ? " placed" : ""}`}
                  aria-pressed={at >= 0}
                  aria-disabled={disabled}
                  onClick={() => clickChoice(card)}
                  {...(at < 0 ? { ...handlers(card), ...moved(card) } : look(card))}
                >
                  {at < 0 ? (
                    inside(c, false)
                  ) : (
                    <>
                      <span className="pf-says">
                        <TexText>{c.says}</TexText>
                      </span>
                      <span className="pf-tag">Step {at + 1}</span>
                    </>
                  )}
                </button>
              </li>
            );
          })}
        </ul>
      </section>
      <section className="pf-side" aria-label="Your proof">
        <h2>Your proof</h2>
        <ol className="pf-spaces">
          {placing.map((card, space) => {
            const right = looseAt === null || (looseAt !== undefined && space < looseAt);
            const loose = looseAt === space;
            const cls = `pf-space${loose ? " loose" : right ? " right" : ""}${space === next && !disabled ? " next" : ""}`;
            return (
              <li key={space} className={cls} data-space={space} ref={(el) => void (spaces.current[space] = el)}>
                <span className="pf-number" aria-hidden="true">
                  {space + 1}
                </span>
                {card !== null ? (
                  <div className="pf-piece" key={card} {...moved(card)}>
                    <button
                      type="button"
                      ref={(el) => void (placed.current[card] = el)}
                      className={`pf-card${chosen === card ? " chosen" : ""}`}
                      aria-disabled={disabled}
                      aria-pressed={chosen === card}
                      aria-label={`Step ${space + 1}: ${cards[card].says}${cards[card].because ? ` Because: ${cards[card].because}.` : ""}${disabled ? "" : " Click to swap it or take it out."}`}
                      onClick={() => clickPlaced(card)}
                      onKeyDown={keyPlaced(card)}
                      {...handlers(card)}
                    >
                      {inside(cards[card], true)}
                    </button>
                    {reasonFor(card)}
                  </div>
                ) : chosen !== null ? (
                  <button
                    type="button"
                    className="pf-empty"
                    onClick={() => change(dropCard(placing, chosen, space), chosen, true)}
                  >
                    Move it here
                  </button>
                ) : (
                  <span className="pf-empty">{space === next ? "Click or drag a step here" : ""}</span>
                )}
                {right && <span className="pf-mark" role="img" aria-label="This step follows" />}
                {loose && <p className="pf-loose">{looseSays}</p>}
              </li>
            );
          })}
        </ol>
        {!disabled && placing.some((c) => c !== null) && (
          <p className="pf-help">
            {chosen === null
              ? "To swap two steps, drag one onto the other, or click one and then the other."
              : "Now click another step to swap them, or click this one again to take it out."}
          </p>
        )}
      </section>
      {places && landing >= 0 && (
        <div
          className="pf-landing"
          style={{
            top: places[landing].y,
            height: places[landing].height,
            left: `calc(${drag.spaces[0].x}px + 1.8em)`,
            width: `calc(${drag.spaces[0].width}px - 1.8em)`,
          }}
        />
      )}
      <p className="pf-status" role="status">
        {said}
      </p>
    </div>
  );
}
