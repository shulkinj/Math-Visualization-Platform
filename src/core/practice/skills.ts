/**
 * Every skill practice can give evidence about. Ids are stored with students' work, so never rename or reuse one.
 */
export type Skill = {
  /** What a student sees. */
  name: string;
  /** Skills worth having first. */
  needs: readonly string[];
} & (
  | {
      /**
       * Codes from Michigan's K-12 Standards for Mathematics (2010), written its way: "8.EE.7b". A skill usually shows
       * only part of a standard. Confirmed by the teacher, except "construct.", which is proposed: the proof ones on 2026-12-30, the number
       * puzzles' on 2026-12-28, the order of operations ones on 2026-12-26, and the rest on 2026-12-25.
       */
      standards: readonly [string, ...string[]];
      noStandard?: never;
    }
  | {
      standards: readonly [];
      /** Why no standard fits, in words a teacher can read. */
      noStandard: string;
    }
);

export const SKILLS = {
  "ineq.flip-when-negative": {
    name: "Know when an inequality reverses",
    needs: [],
    standards: ["A-REI.3"],
  },
  "ineq.one-step": { name: "Solve one-step inequalities", needs: ["eq.one-step"], standards: ["6.EE.5", "A-REI.3"] },
  "ineq.multi-step": {
    name: "Solve inequalities with several steps",
    needs: ["ineq.one-step", "ineq.flip-when-negative"],
    standards: ["7.EE.4b", "A-REI.3"],
  },
  "ineq.special-cases": {
    name: "Spot inequalities that are never true, or always true",
    needs: ["ineq.multi-step"],
    standards: ["A-REI.3"],
  },
  "ineq.graph": {
    name: "Graph the solutions of an inequality",
    needs: [],
    standards: ["6.EE.8", "7.EE.4b"],
  },
  "ineq.stories": {
    name: "Write and use an inequality for a story",
    needs: ["ineq.multi-step"],
    standards: ["7.EE.4b", "A-CED.1", "A-CED.3"],
  },
  "ineq.explain-steps": {
    name: "Say which numbers are solutions, and find mistakes in solving",
    needs: ["ineq.one-step"],
    standards: ["6.EE.5", "6.EE.8"],
  },
  "order.operations": {
    name: "Work out +, −, × and ÷ in the agreed order",
    needs: [],
    standards: ["6.EE.2c"],
  },
  "order.parentheses": { name: "Work out parentheses first", needs: [], standards: ["5.OA.1"] },
  "order.powers": {
    name: "Know what a power belongs to",
    needs: ["order.operations"],
    standards: ["6.EE.1", "6.EE.2c"],
  },
  "order.negatives": {
    name: "Know what a negative sign belongs to",
    needs: ["order.operations"],
    standards: ["6.EE.2c"],
  },
  "frac.simplify": { name: "Simplify fractions", needs: [], standards: ["4.NF.1"] },
  "frac.add-same-size": {
    name: "Add and subtract fractions with matching pieces",
    needs: [],
    standards: ["4.NF.3"],
  },
  "frac.add-different-size": {
    name: "Add and subtract fractions with different pieces",
    needs: ["frac.add-same-size", "frac.simplify"],
    standards: ["5.NF.1"],
  },
  "frac.multiply": { name: "Multiply fractions", needs: ["frac.simplify"], standards: ["5.NF.4"] },
  "frac.divide": { name: "Divide fractions", needs: ["frac.multiply"], standards: ["6.NS.1"] },
  "eq.one-step": { name: "Solve one-step equations", needs: [], standards: ["6.EE.7", "7.EE.4a", "A-REI.3"] },
  "eq.two-step": { name: "Solve two-step equations", needs: ["eq.one-step"], standards: ["7.EE.4a", "A-REI.3"] },
  "eq.both-sides": { name: "Solve with x on both sides", needs: ["eq.two-step"], standards: ["8.EE.7b", "A-REI.3"] },
  "eq.parentheses": { name: "Solve with parentheses", needs: ["eq.two-step"], standards: ["8.EE.7b", "A-REI.3"] },
  "eq.fractions": { name: "Solve with fractions", needs: ["eq.two-step"], standards: ["8.EE.7b", "A-REI.3"] },
  "eq.special-cases": {
    name: "Spot equations with no solution, or that are always true",
    needs: ["eq.both-sides", "eq.parentheses"],
    standards: ["8.EE.7a", "A-REI.3"],
  },
  "eq.explain-steps": {
    name: "Explain solving steps and find mistakes",
    needs: ["eq.one-step"],
    standards: ["A-REI.1"],
  },
  // The number puzzles' skills.
  "facts.add-subtract": { name: "Add and subtract within 100", needs: [], standards: ["2.NBT.5"] },
  "facts.add-subtract-1000": {
    name: "Add and subtract within 1,000",
    needs: ["facts.add-subtract"],
    standards: ["2.NBT.7"],
  },
  "facts.multiply-divide": { name: "Multiply and divide within 100", needs: [], standards: ["3.OA.7"] },
  "facts.families": {
    name: "Use related facts to find a missing number",
    needs: [],
    standards: ["1.OA.4", "3.OA.6"],
  },
  "facts.equal-sign": {
    name: "Know that = means the same amount on both sides",
    needs: [],
    standards: ["1.OA.7"],
  },
  "int.add-subtract": {
    name: "Add and subtract with negative numbers",
    needs: ["facts.add-subtract"],
    standards: ["7.NS.1"],
  },
  "int.multiply-divide": {
    name: "Multiply and divide with negative numbers",
    needs: ["facts.multiply-divide"],
    standards: ["7.NS.2"],
  },
  "factors.primes": {
    name: "Find factors, and tell primes from composites",
    needs: ["facts.multiply-divide"],
    standards: ["4.OA.4"],
  },
  "factors.common": { name: "Find common factors", needs: ["factors.primes"], standards: ["6.NS.4"] },
  "measure.length": { name: "Measure lengths", needs: [], standards: ["2.MD.1"] },
  "grid.distance": { name: "Find distances on a grid", needs: [], standards: ["8.G.8"] },
  // Proof. Practice shows only part of each geometry standard: students order and check proofs, but don't write one.
  "proof.judge-claims": {
    name: "Decide if a claim is always, sometimes or never true, and back it up",
    needs: [],
    standards: [],
    noStandard:
      "It's a way of reasoning, not a topic. The closest is Mathematical Practice 3, which isn't a content standard.",
  },
  "proof.order-steps": {
    name: "Put the steps of an argument in an order that makes sense",
    needs: ["proof.judge-claims"],
    standards: [],
    noStandard:
      "It's a way of reasoning, not a topic. The closest is Mathematical Practice 3, which isn't a content standard.",
  },
  "proof.find-flaw": {
    name: "Find the step that breaks someone's argument",
    needs: ["proof.judge-claims"],
    standards: [],
    noStandard:
      "It's a way of reasoning, not a topic. The closest is Mathematical Practice 3, which isn't a content standard.",
  },
  "proof.lines": {
    name: "Prove facts about lines and angles",
    needs: ["proof.order-steps"],
    standards: ["G-CO.9"],
  },
  "proof.triangles": { name: "Prove facts about triangles", needs: ["proof.lines"], standards: ["G-CO.10"] },
  "proof.four-sides": {
    name: "Prove facts about parallelograms",
    needs: ["proof.triangles"],
    standards: ["G-CO.11"],
  },
  "construct.same-length": {
    name: "Use circles to copy a length exactly",
    needs: [],
    standards: ["G-CO.12"],
  },
  "construct.halves": {
    name: "Cut a segment or an angle exactly in half",
    needs: ["construct.same-length"],
    standards: ["G-CO.12"],
  },
  "construct.square-parallel": {
    name: "Construct right angles, matching angles and parallel lines",
    needs: ["construct.halves"],
    standards: ["G-CO.12"],
  },
  "construct.in-circle": {
    name: "Construct regular shapes inside a circle",
    needs: ["construct.halves"],
    standards: ["G-CO.13"],
  },
  "logic.search": {
    name: "Search in an organized way, and show when something can't be done",
    needs: [],
    standards: [],
    noStandard:
      "It's a way of working, not a topic. The closest are Mathematical Practices 1 and 3, which aren't content standards.",
  },
  "logic.pairs": {
    name: "Use even and odd totals to show that something can't be done",
    needs: [],
    standards: [],
    noStandard:
      "It's a way of reasoning, not a topic. The closest is Mathematical Practice 3, which isn't a content standard.",
  },
  "logic.worst-case": {
    name: "Plan for the unluckiest case, to be certain",
    needs: [],
    standards: [],
    noStandard:
      "It's a way of reasoning, not a topic. The closest is Mathematical Practice 3, which isn't a content standard.",
  },
  "logic.coloring": {
    name: "Color a board to show that it can't be covered",
    needs: [],
    standards: [],
    noStandard:
      "It's a way of reasoning, not a topic. The closest is Mathematical Practice 3, which isn't a content standard.",
  },
} as const satisfies Record<string, Skill>;

export type SkillId = keyof typeof SKILLS;

/** The standards a skill gives evidence about. Empty for a skill that has none, which says why in `noStandard`. */
export const standardsFor = (id: SkillId): readonly string[] => SKILLS[id].standards;
