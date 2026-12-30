import { firstLoose } from "./order";
import type { Fact, Proof } from "./types";

/** What's wrong with how a proof is written, or null if it's fine. For an activity's tests. */
export function proofProblem({ goal, steps, flaws }: Proof): string | null {
  if (!goal || steps.length < 2) return "needs a goal and at least two steps";
  const ids = [...steps, ...flaws].map((s) => s.id);
  if (new Set(ids).size !== ids.length) return "uses an id twice";
  if ([...steps, ...flaws].some((s) => !s.says)) return "has a step without words";
  const loose = firstLoose(
    steps,
    steps.map((s) => s.id),
  );
  if (loose !== null) return `${steps[loose].id} comes before something it needs`;
  // Working back from the end, a step nobody needs could be left out, and then no order would show it matters.
  const needed = new Set([steps.at(-1)!.id]);
  for (const s of [...steps].reverse()) if (needed.has(s.id)) s.needs.forEach((n) => needed.add(n));
  const idle = steps.find((s) => !needed.has(s.id));
  if (idle) return `nothing needs ${idle.id}`;
  const stray = flaws.find((f) => !steps.some((s) => s.id === f.insteadOf));
  return stray ? `${stray.id} stands in for a step that isn't there` : null;
}

/**
 * Where proofs go in circles, for an activity's tests. `facts` is in the order they're known: first what's taken for
 * granted, then each fact as it's proved. A proof may use only facts that come before the one it proves.
 */
export function circles(facts: readonly Fact[], proofs: readonly Proof[]): string[] {
  const place = new Map(facts.map((f, i) => [f.id, i]));
  return proofs.flatMap(({ id, proves, steps }) => {
    const own = proves === undefined ? facts.length : place.get(proves);
    if (own === undefined) return [`${id} proves ${proves}, which isn't on the list`];
    return steps.flatMap(({ uses = [] }) =>
      uses.flatMap((u) => {
        const at = place.get(u);
        if (at === undefined) return [`${id} uses ${u}, which isn't on the list`];
        return at < own ? [] : [`${id} uses ${u}, which comes later`];
      }),
    );
  });
}

/** What a proof uses, in the order it's known, to show students what they may use. */
export const knownFor = (facts: readonly Fact[], { steps }: Proof): Fact[] =>
  facts.filter((f) => steps.some((s) => s.uses?.includes(f.id)));
