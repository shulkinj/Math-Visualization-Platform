/** The optional bonus: write your line's equation yourself before the game shows it. Wrong answers cost nothing. */
import { describesLine, isLineCoefficients, type Direction, type LineCoefficients } from "../../core/math";
import type { Point } from "./board";

export const EQUATION_BONUS = 1;
/** The teacher's button to end the briefing for everyone, sent as a "choose" command. */
export const SKIP_BRIEFING = { skipBriefing: true };
export const skipsBriefing = (choice: unknown): boolean =>
  (choice as { skipBriefing?: unknown } | null)?.skipBriefing === true;

/** With a timer on, the briefing moves on by itself after this long. */
export const BRIEF_MS = 240_000;

/** A line with the student's equation for it, if they wrote one. Only the numbers are sent, never what they typed. */
export interface WrittenLine extends Direction {
  eq?: LineCoefficients;
}

/** The right answer, for bots. */
export const coefficientsOf = ([x, y]: Point, { rise, run }: Direction): LineCoefficients => [
  rise,
  -run + 0,
  run * y - rise * x + 0,
];

export const wroteIt = (base: Point, line: WrittenLine): boolean => !!line.eq && describesLine(line.eq, base, line);

/** The equation part of a message from a student's browser. Anything odd is dropped. */
export const readEq = (raw: unknown): { eq?: LineCoefficients } => (isLineCoefficients(raw) ? { eq: raw } : {});
