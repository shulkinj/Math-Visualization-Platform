import { describe, expect, it } from "vitest";
import { describesLine, isLineCoefficients, lineText, lineThrough, parseLine } from ".";

const right = (text: string, base: [number, number], rise: number, run: number) => {
  const line = parseLine(text);
  return line !== null && describesLine(line, base, { rise, run });
};

describe("equations students type", () => {
  it.each([
    "y = 3/2 x + 10",
    "y=3/2x+10",
    "Y = 1.5X + 10",
    "y = (3/2)x + 10",
    "y = 3x/2 + 10",
    "y = 6/4 x + 20/2",
    "y = 10 + 3/2·x",
    "3/2x + 10 = y",
    "y + 2 = 3/2(x + 8)",
    "y − 7 = 3/2 (x − −2)",
    "3x - 2y = -20",
    "2y = 3x + 20",
  ])("accepts %s for slope 3/2 through (-8, -2)", (text) => expect(right(text, [-8, -2], 3, 2)).toBe(true));

  it.each(["y = 3/2 x - 10", "y = 2/3 x + 10", "y = -3/2x + 10", "y = 10", "x = -8", "y = 3/2x"])(
    "marks %s wrong",
    (text) => {
      expect(parseLine(text)).not.toBeNull();
      expect(right(text, [-8, -2], 3, 2)).toBe(false);
    },
  );

  it.each([
    "",
    "y",
    "3/2x + 10",
    "y = ",
    "y = 3/0x",
    "y = 3/x",
    "y = x*x",
    "xy = 3",
    "y = x = 3",
    "3 = 3",
    "y = y",
    "y = 2x +",
    "y = (2x",
    "y = 2x)",
    "y = 2z",
    "y = 1e9x",
    "hello",
    "y = 1 1/2 x",
    "y = 1.2.3",
    "y = 1234567x",
    "=".repeat(99),
  ])("can't read %j", (text) => expect(parseLine(text)).toBeNull());

  it("handles vertical and flat lines", () => {
    expect(right("x = -8", [-8, 3], 1, 0)).toBe(true);
    expect(right("x + 8 = 0", [-8, 3], 1, 0)).toBe(true);
    expect(right("y = -8", [-8, 3], 1, 0)).toBe(false);
    expect(right("y = 3", [-8, 3], 0, 5)).toBe(true);
    expect(right("y = 0x + 3", [-8, 3], 0, 1)).toBe(true);
  });

  it("reads back the equation we show for every slope and many bases", () => {
    for (let run = 0; run <= 6; run++)
      for (let rise = run ? -6 : 1; rise <= (run ? 6 : 1); rise++)
        for (const base of [
          [0, 0],
          [-14, 14],
          [13, -11],
          [-7, 3],
          [5, 12],
        ] as [number, number][])
          expect(right(lineText(lineThrough(base, { rise, run })), base, rise, run), `${rise}/${run} ${base}`).toBe(
            true,
          );
  });

  it("checks coefficients that arrive over the network", () => {
    expect(isLineCoefficients([1, 0, 2])).toBe(true);
    for (const bad of [null, [0, 0, 1], [1, 2], [1, 2, 0.5], ["1", 2, 3], [1, 2, 1e7], [NaN, 1, 1]])
      expect(isLineCoefficients(bad)).toBe(false);
  });
});
