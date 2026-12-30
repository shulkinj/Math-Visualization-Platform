import type { Proof, ProofStep } from "./types";

/**
 * Where an order first goes wrong, or null if every step follows from the ones before it. A step that isn't one of the
 * proof's own never follows. This tests each step's needs, so every logical order is right, not only the written one.
 */
export function firstLoose(steps: readonly ProofStep[], order: readonly string[]): number | null {
  const placed = new Set<string>();
  for (const [i, id] of order.entries()) {
    const step = steps.find((s) => s.id === id);
    if (!step || placed.has(id) || !step.needs.every((n) => placed.has(n))) return i;
    placed.add(id);
  }
  return null;
}

/** Whether an order is a whole proof: nothing loose, and nothing left out. */
export const isWhole = (steps: readonly ProofStep[], order: readonly string[]) =>
  order.length === steps.length && firstLoose(steps, order) === null;

/**
 * The places where a classmate's proof goes wrong. Each flaw is granted once it's found, so the steps after it aren't
 * blamed for resting on it.
 */
export function wrongPlaces({ steps, flaws }: Proof, lines: readonly string[]): number[] {
  const placed = new Set<string>();
  const wrong: number[] = [];
  lines.forEach((id, i) => {
    const flaw = flaws.find((f) => f.id === id);
    const step = steps.find((s) => s.id === (flaw?.insteadOf ?? id));
    if (flaw || !step || placed.has(step.id) || !step.needs.every((n) => placed.has(n))) wrong.push(i);
    if (step) placed.add(step.id);
  });
  return wrong;
}

/** One logical order, by chance: at each place, any step whose needs are met. */
export function someOrder(rand: () => number, steps: readonly ProofStep[]): string[] {
  const order: string[] = [];
  while (order.length < steps.length) {
    const ready = steps.filter((s) => !order.includes(s.id) && s.needs.every((n) => order.includes(n)));
    if (!ready.length) throw new Error("These steps need each other");
    order.push(ready[Math.floor(rand() * ready.length)].id);
  }
  return order;
}
