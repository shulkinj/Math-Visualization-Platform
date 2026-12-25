import { pick } from "../math/random";

/** "+ 5", "- 3", or nothing for 0. */
export const plus = (n: number) => (n === 0 ? "" : ` ${n < 0 ? "-" : "+"} ${Math.abs(n)}`);
export const times = (m: number, body = "x") => (m === 1 ? body : m === -1 ? `-${body}` : `${m}${body}`);

export type Shape =
  | "add"
  | "times"
  | "over"
  | "times-add"
  | "like"
  | "minus-times"
  | "over-add"
  | "both"
  | "group"
  | "group-both"
  | "group-over"
  | "group-over-both"
  | "part-of-x"
  | "none"
  | "all"
  | "ordinary";

/** Both sides of an equation of this shape, with a whole number for its solution when it has one. */
export function buildSides(rand: () => number, shape: Shape): [string, string] | null {
  const whole = (lo: number, hi: number) => lo + Math.floor(rand() * (hi - lo + 1));
  const nonzero = (size: number) => whole(1, size) * (rand() < 0.5 ? -1 : 1);
  const x = nonzero(10);
  const b = nonzero(9);
  const a = whole(2, 9);
  switch (shape) {
    case "add":
      return [`x${plus(b)}`, `${x + b}`];
    case "times": {
      const m = rand() < 0.3 ? -a : a;
      return [times(m), `${m * x}`];
    }
    case "over":
      return [`x/${a}`, `${x}`]; // x here is the right side, so the solution is a·x
    case "times-add":
      return [`${times(a)}${plus(b)}`, `${a * x + b}`];
    case "like": {
      const d = nonzero(8);
      const m = a + d;
      return m < 2 ? null : [`${times(a)} ${d < 0 ? "-" : "+"} ${times(Math.abs(d))}`, `${m * x}`];
    }
    case "minus-times":
      return [`${Math.abs(b)} - ${times(a)}`, `${Math.abs(b) - a * x}`];
    case "over-add":
      return [`x/${a}${plus(b)}`, `${x + b}`];
    case "both": {
      const d = nonzero(8);
      return a === d ? null : [`${times(a)}${plus(b)}`, `${times(d)}${plus(a * x + b - d * x)}`];
    }
    case "group": {
      const g = whole(2, 6) * (rand() < 0.25 ? -1 : 1);
      return x + b === 0 ? null : [times(g, `(x${plus(b)})`), `${g * (x + b)}`];
    }
    case "group-both": {
      const d = nonzero(6);
      const g = whole(2, 5);
      return g === d ? null : [times(g, `(x${plus(b)})`), `${times(d)}${plus(g * (x + b) - d * x)}`];
    }
    case "group-over": {
      const n = whole(2, 6);
      return [`(x${plus(b)})/${n}`, `${x}`];
    }
    case "group-over-both": {
      const n = whole(2, 5);
      return (x + b) % n === 0 ? [`(x${plus(b)})/${n}`, `x${plus((x + b) / n - x)}`] : null;
    }
    case "part-of-x": {
      const [p, q] = pick(rand, [
        [2, 3],
        [3, 4],
        [2, 5],
        [3, 5],
        [3, 2],
      ]);
      return x % q === 0 ? [`${p}x/${q}${plus(b)}`, `${(p * x) / q + b}`] : null;
    }
    case "none":
    case "all": {
      const g = whole(2, 6);
      const off = shape === "all" ? 0 : nonzero(6);
      return [times(g, `(x${plus(b)})`), `${times(g)}${plus(g * b + off)}`];
    }
    case "ordinary": {
      const g = whole(2, 6);
      const d = whole(2, 6);
      return g === d ? null : [times(g, `(x${plus(b)})`), `${times(d)}${plus(g * (x + b) - d * x)}`];
    }
  }
}
