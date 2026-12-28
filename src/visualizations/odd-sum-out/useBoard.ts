import { useEffect, useState } from "react";
import { EMPTY, isFull, isTrue, solve, type Draft, type Fact, type Sums } from "./logic";

/**
 * What a group is doing. Its numbers are open to click, then they join up as a fact, and then it's done and only the
 * answer is left. While exploring, a fact that isn't true is "off": it shows what the numbers really make, then opens.
 */
export type Phase = "open" | "joining" | "off" | "done";

const JOINING_MS = 1500;
const OFF_MS = 2000;

/** A click on a number: the answer first, then the two that make it. Clicking the answer again takes it all back. */
export function clickNumber(draft: Draft, place: number): Draft {
  const [made, a] = draft;
  if (made === null) return [place, null, null];
  if (made === place) return EMPTY;
  return a === null ? [made, place, null] : [made, a, place];
}

interface Options {
  /** Says at once when a fact isn't true, and doesn't keep it. Practice waits until everything is sent. */
  exploring?: boolean;
  /** Starts with the first four already found, and shows them simplify. */
  solved?: boolean;
  onChange?: (group: number) => void;
}

/** The facts found so far and what each group is doing: the groups, and the last one if there are four. */
export function useBoard({ groups, times }: Sums, { exploring = false, solved = false, onChange }: Options = {}) {
  const count = groups.length === 1 ? 1 : groups.length + 1;
  const last = groups.length === 1 ? -1 : groups.length;
  const blank = () => Array.from({ length: count }, () => EMPTY);
  const [facts, setFacts] = useState<Draft[]>(() =>
    solved ? [...solve({ groups, times })[0].slice(0, last), EMPTY] : blank(),
  );
  const [phases, setPhases] = useState<Phase[]>(() => facts.map((f) => (isFull(f) ? "joining" : "open")));

  const numbersIn = (g: number, from: readonly Draft[] = facts) =>
    g === last ? groups.map((n, i) => n[from[i][0] ?? 0]) : groups[g];

  useEffect(() => {
    const timers = phases.flatMap((phase, g) => {
      if (phase !== "joining" && phase !== "off") return [];
      return setTimeout(
        () => {
          setPhases((all) => all.map((p, i) => (i !== g ? p : phase === "off" ? "open" : "done")));
          // The answer they chose stays, for another try at what makes it.
          if (phase === "off") setFacts((all) => all.map((f, i) => (i === g ? [f[0], null, null] : f)));
        },
        phase === "off" ? OFF_MS : JOINING_MS,
      );
    });
    return () => timers.forEach(clearTimeout);
  }, [phases]);

  const put = (g: number, to: Draft) => {
    const next = facts.map((f, i) => (i === g ? to : f));
    const off = exploring && isFull(to) && !isTrue(numbersIn(g, next), to, times && g !== last);
    const phase: Phase = !isFull(to) ? "open" : off ? "off" : "joining";
    // The last group is made of the others' answers, so it starts again when one of them is opened.
    const reset = g !== last && last >= 0 && !isFull(to);
    if (reset) next[last] = EMPTY;
    setFacts(next);
    if (phases[g] !== phase || reset)
      setPhases(phases.map((p, i) => (i === g ? phase : i === last && reset ? "open" : p)));
    onChange?.(g);
  };

  const gathered = last >= 0 && phases.slice(0, last).every((p) => p === "done");
  return {
    facts,
    phases,
    numbersIn,
    /** All four are done, so their answers have come together. */
    gathered,
    /** All four are filled in and about to come together, so a click meant for the last group would open one of these. */
    gathering: last >= 0 && !gathered && facts.slice(0, last).every(isFull),
    click: (g: number, place: number) => phases[g] === "open" && put(g, clickNumber(facts[g], place)),
    open: (g: number) => put(g, EMPTY),
    restart: () => {
      setFacts(blank());
      setPhases(blank().map(() => "open"));
    },
    isRight: (g: number) => isFull(facts[g]) && isTrue(numbersIn(g), facts[g] as Fact, times && g !== last),
  };
}
export type BoardState = ReturnType<typeof useBoard>;
