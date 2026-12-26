/**
 * Every skill practice can give evidence about. Ids are stored with students' work, so never rename or reuse one.
 */
export interface Skill {
  /** What a student sees. */
  name: string;
  /** Skills worth having first. */
  needs: readonly string[];
  /**
   * Codes from Michigan's K-12 Standards for Mathematics (2010), written its way: "8.EE.7b". A skill usually shows
   * only part of a standard. Confirmed by the teacher on 2026-12-25, except where noted.
   */
  standards: readonly string[];
}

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
  // The four "order" codes are proposed, and not confirmed by the teacher yet.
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
} as const satisfies Record<string, Skill>;

export type SkillId = keyof typeof SKILLS;

/** The standards a skill gives evidence about. */
export const standardsFor = (id: SkillId): readonly string[] => SKILLS[id].standards;
