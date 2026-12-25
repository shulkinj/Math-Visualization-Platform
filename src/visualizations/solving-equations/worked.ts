import {
  bodyTex,
  abs,
  itemOptions,
  playCode,
  ratTex,
  signedTex,
  status,
  type Equation,
  type MoveCode,
} from "../../core/algebra";
import { slipsAt, type Slip } from "./slips";

/** One step of a worked solution: a real move, or a wrong one. */
export type StepCode = MoveCode | { do: "slip"; key: string };

/** A sensible next step: tidy up, open parentheses, get the x's together, then the numbers, then undo what's left. */
export function nextStep(eq: Equation, moving: "across" | "both"): MoveCode | null {
  if (status(eq).kind !== "solving") return null;
  const combine: MoveCode = { do: "whole", key: "combine" };
  if (playCode(eq, combine)) return combine;
  for (const side of ["left", "right"] as const) {
    const at = eq[side].findIndex((i) => i.type === "group");
    if (at >= 0) return { do: "item", side, at, key: "dist" };
  }
  const find = (side: "left" | "right", kind: "x" | "c") =>
    eq[side].findIndex((i) => i.type === "term" && i.kind === kind);
  const home = find("left", "x") >= 0 ? "left" : "right";
  if (home === "left" && find("right", "x") >= 0)
    return { do: "item", side: "right", at: find("right", "x"), key: moving };
  if (find(home, "c") >= 0) return { do: "item", side: home, at: find(home, "c"), key: moving };
  return { do: "item", side: home, at: find(home, "x"), key: "iso" };
}

/** What someone would say they did. It never says "both sides", because a wrong step couldn't. */
export function said(eq: Equation, code: MoveCode): string {
  if (code.do !== "item") return "Combined terms.";
  const item = eq[code.side][code.at];
  const k = item.type === "term" ? item.coef : item.factor;
  switch (code.key) {
    case "dist":
      return `Distributed the $${ratTex(k)}$.`;
    case "across":
      return `Moved $${signedTex(item)}$ to the other side.`;
    case "both": {
      const body = item.type === "term" ? `$${bodyTex(item.kind, abs(k))}$` : "";
      return k.n > 0 ? `Subtracted ${body}.` : `Added ${body}.`;
    }
    default:
      return k.d === 1
        ? `Divided by $${ratTex(k)}$.`
        : `Multiplied by $${ratTex({ n: Math.sign(k.n) * k.d, d: Math.abs(k.n) })}$.`;
  }
}

/** From here to the end, or null if it takes more than `most` steps. */
export function solveFrom(eq: Equation, moving: "across" | "both", most = 9): MoveCode[] | null {
  const steps: MoveCode[] = [];
  for (let now = eq; ;) {
    const step = nextStep(now, moving);
    if (!step) return steps;
    if (steps.length === most) return null;
    steps.push(step);
    now = playCode(now, step)!.result;
  }
}

export interface Line {
  said: string;
  result: Equation;
  slip?: Slip;
}

/** Plays every step, right or wrong, or null if one can't be played. */
export function playSteps(start: Equation, steps: StepCode[]): Line[] | null {
  const lines: Line[] = [];
  let eq = start;
  for (const step of steps) {
    if (step.do === "slip") {
      const slip = slipsAt(eq).find((s) => s.key === step.key);
      if (!slip) return null;
      lines.push({ said: slip.said, result: slip.result, slip });
    } else {
      const move = playCode(eq, step);
      if (!move) return null;
      lines.push({ said: said(eq, step), result: move.result });
    }
    eq = lines[lines.length - 1].result;
  }
  return lines;
}

/** Wrong steps that could be mistaken for this right one, or slipped in where it belongs. */
export function slipsInPlaceOf(eq: Equation, step: MoveCode): Slip[] {
  const like = step.do !== "item" ? "combine" : ({ dist: "distribute", iso: "scale" }[step.key] ?? "move");
  return slipsAt(eq).filter(
    (s) =>
      (like === "move" && s.mistake === "scaled-part-of-a-side") ||
      s.mistake === "combined-unlike-terms" ||
      (s.like === like && (step.do !== "item" || (s.side === step.side && s.at === step.at))),
  );
}

export const labelOf = (eq: Equation, code: MoveCode): string =>
  code.do === "item"
    ? itemOptions(eq, code.side, eq[code.side][code.at].id).find((o) => o.key === code.key)!.label
    : "Combine like terms";
