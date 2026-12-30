import type { Fact } from "../../core/proofs";

/*
 * What geometry proofs may use, in the order it's known. First come the facts taken for granted, and then each fact as
 * it's proved, so no proof can go in a circle. `logic.test.ts` checks that every proof keeps to this order.
 */

const TAKEN = [
  ["straight", "Angles that make a straight line add to 180°"],
  ["places", "Parallel lines make equal angles in matching places"],
  ["places-back", "Lines are parallel if their angles in matching places are equal"],
  ["sas", "Two sides and the angle between them match (SAS)"],
  ["asa", "Two angles and the side between them match (ASA)"],
  ["sss", "All three sides match (SSS)"],
  ["parts", "Matching parts of congruent triangles are equal"],
] as const;

const PROVED = [
  // Level 3
  ["opposite", "Opposite angles are equal"],
  ["alternate", "Alternate angles between parallel lines are equal"],
  ["alternate-back", "Lines are parallel if their alternate angles are equal"],
  ["same-side", "Same-side angles between parallel lines add to 180°"],
  ["halves", "If two angles make a straight line, the lines that cut them in half meet at 90°"],
  ["both-square", "Two lines that make 90° angles with the same line are parallel"],
  ["on-bisector", "If a line cuts a side in half at 90°, every point on it is the same distance from both ends"],
  // Level 4
  ["triangle", "A triangle's angles add to 180°"],
  ["outside", "A triangle's outside angle equals the two far angles added together"],
  ["third", "If two triangles have two equal angles, their third angles are equal too"],
  ["same-sides", "Equal sides of a triangle have equal angles across from them"],
  ["same-angles", "Equal angles of a triangle have equal sides across from them"],
  ["right-two", "The two smaller angles of a right triangle add to 90°"],
  ["sixty", "If a triangle's sides are all equal, its angles are all 60°"],
  // Level 5
  ["sides", "Opposite sides of a parallelogram are equal"],
  ["corners", "Opposite corners of a parallelogram are equal"],
  ["diagonals", "A parallelogram's diagonals cut each other in half"],
  ["test-sides", "A four-sided shape is a parallelogram if its opposite sides are equal"],
  ["test-pair", "A four-sided shape is a parallelogram if two opposite sides are equal and parallel"],
  ["rectangle", "A rectangle's diagonals are equal"],
  ["rhombus", "If a parallelogram's sides are all equal, its diagonals meet at 90°"],
] as const;

export type FactId = (typeof TAKEN)[number][0] | (typeof PROVED)[number][0];

export const FACTS: readonly (Fact & { id: FactId })[] = [...TAKEN, ...PROVED].map(([id, says]) => ({ id, says }));
export const factSays = (id: FactId): string => FACTS.find((f) => f.id === id)!.says;
export const isFact = (x: unknown): x is FactId => FACTS.some((f) => f.id === x);
