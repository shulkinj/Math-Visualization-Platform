import { describe, expect, it } from "vitest";
import { circles, isWhole, knownFor, proofProblem, wrongPlaces } from "../../core/proofs";
import { DOT_PROOFS } from "./dotProofs";
import { explain, whyDotFlaw, whyGeoFlaw } from "./explain";
import practice, { flawIn } from "./practice";
import { drawingOf, SHAPES, sizeOf, TURNS, type Drawing } from "./drawings";
import { FACTS } from "./facts";
import { ARGUABLE, FLAWS, GEO_FLAW_KINDS } from "./flaws";
import { flawInReason, GEO_ORDERS, GEO_REASONS, levelOf } from "./geoExamples";
import {
  asksWhy,
  extraCards,
  forReview,
  GEO_PROOFS,
  inLetters,
  LETTERS,
  partsIn,
  reasonsFor5,
  twinOf,
} from "./geoProofs";

const permutations = (list: string[]): string[][] =>
  list.length < 2 ? [list] : list.flatMap((x) => permutations(list.filter((y) => y !== x)).map((p) => [x, ...p]));
const poses = SHAPES.flatMap((shape) =>
  TURNS.flatMap((turn) => [true, false].map((flip) => ({ shape, turn: turn as number, flip }))),
);

/** What a side of an equation comes to in the drawing: "[a] + [b]", "90°" or "[AB]". */
function valueOf(drawing: Drawing, text: string): number {
  return text.split(" + ").reduce((sum, term) => {
    const degrees = /^(\d+)°$/.exec(term);
    if (degrees) return sum + Number(degrees[1]);
    const [part] = partsIn(term);
    if (!part || `[${part}]` !== term) throw new Error(`can't read ${term}`);
    if (/^[a-z]$/.test(part)) return sum + sizeOf(drawing, part);
    const [p, q] = [...part].map((n) => drawing.points[n]);
    // Far from any angle's size, so a side is never mistaken for one.
    return sum + 1000 * Math.hypot(p[0] - q[0], p[1] - q[1]);
  }, 0);
}
/** Whether every equation in some words is true in the drawing, or null if there are none. */
function trueIn(drawing: Drawing, says: string): boolean | null {
  const equations = says.split(" and ").filter((e) => e.includes(" = "));
  if (!equations.length) return null;
  return equations.every((e) => {
    const [left, right] = e
      .replace(/^Draw .* so that /, "")
      .split(" = ")
      .map((side) => valueOf(drawing, side));
    return Math.abs(left - right) < 1e-6;
  });
}

describe("what went wrong", () => {
  it("is explained for every mistake, in words that fit it", () => {
    for (const proof of GEO_PROOFS) {
      const whys = proof.flaws.map((f) => whyGeoFlaw(proof, f));
      for (const [i, why] of whys.entries()) {
        expect(why, `${proof.id}: ${proof.flaws[i].because}`).toMatch(/^[A-Z\d].*\.$/);
        expect(why).not.toContain("$");
      }
    }
    for (const { id, flaws } of DOT_PROOFS)
      for (const f of flaws) expect(whyDotFlaw(id, f.id, f.kind), `${id} ${f.id}`).toMatch(/^[A-Z\d].*\.$/);
  });
  it("leaves every other step standing", () => {
    for (const proof of GEO_PROOFS) {
      // A reviewed proof's bad step still says what the step it replaces says, so later steps have what they need.
      for (const f of forReview(proof)) expect(f.says).toBe(proof.steps.find((s) => s.id === f.insteadOf)!.says);
      for (const f of proof.flaws) expect(forReview(proof).map((x) => x.id)).toContain(twinOf(proof, f.id));
    }
    for (const { steps, flaws, gaps } of [...GEO_PROOFS, ...DOT_PROOFS])
      for (const gap of gaps) {
        const lines = steps.map((s) => s.id).filter((s) => s !== gap);
        expect(wrongPlaces({ id: "", goal: "", steps, flaws }, lines)).toHaveLength(1);
      }
    // Only two proofs have no step worth leaving out.
    expect([...GEO_PROOFS, ...DOT_PROOFS].filter((p) => !p.gaps.length).map((p) => p.id)).toEqual([
      "both-square",
      "odd-even",
    ]);
  });
  it("is explained in the problem's own letters, at every level", () => {
    const kinds = new Set<string>();
    for (const level of [1, 2, 3, 4, 5])
      for (let seed = 0; seed < 200; seed++)
        for (const p of practice.generate({ seed, level, mode: "spot", count: 6 })) {
          if (p.kind !== "argue" && p.kind !== "critique" && p.kind !== "review") throw new Error("the wrong kind");
          const { why, fix } = explain(p);
          kinds.add(flawIn(p).reason);
          for (const words of [why, fix]) {
            expect(words.length).toBeGreaterThan(15);
            expect(words).not.toMatch(/[[\]$]|undefined|NaN/);
          }
        }
    expect([...kinds].sort()).toEqual(Object.keys(FLAWS).sort());
  });
});

describe("geometry proofs", () => {
  it("has seven for each level, and never goes in circles", () => {
    for (const level of [3, 4, 5]) expect(GEO_PROOFS.filter((p) => p.level === level)).toHaveLength(7);
    for (const p of GEO_PROOFS) expect(levelOf(p.id)).toBe(p.level);
    expect(circles(FACTS, GEO_PROOFS)).toEqual([]);
    // Facts come in the order they're proved.
    const proved = FACTS.map((f) => f.id).filter((id) => GEO_PROOFS.some((p) => p.proves === id));
    expect(proved).toEqual(GEO_PROOFS.map((p) => p.proves));
  });

  it.each(GEO_PROOFS)("$id accepts every logical order, and no other", (proof) => {
    expect(proofProblem(proof)).toBeNull();
    const right = permutations(proof.steps.map((s) => s.id)).filter((o) => isWhole(proof.steps, o));
    expect(right.map((o) => o.join(" ")).sort()).toEqual([...GEO_ORDERS[proof.id]].sort());
  });

  it.each(GEO_PROOFS)("$id says only what's true in its figure, however it's drawn", ({ id, steps, target, told }) => {
    for (const pose of poses) {
      const drawing = drawingOf(id, pose);
      for (const s of steps) expect(trueIn(drawing, s.says), `${s.says}, ${JSON.stringify(pose)}`).not.toBe(false);
      for (const text of [target, told.replace(/^.*(has|have) /, "").replace(/\.$/, "")])
        if (/^\[\w+\][^,]* = [^,]*$/.test(text)) expect(trueIn(drawing, text), text).toBe(true);
    }
  });
  it.each(GEO_PROOFS)("$id draws every letter it mentions, and lines it calls parallel", (proof) => {
    const { points, angles, lines } = drawingOf(proof.id, poses[0]);
    for (const { says, because } of [...proof.steps, ...proof.flaws, { says: proof.told, because: proof.target }])
      for (const part of [...partsIn(says), ...partsIn(because)])
        if (/^[a-z]$/.test(part)) expect(angles, part).toHaveProperty(part);
        else for (const n of part) expect(points, part).toHaveProperty(n);
    // Marked sides are equal, and marked lines go the same way.
    for (const pose of poses) {
      const drawing = drawingOf(proof.id, pose);
      for (const key of ["arrows", "ticks"] as const)
        for (const n of [1, 2]) {
          const marked = lines.filter((l) => l[key] === n).map((l) => l.ends.map((e) => drawing.points[e]));
          const measure = ([p, q]: (typeof marked)[0]) =>
            key === "ticks"
              ? Math.hypot(p[0] - q[0], p[1] - q[1])
              : ((Math.atan2(q[1] - p[1], q[0] - p[0]) + 2 * Math.PI) * 1000) % (Math.PI * 1000);
          for (const m of marked) expect(measure(m)).toBeCloseTo(measure(marked[0]), 5);
          expect(marked.length).not.toBe(1);
        }
      for (const letter of drawing.square ?? []) expect(sizeOf(drawing, letter)).toBeCloseTo(90);
      for (const letter of Object.keys(angles)) expect(sizeOf(drawing, letter)).toBeGreaterThan(18);
    }
  });

  it.each(GEO_PROOFS)("$id has bad steps that really are bad", ({ id, steps, flaws }) => {
    for (const f of flaws) {
      expect(flawInReason(id, f.because), f.because).toBe(f.kind);
      expect(GEO_FLAW_KINDS).toContain(f.kind);
      // Two false choices are left to go with it.
      expect(GEO_FLAW_KINDS.filter((k) => k !== f.kind && !ARGUABLE[f.kind].includes(k)).length).toBeGreaterThan(1);
      const same = steps.find((s) => s.id === f.insteadOf)!;
      expect(f.because).not.toBe(same.because);
      for (const pose of poses) {
        const said = trueIn(drawingOf(id, pose), f.says);
        if (f.bare) expect(said, f.says).toBe(false);
        else expect(said, f.says).not.toBe(false);
      }
    }
    // No right step looks like a bad one.
    for (const s of steps)
      expect(["untrue", "unfit", "examples"], s.because).not.toContain(flawInReason(id, s.because));
    expect(new Set(flaws.map((f) => f.insteadOf)).size).toBeGreaterThan(1);
  });

  it("has a card that doesn't belong from level 4, and reasons to choose at level 5", () => {
    for (const proof of GEO_PROOFS) {
      const extra = extraCards(proof);
      expect(extra.length > 0, proof.id).toBe(proof.level > 3);
      expect(extra.every((x) => x.kind !== "unfit")).toBe(true);
      const asked = proof.steps.filter((s) => asksWhy(proof, s.id));
      if (proof.level < 5) expect(asked).toEqual([]);
      else {
        expect(extra.every((x) => x.bare)).toBe(true);
        expect(Object.fromEntries(asked.map((s) => [s.id, s.uses![0]]))).toEqual(GEO_REASONS[proof.id]);
        const bank = reasonsFor5(proof);
        expect(bank).toContain(proof.proves);
        expect(bank.length).toBeGreaterThanOrEqual(4);
      }
    }
  });
  it("shows students only facts that are known by then", () => {
    for (const proof of GEO_PROOFS) {
      const known = knownFor(FACTS, proof).map((f) => f.id);
      expect(known.length).toBeGreaterThan(0);
      expect(known).not.toContain(proof.proves);
    }
  });

  it("changes every letter, and never uses one for both a point and an angle", () => {
    for (const [points, angles] of Object.entries(LETTERS)) {
      expect(new Set([...points.toLowerCase(), ...angles]).size).toBe(points.length + angles.length);
      expect(inLetters("[AB] + [f] is [ABCDE]", points)).toBe(`${points.slice(0, 2)} + ${angles[5]} is ${points}`);
      for (const p of GEO_PROOFS)
        for (const s of [...p.steps, ...p.flaws])
          expect(inLetters(`${s.says} ${s.because}`, points)).not.toMatch(/[[\]]/);
    }
  });
});
