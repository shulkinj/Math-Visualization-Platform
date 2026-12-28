import { placesOf, type Crossing, type Filled, type Sign, type Statement } from "./logic";

/** What each sign looks like, and what to call it aloud. */
export const SIGNS: Record<Sign | "=", { text: string; name: string }> = {
  "+": { text: "+", name: "plus" },
  "-": { text: "−", name: "minus" },
  x: { text: "×", name: "times" },
  "/": { text: "÷", name: "divided by" },
  "=": { text: "=", name: "equals" },
};

/** A number with a real minus sign, or □ for an empty square. */
export const show = (n: number | null | undefined) => (n == null ? "□" : String(n).replace("-", "−"));

/** One side with a sign in it, such as "5 − (−3)". */
export const side = (left: number | null | undefined, sign: Sign, right: number | null | undefined) =>
  `${show(left)} ${SIGNS[sign].text} ${right != null && right < 0 ? `(${show(right)})` : show(right)}`;

/** A statement with what's in its squares. */
export function write(grid: Pick<Crossing, "cols">, s: Statement, filled: Filled): string {
  const [left, right, answer] = placesOf(grid, s).map((p) => filled[p]);
  const text = side(left, s.sign, right);
  return s.first ? `${show(answer)} = ${text}` : `${text} = ${show(answer)}`;
}

/** Each row and each column has only one statement. */
export const nameOf = ({ cols }: Pick<Crossing, "cols">, { at, down }: Statement) =>
  down ? `Column ${(at % cols) + 1}` : `Row ${Math.floor(at / cols) + 1}`;
