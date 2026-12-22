import { pick, shuffle, streamFor } from "./prng";
import { EPS } from "./transform";

export type MachineKind = "slide" | "stretch" | "spin";

/** A hidden rule y = k·x + c. Never show k or c to students while they're guessing. */
export interface Machine {
  kind: MachineKind;
  k: number;
  c: number;
}
/** One question asked of a machine: [input, output]. */
export type Probe = readonly [x: number, y: number];

/** Two different inputs are always enough to tell the kinds apart. */
export const PAR_PROBES = 2;

const range = (lo: number, hi: number) => Array.from({ length: hi - lo + 1 }, (_, i) => lo + i);

export const runMachine = (m: Machine, x: number) => m.k * x + m.c + 0; // + 0 turns -0 into 0

/** One machine of each kind, in an order that depends on the seed. */
export function makeMachines(seed: number): Machine[] {
  const rand = streamFor("machines", seed);
  return shuffle(rand, [
    {
      kind: "slide",
      k: 1,
      c: pick(
        rand,
        range(-5, 5).filter((c) => c !== 0),
      ),
    },
    { kind: "stretch", k: pick(rand, [0.5, 2, 3]), c: pick(rand, range(-3, 3)) },
    { kind: "spin", k: pick(rand, [-0.5, -1, -2, -3]), c: pick(rand, range(-3, 3)) },
  ]);
}

/** The kind of machine behind two probes with different inputs. */
export function classify([p, q]: readonly [Probe, Probe]): MachineKind {
  if (Math.abs(p[0] - q[0]) < EPS) throw new Error("classify needs two different inputs");
  const slope = (q[1] - p[1]) / (q[0] - p[0]);
  if (slope < 0) return "spin";
  return Math.abs(slope - 1) < EPS ? "slide" : "stretch";
}
