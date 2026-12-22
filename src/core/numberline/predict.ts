import { pick, streamFor } from "./prng";
import { relation, transform, type Op } from "./transform";

export type Answer = "same" | "flip" | "equal";
export type PredictKind = "positive" | "mixed";

export interface Setting {
  a: number;
  b: number;
  op: Op;
  k: number;
}
export interface PredictItem extends Setting {
  answer: Answer;
}

/** What happens to the symbol between a and b. Null when the operation can't be done (dividing by 0). */
export function answerFor({ a, b, op, k }: Setting): Answer | null {
  const x = transform(op, k, a);
  const y = transform(op, k, b);
  if (x === undefined || y === undefined) return null;
  const after = relation(x, y);
  if (after === "=") return "equal";
  return after === relation(a, b) ? "same" : "flip";
}

const POSITIVE = [0.5, 1.5, 2, 3];
const NEGATIVE = [-0.5, -1, -1.5, -2, -3];
/** -4, -3.5, … 4 */
const VALUES = Array.from({ length: 17 }, (_, i) => (i - 8) / 2);

/**
 * `n` questions, always the same for the same seed.
 * "mixed" always includes both outcomes once there are at least two items.
 */
export function makePredictItems(seed: number, kind: PredictKind, n: number): PredictItem[] {
  const rand = streamFor(`predict-${kind}`, seed);
  const settings: Setting[] = Array.from({ length: n }, () => {
    const a = pick(rand, VALUES);
    const b = pick(
      rand,
      VALUES.filter((v) => v !== a),
    );
    const op: Op = rand() < 0.5 ? "multiply" : "divide";
    // Reversing is a little more common in "mixed": it's the case worth practising.
    const k = pick(rand, kind === "mixed" && rand() < 0.55 ? NEGATIVE : POSITIVE);
    return { a, b, op, k };
  });
  if (kind === "mixed" && n > 1 && settings.every((s) => s.k > 0 === settings[0].k > 0)) {
    const odd = settings[Math.floor(rand() * n)];
    odd.k = pick(rand, odd.k > 0 ? NEGATIVE : POSITIVE);
  }
  return settings.map((s) => ({ ...s, answer: answerFor(s)! }));
}
