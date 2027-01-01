import { describe, expect, it } from "vitest";
import { shuffle, streamFor } from "../../core/math";
import { deal, mixTeams, movementOf, planPods, podAdvice, podSizes, podsFor, roundPlan, seatsOf, type PlanInput, type PodPlan, type PodRound, type PodSettings } from "./plan"; // prettier-ignore

const ids = (n: number) => Array.from({ length: n }, (_, i) => `p${String(i + 1).padStart(2, "0")}`);
const plan = (n: number, over: Partial<PlanInput> = {}) =>
  planPods({ players: ids(n), podCount: "auto", maxPodSize: 4, mode: "shuffle", level: 1, standings: [], history: [], seed: 1, ...over }); // prettier-ignore
const sizes = (p: PodPlan) => p.pods.map((x) => x.players.length);
const asRound = (p: PodPlan): PodRound => ({ pods: p.pods.map((x) => x.players), bench: p.bench });

/** Several rounds in a row, each knowing the ones before. */
function season(n: number, levels: number, over: Partial<PlanInput> = {}): PodPlan[] {
  const plans: PodPlan[] = [];
  for (let level = 1; level <= levels; level++) plans.push(plan(n, { ...over, level, history: plans.map(asRound) }));
  return plans;
}

describe("sizes", () => {
  it.each([
    [16, [4, 4, 4, 4], 0],
    [17, [4, 4, 4, 4], 1],
    [7, [4, 3], 0],
    [2, [2], 0],
    [1, [1], 0],
    [9, [3, 3, 3], 0],
    [5, [3, 2], 0],
    [30, [4, 4, 4, 4], 14],
  ])("%i players", (n, want, bench) => {
    const p = plan(n);
    expect(sizes(p)).toEqual(want);
    expect(p.bench).toHaveLength(bench);
  });

  it("never makes more than four pods, or sizes more than one apart, and seats everyone once", () => {
    for (let n = 1; n <= 45; n++)
      for (const podCount of ["auto", 1, 2, 3, 4] as const)
        for (const mode of ["shuffle", "bracket"] as const) {
          const p = plan(n, { podCount, mode, level: 2 });
          const s = sizes(p);
          expect(s.length).toBeLessThanOrEqual(podCount === "auto" ? 4 : podCount);
          expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
          expect(Math.max(...s)).toBeLessThanOrEqual(4);
          expect([...p.pods.flatMap((x) => x.players), ...p.bench].sort()).toEqual(ids(n));
        }
    expect(podsFor(0, "auto")).toBe(0);
    expect(podSizes(10, 3, 4)).toEqual([4, 3, 3]);
  });
});

describe("shuffle", () => {
  const repeats = (rounds: readonly (readonly (readonly string[])[])[]) => {
    const met = new Map<string, number>();
    for (const r of rounds)
      for (const pod of r)
        for (const a of pod) for (const b of pod) if (a < b) met.set(a + b, (met.get(a + b) ?? 0) + 1);
    return [...met.values()].reduce((sum, k) => sum + k - 1, 0);
  };

  it("makes people meet again less often than chance would", () => {
    let mixed = 0;
    let random = 0;
    for (let seed = 0; seed < 100; seed++) {
      mixed += repeats(season(16, 5, { seed }).map((p) => p.pods.map((x) => x.players)));
      const rng = streamFor("baseline", seed);
      random += repeats(Array.from({ length: 5 }, () => deal(shuffle(rng, ids(16)), [4, 4, 4, 4])));
    }
    expect(mixed).toBeLessThan(random * 0.6);
  }, 30_000);

  it("gives the same plan for the same seed, and another for another", () => {
    expect(season(13, 3)).toEqual(season(13, 3));
    expect(plan(13, { seed: 2 })).not.toEqual(plan(13));
  });
});

describe("the bench", () => {
  it.each([17, 20, 24, 30, 32])("lets nobody sit out twice in a row with %i players", (n) => {
    for (let seed = 0; seed < 20; seed++)
      for (const mode of ["shuffle", "bracket"] as const) {
        const plans = season(n, 5, { seed, mode, finals: true });
        plans.slice(1).forEach((p, i) => expect(p.bench.filter((x) => plans[i].bench.includes(x))).toEqual([]));
      }
  });

  it("takes turns even when some must repeat", () => {
    const times = new Map<string, number>();
    for (const p of season(40, 5)) for (const id of p.bench) times.set(id, (times.get(id) ?? 0) + 1);
    const counts = ids(40).map((id) => times.get(id) ?? 0);
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1);
  });

  it("puts a late joiner straight in, since they've been waiting", () => {
    const first = plan(17);
    const history = [{ ...asRound(first), bench: [...first.bench, "p18"] }];
    expect(plan(18, { level: 2, history }).bench).not.toContain("p18");
  });
});

describe("bracket", () => {
  const standings = ids(16).map((id, i) => ({ id, points: 100 - i }));

  it("starts at random, then cuts the class by points", () => {
    const first = plan(16, { mode: "bracket", standings });
    expect(first.pods.map((p) => [p.name, p.tier])).toEqual([1, 2, 3, 4].map((i) => [`Pod ${i}`, null]));
    const next = plan(16, { mode: "bracket", level: 2, standings });
    expect(next.pods.map((p) => p.name)).toEqual(["Gold", "Silver", "Bronze", "Copper"]);
    expect(next.pods.map((p) => p.players)).toEqual(deal(ids(16), [4, 4, 4, 4]));
    expect(next.pods.some((p) => p.championship)).toBe(false);
  });

  it("puts bigger tiers on top", () => {
    const p = plan(7, { mode: "bracket", level: 2, standings });
    expect(p.pods.map((x) => [x.name, x.players.length])).toEqual([["Gold", 4], ["Silver", 3]]); // prettier-ignore
  });

  it("settles ties by last round's place, then by chance", () => {
    const tied = ids(8).map((id, i) => ({ id, points: 5, lastPlace: i < 4 ? 2 : 1 }));
    expect(plan(8, { mode: "bracket", level: 2, standings: tied }).pods[0].players).toEqual(ids(8).slice(4));
    const even = ids(8).map((id) => ({ id, points: 5 }));
    const golds = Array.from({ length: 12 }, (_, seed) => plan(8, { mode: "bracket", level: 2, standings: even, seed }).pods[0].players.join()); // prettier-ignore
    expect(new Set(golds).size).toBeGreaterThan(3);
  });

  it("makes the top pod of the last round the championship", () => {
    const p = plan(16, { mode: "bracket", level: 3, finals: true, standings });
    expect(p.pods.map((x) => x.championship)).toEqual([true, false, false, false]);
    expect(plan(16, { level: 3, finals: true }).pods.some((x) => x.championship)).toBe(false);
  });

  it("starts a late joiner, with no points, at the bottom", () => {
    const p = plan(12, { mode: "bracket", level: 2, standings: standings.slice(0, 11) });
    expect(p.pods[2].players).toContain("p12");
  });

  it("knows who went up and down", () => {
    expect([movementOf(2, 1), movementOf(1, 3), movementOf(2, 2), movementOf(null, 1)]).toEqual(["up", "down", "same", null]); // prettier-ignore
  });
});

it("moves everyone one seat along each round", () => {
  expect([1, 2, 3].map((level) => seatsOf(["a", "b", "c"], 4, level))).toEqual([
    ["a", "b", "c", null],
    [null, "a", "b", "c"],
    ["c", null, "a", "b"],
  ]);
});

describe("what the setup page says", () => {
  const settings: PodSettings = { podCount: "auto", preferredPodSize: 4, maxPodSize: 4, mode: "bracket", finals: true, levels: 3 }; // prettier-ignore

  it("lists the rounds", () => {
    expect(roundPlan(settings).map((r) => `${r.label} ${r.text}`)).toEqual([
      "R1 random pods",
      "R2 Gold/Silver/Bronze/Copper by points",
      "R3 Finals",
    ]);
    expect(roundPlan({ ...settings, mode: "shuffle", levels: 2 }).map((r) => r.text)).toEqual(["random pods", "new pods, new opponents"]); // prettier-ignore
  });

  it("sums up a class", () => {
    expect(podAdvice(Infinity, settings)).toEqual([]);
    expect(podAdvice(7, settings)).toEqual(["7 players: 2 pods of 4 or 3."]);
    expect(podAdvice(17, settings)[0]).toBe("17 players: 4 pods of 4, and 1 watching each round, taking turns.");
    expect(podAdvice(12, { ...settings, podCount: 1 })).toHaveLength(3);
  });
});

describe("teams with a place for everyone", () => {
  it("are as even as can be, up to 40 players", () => {
    for (let n = 1; n <= 40; n++)
      for (const size of [2, 3, 4]) {
        const teams = mixTeams(ids(n), size, [], n);
        const sizes = teams.map((t) => t.length);
        expect(teams.flat().sort()).toEqual(ids(n));
        expect(Math.max(...sizes)).toBeLessThanOrEqual(size);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      }
  });

  it("don't repeat a pair while there's another way", () => {
    const history: PodRound[] = [];
    for (let i = 0; i < 4; i++) history.push({ pods: mixTeams(ids(40), 4, history, 7), bench: [] });
    const pairs = history.flatMap((r) => r.pods.flatMap((t) => t.flatMap((a) => t.filter((b) => a < b).map((b) => a + b)))); // prettier-ignore
    expect(new Set(pairs).size).toBe(pairs.length);
  });
});
