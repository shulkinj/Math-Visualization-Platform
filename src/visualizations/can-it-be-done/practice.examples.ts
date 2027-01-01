import { definePracticeExamples } from "../../core/practice";
import type { Pair } from "./logic";
import practice, { type DoneProblem, type DoneResponse, type ReviewProblem } from "./practice";

/*
 * practice.ts tries every possibility. This uses the ideas the activity teaches, and classic methods, instead:
 * whoever needs the most goes first, dominoes are matched up color by color, and the unluckiest grab comes from a rule.
 */

const sum = (list: readonly number[]) => list.reduce((a, b) => a + b, 0);

/** Joins whoever needs the most to those who need the next most, again and again. */
function byMostNeeded(wants: readonly number[]): Pair[] | null {
  const left = wants.map((need, who) => ({ need, who }));
  const pairs: Pair[] = [];
  for (;;) {
    left.sort((a, b) => b.need - a.need);
    const [first, ...others] = left;
    if (first.need === 0) return pairs;
    for (const other of others.slice(0, first.need)) {
      if (other.need === 0) return null;
      other.need--;
      pairs.push([first.who, other.who]);
    }
    if (first.need > others.length) return null;
    first.need = 0;
  }
}

interface Shape {
  rows: number;
  cols: number;
  cut: readonly number[];
}
function sides({ rows, cols, cut }: Shape) {
  const white: number[] = [];
  const black: number[] = [];
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) if (!cut.includes(r * cols + c)) ((r + c) % 2 ? black : white).push(r * cols + c);
  return { white, black };
}

/** Gives each white square a black partner, moving earlier partners along when that helps. */
function byMatching(board: Shape): Pair[] | null {
  const { white, black } = sides(board);
  const { cols } = board;
  const partner = new Map<number, number>();
  const near = (w: number) =>
    black.filter((b) => {
      const [dr, dc] = [Math.floor(w / cols) - Math.floor(b / cols), (w % cols) - (b % cols)];
      return Math.abs(dr) + Math.abs(dc) === 1;
    });
  const seat = (w: number, seen: Set<number>): boolean =>
    near(w).some((b) => {
      if (seen.has(b)) return false;
      seen.add(b);
      const now = partner.get(b);
      if (now !== undefined && !seat(now, seen)) return false;
      partner.set(b, w);
      return true;
    });
  return white.length === black.length && white.every((w) => seat(w, new Set()))
    ? [...partner].map(([b, w]) => [w, b] as const)
    : null;
}

/** The unluckiest grab, from the rule: one fewer than you want of every color, or all of the color there's most of. */
function unlucky({ counts, goal }: Extract<DoneProblem, { kind: "grab" }>): number[] {
  if ("alike" in goal) return counts.map((n) => Math.min(n, goal.alike - 1));
  const top = counts.reduce((best, n, i) => (n > counts[best] ? i : best), 0);
  return counts.map((n, i) => (i === top ? n : 0));
}

/** The bad step, found from its words and numbers alone. */
export function badStep({ about, arg, said, lines }: ReviewProblem): { step: number; reason: string } {
  const named: Record<string, string> = { limit: "untrue", low: "untrue", once: "untrue" };
  const at = lines.findIndex((l) => l.includes("."));
  if (at >= 0) {
    const name = lines[at].split(".")[1];
    return { step: at, reason: named[name] ?? name };
  }
  const uses: Record<string, string> = {
    // Which step can't stand without the one that's missing.
    "pairs each": "even",
    "pairs even": "no",
    "pairs total": "no",
    "grab most": "add",
    "grab add": "next",
    "board pair": "same",
    "board same": "no",
    "board count": "no",
  };
  const whole: Record<string, string[]> = {
    "pairs no": ["each", "even", "total", "no"],
    "pairs count": ["total", "twice", "half"],
    "grab sure": ["plan", "most", "add", "next"],
    "board no": ["pair", "same", "count", "no"],
  };
  const gone = whole[`${about.kind} ${arg}`].find((l) => !lines.includes(l));
  if (gone) return { step: lines.indexOf(uses[`${about.kind} ${gone}`]), reason: "skipped" };
  if (about.kind === "pairs")
    return { step: lines.indexOf(said[0] === sum(about.wants) ? "half" : "total"), reason: "miscounted" };
  return { step: lines.indexOf(about.kind === "grab" ? "add" : "count"), reason: "miscounted" };
}

const answer = (p: DoneProblem): Pair[] | null =>
  p.kind === "pairs" ? byMostNeeded(p.wants) : p.kind === "board" ? byMatching(p) : null;

export default definePracticeExamples(practice, {
  solve(p): DoneResponse {
    if (p.kind === "review") return { spotted: badStep(p) as never };
    if (p.kind === "grab") {
      const grab = unlucky(p);
      return { grab, certain: sum(grab) + 1 };
    }
    const pairs = answer(p);
    return pairs ? { pairs } : { cannot: "settles" };
  },

  wrong(p): { response: DoneResponse; mistake: string | null }[] {
    if (p.kind === "review") {
      const { step, reason } = badStep(p);
      return [
        ...p.lines.flatMap((_, i) =>
          i === step ? [] : [{ response: { spotted: { step: i, reason } } as never, mistake: "picked-a-correct-step" }],
        ),
        ...p.reasons
          .filter((r) => r !== reason)
          .map((r) => ({ response: { spotted: { step, reason: r } }, mistake: "misnamed-the-mistake" })),
      ];
    }
    if (p.kind === "grab") {
      const grab = unlucky(p);
      const size = sum(grab);
      const lucky = "alike" in p.goal ? p.goal.alike : 2;
      const on = grab.findIndex((n) => n > 0);
      const spare = p.counts.findIndex((n, i) => n > grab[i]);
      return [
        { response: { grab, certain: lucky }, mistake: "planned-for-good-luck" },
        {
          response: { grab: grab.map((n, i) => (i === on ? n - 1 : n)), certain: size + 1 },
          mistake: "grab-could-be-bigger",
        },
        { response: { grab: p.counts.map((n) => n), certain: size + 1 }, mistake: "grab-already-has-it" },
        {
          response: { grab: grab.map((n, i) => (i === spare ? n + 1 : n)), certain: size + 1 },
          mistake: "grab-already-has-it",
        },
        ...(size === lucky ? [] : [{ response: { grab, certain: size }, mistake: "forgot-one-more" }]),
        { response: { grab, certain: size + 2 }, mistake: "number-doesnt-follow" },
        { response: { grab: grab.map((n) => n + 20), certain: size + 1 }, mistake: null },
        { response: { cannot: "settles" }, mistake: null },
      ];
    }
    const pairs = answer(p);
    const tried = { response: { cannot: "tried" as const }, mistake: "tried-a-lot" };
    if (!pairs)
      return [
        tried,
        {
          response: { cannot: "counted" },
          mistake: p.kind === "board" ? "counted-squares-not-colors" : "true-but-not-enough",
        },
        { response: { cannot: "true" }, mistake: "true-but-not-enough" },
        { response: { pairs: [] }, mistake: "missed-that-it-cannot-be-done" },
      ];
    const [[a, b]] = pairs;
    return [
      tried,
      ...(["settles", "counted", "true"] as const).map((cannot) => ({
        response: { cannot },
        mistake: "said-it-cannot-be-done",
      })),
      { response: { pairs: pairs.slice(1) }, mistake: "not-finished" },
      // Nobody can be joined to themselves, or twice to the same person.
      { response: { pairs: [[a, a], ...pairs.slice(1)] }, mistake: null },
      { response: { pairs: [...pairs, [b, a]] }, mistake: null },
      { response: { pairs: [[a, 60], ...pairs.slice(1)] }, mistake: null },
      { response: { grab: [1, 1, 1], certain: 4 }, mistake: null },
    ];
  },

  misfit(problem, level) {
    const p = problem.kind === "review" ? problem.about : problem;
    if (p.kind !== ({ 1: "pairs", 2: "grab", 3: "board" } as const)[level]) return "the wrong kind for its level";
    if (p.kind === "pairs") {
      const { wants } = p;
      if (wants.length < 5 || wants.length > 7 || wants.some((w) => w < 1 || w >= wants.length))
        return "the wrong size";
      if (byMostNeeded(wants)) return null;
      if (sum(wants) % 2 === 0) return "can't be done, but the total is even";
      const near = wants.flatMap((_, i) => [1, -1].map((by) => wants.map((w, j) => (i === j ? w + by : w))));
      return near.some((n) => n.every((w) => w >= 0) && byMostNeeded(n))
        ? null
        : "the odd total isn't the only problem";
    }
    if (p.kind === "grab") {
      const size = sum(unlucky(p));
      return size + 1 > sum(p.counts) ? "there aren't enough to be certain" : null;
    }
    const { white, black } = sides(p);
    if ((white.length + black.length) % 2) return "an odd number of squares";
    if (white.length === black.length && !byMatching(p)) return "can't be covered, for no reason a student could find";
    // Every square can be reached from the first.
    const all = [...white, ...black];
    const seen = [all[0]];
    for (const s of seen)
      for (const n of [s - p.cols, s + p.cols, ...(s % p.cols ? [s - 1] : []), ...((s + 1) % p.cols ? [s + 1] : [])])
        if (all.includes(n) && !seen.includes(n)) seen.push(n);
    return seen.length === all.length ? null : "in separate pieces";
  },
});
