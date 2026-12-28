import { useState } from "react";
import { EMPTY, GROUPS, LAST, solve, type Draft, type Sums } from "./logic";

const NONE: Draft[] = Array.from({ length: GROUPS + 1 }, () => EMPTY);

/** Changes one group's fact. The last group starts again if it used a number that has now changed. */
function change(facts: readonly Draft[], g: number, to: Draft): Draft[] {
  const next = facts.map((f, i) => (i === g ? to : f));
  if (g !== LAST && to[0] !== facts[g][0] && facts[LAST].includes(g)) next[LAST] = EMPTY;
  return next;
}

/** A click on a number fills the next empty box: the answer, then the two that make it. A full group starts again. */
export function clickNumber(draft: Draft, place: number): Draft {
  if (!draft.includes(null)) return [place, null, null];
  if (draft[0] === place) return [null, draft[1], draft[2]];
  const [made, a, b] = draft;
  // It can't be both the answer and one of its parts.
  if (made === null) return [place, a === place ? null : a, b === place ? null : b];
  return a === null ? [made, place, b] : [made, a, place];
}

/** What's been filled in so far, for a whole puzzle. `onChange` says which group was changed. `done` fills in the first four. */
export function useFacts(onChange?: (group: number) => void, done?: Sums) {
  const [facts, setFacts] = useState<Draft[]>(() => (done ? [...solve(done)[0].slice(0, GROUPS), EMPTY] : NONE));
  const put = (g: number, to: Draft) => {
    setFacts(change(facts, g, to));
    onChange?.(g);
  };
  return {
    facts,
    click: (g: number, place: number) => put(g, clickNumber(facts[g], place)),
    clear: (g: number, slot: number) => put(g, facts[g].map((p, i) => (i === slot ? null : p)) as Draft),
    restart: () => setFacts(NONE),
  };
}
