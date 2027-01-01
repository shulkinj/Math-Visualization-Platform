/** What makes a board worth playing. The tests hold the whole library to this. */
import { fits, isHome, overlaps, sameCell, sizeOf, standing } from "../board";
import { bumps, isRoute, loopOf, play, track } from "../run";
import { aloneOf, periodOf, solveAlone, solveTogether, solveWithin } from "../solve";
import type { Puzzle } from "./index";

/** Everything wrong with a board. Empty for a good one. Slow, because it proves the fewest turns. */
export function problemsWith(p: Puzzle): string[] {
  const problems: string[] = [];
  const { width } = sizeOf(p);
  if (p.rows.some((r) => r.length !== width)) return ["Its rows have different lengths."];
  const spots = p.blocks.flatMap((b) => [b.start, b.goal]);
  if (spots.some((a, i) => spots.slice(i + 1).some((b) => sameCell(a, b)))) problems.push("Two starts or goals share a tile."); // prettier-ignore
  if (spots.some((c) => !fits(p, standing(c)))) problems.push("A start or a goal is over a gap.");

  p.loops.forEach(({ start, route }, i) => {
    const at = track(start, route);
    if (!at.every((b) => fits(p, b))) problems.push(`Gray block ${i + 1} rolls off the board.`);
    if (!isHome(at.at(-1)!, start)) problems.push(`Gray block ${i + 1} doesn't end where it starts.`);
    if (p.blocks.some((b) => overlaps(at[0], standing(b.start)))) problems.push(`Gray block ${i + 1} starts on a student.`); // prettier-ignore
  });
  const loops = p.loops.map((_, i) => loopOf(p, i));
  for (let t = 1; t <= periodOf(p); t++)
    if (loops.some((a, i) => loops.slice(i + 1).some((b) => bumps(a, b, t)))) problems.push(`Gray blocks bump on turn ${t}.`); // prettier-ignore
  if (problems.length) return problems;

  if (!p.answer.every((r, i) => isRoute(p, i, r))) return ["Its answer isn't something the planner allows."];
  const run = play(p, p.answer);
  if (!run.done || run.turns !== p.best) problems.push(`Its answer doesn't get everyone home in ${p.best}.`);
  const best = p.blocks.length === 1 ? solveAlone(p)?.length : solveTogether(p)?.best;
  if (best !== p.best) problems.push(`It can be done in ${best}, not ${p.best}.`);
  // Otherwise the shortest routes would do, and there'd be nothing to work out.
  if (p.best <= Math.max(...aloneOf(p))) problems.push("Everyone's shortest routes already work together.");
  if (p.blocks.length === 1) {
    if (p.loops.some((_, i) => solveAlone({ ...p, loops: p.loops.filter((_, j) => j !== i) })!.length >= p.best))
      problems.push("One of its gray blocks makes no difference.");
  } else {
    const easier = p.blocks.filter((_, i) => solveWithin({ ...p, blocks: p.blocks.filter((_, j) => j !== i) }, p.best - 1)); // prettier-ignore
    if (easier.length < p.blocks.length - 1) problems.push("Two of its blocks make no difference to the others.");
  }
  return problems;
}
