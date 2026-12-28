import type { Line, Sign } from "./logic";

/** What each sign looks like, and what to call it aloud. */
export const SIGNS: Record<Sign, { text: string; name: string }> = {
  "+": { text: "+", name: "plus" },
  "-": { text: "−", name: "minus" },
  x: { text: "×", name: "times" },
  "/": { text: "÷", name: "divided by" },
  "=": { text: "=", name: "equals" },
};

/** A number with a real minus sign. */
export const show = (n: number) => String(n).replace("-", "−");

/** A line, or one side of it, such as "5 − (−3)". An empty circle is ○. */
export function write(numbers: readonly number[], signs: readonly (Sign | null)[] = []): string {
  return numbers
    .map((n, i) => {
      if (i === 0) return show(n);
      const sign = signs[i - 1] ?? null;
      const number = n < 0 && sign && sign !== "=" ? `(${show(n)})` : show(n);
      return `${sign ? SIGNS[sign].text : "○"} ${number}`;
    })
    .join(" ");
}

export const lineName = ({ isRow, at }: Pick<Line, "isRow" | "at">) => `${isRow ? "Row" : "Column"} ${at + 1}`;
