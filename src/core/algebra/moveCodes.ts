import { rat, type Rat } from "./rational";
import type { Equation, Kind, Side } from "./equation";
import { addToBoth, globalOptions, itemOptions, scaleBoth, type MoveResult } from "./moves";

/**
 * A move as plain data, so a student's steps can be saved and played again. Term ids are made up afresh each time an
 * equation is read, so a code points at terms by their place instead.
 */
export type MoveCode =
  | { do: "item"; side: Side; at: number; key: string; with?: number }
  | { do: "whole"; key: string }
  | { do: "add"; kind: Kind; n: number; d: number }
  | { do: "scale"; op: "mul" | "div"; n: number; d: number };

const COMBINE = "comb-";

/** The code for one of `itemOptions` or `globalOptions`. Give the item when the option belongs to one. */
export function codeOf(eq: Equation, optionKey: string, itemId: string | null): MoveCode | null {
  if (itemId === null) return { do: "whole", key: optionKey };
  for (const side of ["left", "right"] as const) {
    const at = eq[side].findIndex((i) => i.id === itemId);
    if (at < 0) continue;
    if (!optionKey.startsWith(COMBINE)) return { do: "item", side, at, key: optionKey };
    const other = eq[side].findIndex((i) => i.id === optionKey.slice(COMBINE.length));
    return other < 0 ? null : { do: "item", side, at, key: "comb", with: other };
  }
  return null;
}

export const addCode = (kind: Kind, k: Rat): MoveCode => ({ do: "add", kind, n: k.n, d: k.d });
export const scaleCode = (op: "mul" | "div", k: Rat): MoveCode => ({ do: "scale", op, n: k.n, d: k.d });

/** Plays a code on an equation, or null if that move isn't possible there. */
export function playCode(eq: Equation, code: MoveCode): MoveResult | null {
  switch (code.do) {
    case "add":
      return addToBoth(eq, code.kind, rat(code.n, code.d));
    case "scale": {
      const k = rat(code.n, code.d);
      return k.n === 0 ? null : scaleBoth(eq, code.op, k);
    }
    case "whole":
      return (
        globalOptions(eq)
          .find((o) => o.key === code.key)
          ?.run() ?? null
      );
    case "item": {
      const item = eq[code.side][code.at];
      if (!item) return null;
      const other = code.with === undefined ? undefined : eq[code.side][code.with];
      const key = code.key === "comb" ? `${COMBINE}${other?.id}` : code.key;
      return (
        itemOptions(eq, code.side, item.id)
          .find((o) => o.key === key)
          ?.run() ?? null
      );
    }
  }
}

const whole = (n: unknown): n is number => Number.isSafeInteger(n);
const place = (n: unknown): n is number => whole(n) && n >= 0 && n < 50;
const shortText = (s: unknown): s is string => typeof s === "string" && s.length <= 40;

/** Keeps only the known parts of a move someone sent, or null if it isn't one. */
export function readMoveCode(raw: unknown): MoveCode | null {
  if (typeof raw !== "object" || raw === null) return null;
  const r = raw as Record<string, unknown>;
  const { side, at, key, kind, op, n, d } = r;
  const amount = whole(n) && whole(d) && d > 0 ? { n, d } : null;
  if (r.do === "whole") return shortText(key) ? { do: "whole", key } : null;
  if (r.do === "add") return amount && (kind === "x" || kind === "c") ? { do: "add", kind, ...amount } : null;
  if (r.do === "scale") return amount && (op === "mul" || op === "div") ? { do: "scale", op, ...amount } : null;
  if (r.do !== "item" || (side !== "left" && side !== "right") || !place(at) || !shortText(key)) return null;
  if (r.with === undefined) return { do: "item", side, at, key };
  return place(r.with) ? { do: "item", side, at, key, with: r.with } : null;
}
