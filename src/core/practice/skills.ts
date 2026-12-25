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
   * only part of a standard. Confirmed by the teacher on 2026-12-25.
   */
  standards: readonly string[];
}

export const SKILLS = {
  "ineq.flip-when-negative": {
    name: "Know when an inequality reverses",
    needs: [],
    standards: ["A-REI.3"],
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
