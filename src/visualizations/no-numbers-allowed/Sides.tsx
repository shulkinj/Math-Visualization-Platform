import type { Construction } from "../../components/constructions";
import { gap, namesFor } from "../../core/constructions";
import { S } from "./strings";
import { placeOf, REACH } from "./tasks";

/** The three sides of the triangle on the first two points and a corner. */
export function sidesOf({ start, steps, figure }: Construction, corner: number) {
  const { letter } = namesFor(start, steps);
  return [
    [0, 1],
    [0, corner],
    [1, corner],
  ].map(([a, b]) => {
    const [p, q] = [placeOf(figure, a), placeOf(figure, b)];
    return { name: `${letter(a)}${letter(b)}`, long: p && q ? gap(p, q) : 0 };
  });
}

/** The three sides laid flat, one under another, so they can be compared without a number. */
export function Sides({ construction, corner }: { construction: Construction; corner: number }) {
  return (
    <figure className="nna-sides" aria-label={S.sides}>
      {sidesOf(construction, corner).map(({ name, long }) => (
        <div key={name}>
          <span>{name}</span>
          <i style={{ width: `${Math.min(100, (long / (2 * REACH)) * 100)}%` }} />
        </div>
      ))}
    </figure>
  );
}
