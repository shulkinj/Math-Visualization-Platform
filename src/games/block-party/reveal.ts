/** A turn's trace as an animation. Pure data: the game never waits for it, and the scene already shows how it ended. */
import { appear, bump, cue, delay, dock, fall, keys, parallel, reveal, roll as rollOver, rollAndSettle, rollBox, sequence, type Timeline, timeline, beat, hingeToward } from "../../core/engine3d"; // prettier-ignore
import { hashString } from "../../core/math";
import type { TurnStep, Trace } from "./pod";
import type { Bounce } from "./resolve";
import { arrowId, blockId, boxOf, goalId, lookOf, scoreId } from "./scene";

/** Everyone sees what was meant before seeing what happened. */
const ARROWS = 0.4;
/** Between one pass of bounces and the next, so a knock-on can be followed by eye. */
const RIPPLE = 0.22;

export interface CueData {
  slot: number;
  /** For a bump, which pass it was in. From 0. */
  wave?: number;
}
const tell = (name: string, data: CueData) => cue(name, data);

/** Tips over, hits something in a puff of sparks, and drops back. */
function bounce(step: TurnStep, seed: number, color: string): Timeline {
  const box = boxOf(step.from!);
  const { pivot } = hingeToward(box, step.roll!);
  return parallel(
    bump(blockId(step.slot), box, step.roll!, seed),
    timeline({
      effects: [{ type: "burst", t: 0.12, duration: 0.45, position: [pivot[0], 0.6, pivot[2]], color, count: 10, speed: 2.5, seed }], // prettier-ignore
    }),
  );
}

export function buildTurnTimeline(trace: Trace): Timeline {
  const { steps, waves, turn } = trace;
  const parts: Timeline[] = [];
  const rolling = steps.filter((s) => s.from && s.roll);
  if (rolling.length)
    parts.push(
      beat(
        "arrows",
        parallel(
          ...rolling.flatMap(({ slot }) => [
            reveal(arrowId(slot), 0.22),
            keys(arrowId(slot), "opacity", [
              { t: 0, value: 1 },
              { t: ARROWS, value: 1 },
              { t: ARROWS + 0.35, value: 0 },
            ]),
          ]),
        ),
      ),
    );

  const seedOf = (slot: number) => hashString(`${turn}:${slot}`);
  const go = (tl: Timeline, extra = 0) => delay(tl, ARROWS + extra);
  const outs: { fell: Timeline[]; docked: Timeline[]; spawned: Timeline[] } = { fell: [], docked: [], spawned: [] };
  const moves: Timeline[] = [];
  for (const step of steps) {
    const { slot, from, roll } = step;
    const id = blockId(slot);
    if (step.end === "spawned") outs.spawned.push(parallel(appear(id, boxOf(step.to!)), tell("spawn", { slot })));
    if (!from || !roll) continue;
    const box = boxOf(from);
    if (step.end === "moved") moves.push(rollAndSettle(id, box, roll));
    if (step.end === "fell") {
      const over = rollOver(id, box, roll, 0.28);
      moves.push(over);
      outs.fell.push(delay(fall(id, rollBox(box, roll), roll), over.duration));
    }
    if (step.end === "docked") {
      const land = rollAndSettle(id, box, roll);
      moves.push(land);
      const { edge: color } = lookOf(slot);
      outs.docked.push(delay(dock(id, rollBox(box, roll), { beacon: goalId(slot), label: scoreId(slot), color, seed: seedOf(slot) }), land.duration)); // prettier-ignore
    }
  }
  if (moves.length) parts.push(go(beat("rolls", parallel(...moves))));
  waves.forEach((wave, i) => {
    const hits = wave.map(({ slot }) => {
      const hit = bounce(
        steps.find((s) => s.slot === slot)!,
        seedOf(slot),
        lookOf(slot).edge,
      );
      return { ...hit, cues: hit.cues.map((c) => ({ ...c, data: { slot, wave: i } satisfies CueData })) };
    });
    parts.push(go(beat(i ? `ripple ${i + 1}` : "bounces", parallel(...hits)), i * RIPPLE));
  });
  if (outs.fell.length) parts.push(go(beat("falls", parallel(...outs.fell))));
  if (outs.docked.length) parts.push(go(beat("docks", parallel(...outs.docked))));
  if (outs.spawned.length) parts.push(go(beat("spawns", parallel(...outs.spawned))));
  return parts.length ? parallel(...parts) : sequence();
}

/** Who did what, in a few words each, most interesting first. `mine` puts it from that player's side. */
export function newsOf(trace: Trace, nameOf: (slot: number) => string, mine: number | null = null): string[] {
  const list = (slots: readonly number[]) => slots.map(nameOf).join(" and ");
  const bumps = new Map(trace.waves.flat().map((b) => [b.slot, b]));
  const lines: { text: string; rank: number }[] = [];
  /** Two that hit each other are one piece of news, told from your side if you're one of them. */
  const told = (b: Bounce) =>
    b.slot !== mine &&
    b.with.some((o) => bumps.get(o)?.with.includes(b.slot) && (o === mine || (o < b.slot && !b.with.includes(mine!))));
  for (const s of trace.steps) {
    const me = s.slot === mine;
    const who = nameOf(s.slot);
    const say = (rank: number, own: string, other: string) => lines.push({ text: me ? own : other, rank: me ? rank - 10 : rank }); // prettier-ignore
    const b = bumps.get(s.slot);
    if (s.how === "nudged") say(3, "Out of waits: nudged", `${who} was nudged`);
    if (s.how === "timeout") say(5, "Time ran out: used a wait", `${who} ran out of time`);
    if (s.end === "docked") say(1, `Docked +${s.points}`, `${who} docked +${s.points}`);
    else if (s.end === "fell") say(2, "Fell", `${who} fell`);
    else if (s.end === "delayed") say(4, "Your start is taken", `${who}’s start is taken`);
    else if (b && !told(b) && (me || s.how !== "drone"))
      say(4, `Bumped by ${list(b.with)}`, `${who} bumped ${list(b.with)}`);
  }
  return lines.sort((a, b) => a.rank - b.rank).map((l) => l.text);
}

/** Worth a flash on the teacher's screen: a dock, a fall, or a bump that knocked on. */
export function dramaOf({ steps, waves }: Trace): "dock" | "fall" | "cascade" | null {
  if (steps.some((s) => s.end === "docked")) return "dock";
  if (steps.some((s) => s.end === "fell")) return "fall";
  return waves.length > 1 ? "cascade" : null;
}
