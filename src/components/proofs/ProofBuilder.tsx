import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from "react";
import { dropCard, removeCard, toggleCard, type Placing } from "../../core/proofs";
import { TexText } from "../Tex";
import "./proofs.css";

export interface ProofCard {
  /** What the step says. TexText. */
  says: string;
  picture?: ReactNode;
}

export interface ProofBuilderProps {
  cards: readonly ProofCard[];
  /** Which card is in each space. Start from `emptyPlacing`. */
  placing: Placing;
  onChange: (placing: Placing) => void;
  /** After the proof is sent: the first space that doesn't follow, or null if they all do. Leave out before that. */
  looseAt?: number | null;
  disabled?: boolean;
}

/** A mouse press that moves less than this many pixels is a click. */
const SLOP = 6;

/**
 * Cards to put in order. Clicking a card puts it in the first empty space, and clicking it again takes it out. A mouse
 * or pen can drag cards too. A finger can't, because dragging has to scroll the page.
 */
export function ProofBuilder({ cards, placing, onChange, looseAt, disabled = false }: ProofBuilderProps) {
  const [drag, setDrag] = useState<{ card: number; x: number; y: number; over: number | null } | null>(null);
  const [said, setSaid] = useState("");
  const press = useRef<{ card: number; x: number; y: number; moved: boolean } | null>(null);
  /** A click follows the end of a drag, and mustn't move the card again. */
  const dragged = useRef(false);

  const change = (next: Placing, card: number) => {
    onChange(next);
    const at = next.indexOf(card);
    setSaid(at < 0 ? "Card taken out." : `Card is now step ${at + 1} of ${placing.length}.`);
  };
  const choices = useRef<(HTMLButtonElement | null)[]>([]);
  const click = (card: number, inSpace = false) => {
    if (dragged.current) dragged.current = false;
    else if (!disabled) {
      change(toggleCard(placing, card), card);
      // The button in the space is about to go, so keep the keyboard's place with the same card.
      if (inSpace) choices.current[card]?.focus({ preventScroll: true });
    }
  };

  const spaceAt = (e: PointerEvent) => {
    const el = document.elementsFromPoint(e.clientX, e.clientY).find((x) => x.closest("[data-space]"));
    const space = el?.closest<HTMLElement>("[data-space]")?.dataset.space;
    return space === undefined ? null : Number(space);
  };
  const handlers = (card: number) => ({
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      dragged.current = false;
      if (disabled || e.pointerType === "touch" || e.button !== 0) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      press.current = { card, x: e.clientX, y: e.clientY, moved: false };
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const from = press.current;
      if (!from) return;
      const [x, y] = [e.clientX - from.x, e.clientY - from.y];
      if (Math.hypot(x, y) > SLOP) from.moved = true;
      if (from.moved) setDrag({ card, x, y, over: spaceAt(e) });
    },
    onPointerUp: (e: PointerEvent<HTMLElement>) => {
      const from = press.current;
      press.current = null;
      setDrag(null);
      if (!from?.moved) return;
      dragged.current = true;
      const space = spaceAt(e);
      if (space !== null) change(dropCard(placing, card, space), card);
      else if (placing.includes(card)) change(removeCard(placing, card), card);
    },
    onPointerCancel: () => {
      press.current = null;
      setDrag(null);
    },
    onDragStart: (e: { preventDefault: () => void }) => e.preventDefault(),
  });
  const held = (card: number, inSpace: boolean) =>
    drag?.card === card && inSpace === placing.includes(card)
      ? { style: { transform: `translate(${drag.x}px, ${drag.y}px)` }, "data-held": true }
      : {};
  const next = placing.indexOf(null);

  // When the proof is marked, bring the step to look at into view.
  const marked = useRef<HTMLLIElement>(null);
  useEffect(() => {
    if (looseAt !== undefined && looseAt !== null) marked.current?.scrollIntoView({ block: "nearest" });
  }, [looseAt]);

  return (
    <div className="pf-builder">
      <section className="pf-side" aria-label="Steps to choose from">
        <h2>Steps</h2>
        <ul className="pf-cards">
          {cards.map(({ says, picture }, card) => {
            const at = placing.indexOf(card);
            return (
              <li key={card}>
                <button
                  type="button"
                  ref={(el) => void (choices.current[card] = el)}
                  className={`pf-card${at >= 0 ? " placed" : ""}`}
                  aria-pressed={at >= 0}
                  aria-disabled={disabled}
                  onClick={() => click(card)}
                  {...(at < 0 ? handlers(card) : {})}
                  {...held(card, false)}
                >
                  {at < 0 && picture && <span className="pf-picture">{picture}</span>}
                  <span className="pf-says">
                    <TexText>{says}</TexText>
                  </span>
                  {at >= 0 && <span className="pf-tag">Step {at + 1}</span>}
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
            const mark = looseAt === undefined ? null : looseAt === null || space < looseAt ? "right" : null;
            const loose = looseAt === space;
            const cls = `pf-space${loose ? " loose" : mark ? " right" : ""}${drag?.over === space ? " over" : ""}${space === next && !disabled ? " next" : ""}`;
            return (
              <li key={space} className={cls} data-space={space} ref={loose ? marked : null}>
                <span className="pf-number" aria-hidden="true">
                  {space + 1}
                </span>
                {card === null ? (
                  <span className="pf-empty">{space === next ? "The next card you click goes here" : "Empty"}</span>
                ) : (
                  <button
                    type="button"
                    className="pf-card"
                    aria-disabled={disabled}
                    aria-label={`Step ${space + 1}: ${cards[card].says}${disabled ? "" : " Click to take it out."}`}
                    onClick={() => click(card, true)}
                    {...handlers(card)}
                    {...held(card, true)}
                  >
                    {cards[card].picture && <span className="pf-picture small">{cards[card].picture}</span>}
                    <span className="pf-says">
                      <TexText>{cards[card].says}</TexText>
                    </span>
                  </button>
                )}
                {mark && <span className="pf-mark" role="img" aria-label="This step follows" />}
                {loose && <p className="pf-loose">This step doesn't follow yet.</p>}
              </li>
            );
          })}
        </ol>
      </section>
      <p className="pf-status" role="status">
        {said}
      </p>
    </div>
  );
}
