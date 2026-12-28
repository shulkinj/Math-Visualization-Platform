import { colorOf, colorsIn, LIGHT, type Errands } from "./logic";
import { S } from "./strings";

/** Why the colors don't work: the color each landing needs, in order, against the circles there are. */
export function Turns({ puzzle }: { puzzle: Errands }) {
  const n = puzzle.circles.length;
  const [light, dark] = colorsIn(puzzle);
  const startsLight = colorOf(puzzle.size, puzzle.knight) === LIGHT;
  const left = { light, dark };
  const landings = Array.from({ length: n }, (_, i) => {
    const color = (i % 2 === 1) === startsLight ? "light" : "dark";
    return { color, missing: left[color]-- <= 0 };
  });
  const spare = (["light", "dark"] as const).flatMap((c) => Array<typeof c>(Math.max(0, left[c])).fill(c));
  return (
    <div className="kn-turns" role="img" aria-label={S.turns.picture(n, light, dark)}>
      {landings.map(({ color, missing }, i) => (
        <span key={i} className={`kn-turn ${color}${missing ? " missing" : ""}`}>
          <span>{i + 1}</span>
        </span>
      ))}
      <span className="kn-spare">
        {spare.map((color, i) => (
          <span key={i} className={`kn-turn ${color}`}>
            <span />
          </span>
        ))}
        {S.turns.left}
      </span>
    </div>
  );
}
