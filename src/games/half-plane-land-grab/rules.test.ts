import { describe, expect, it } from "vitest";
import { chebyshev, mulberry32, placeSpaced, satisfiesAll } from "../../core/math";
import { analyzeRound, awardsOf, questionsFor } from "./debrief";
import {
  FREE,
  halfFor,
  indexOf,
  inReach,
  packClaim,
  packOwners,
  packValues,
  pointAt,
  reachCounts,
  regionOf,
  roomyHalfFor,
  unpackClaim,
  unpackOwners,
  unpackValues,
  across,
  type Claim,
  type Land,
  type Point,
  type ZoneEvent,
} from "./map";
import { applyRound, resolveRound, type PlayedClaim } from "./resolve";
import { formGroups, scoreList } from "./rules";
import { lateSpot, makeMap, SPACING } from "./setup";
import { fence, Table } from "./table";
import { COVERAGE, coverageOf, actionPoints, makeZone } from "./zones";

const HALF = 12;
const blank = (owned: [Point, number][] = [], values: [Point, number][] = []): Land => {
  const owner = Array<number>(across(HALF) ** 2).fill(FREE);
  const value = owner.map(() => 1);
  for (const [p, g] of owned) owner[indexOf(HALF, p)] = g;
  for (const [p, v] of values) value[indexOf(HALF, p)] = v;
  return { half: HALF, owner, value };
};
/** A strip of points on row y, from x0 to x1: solid fences on two sides, and reach on the others. */
const claim = (seat: number, group: number, anchor: Point, planes: Claim["planes"], reach = 6): PlayedClaim => ({ seat, group, anchor, planes, reach }); // prettier-ignore

/**
 * A row of n points from (x, y): everything else within reach is owned by nobody who matters, so sizes are easy to
 * set. Group 9 owns the rest of the map.
 */
function rows(open: Point[]): Land {
  const land = blank();
  const owner = land.owner.map(() => 9);
  for (const p of open) owner[indexOf(HALF, p)] = FREE;
  return { ...land, owner };
}
const line = (x0: number, x1: number, y = 0): Point[] => Array.from({ length: x1 - x0 + 1 }, (_, i) => [x0 + i, y]);
const from = (x: number) => fence([x, 0], [1, 0], -1); // x >= …
const upTo = (x: number) => fence([x, 0], [1, 0], 1); // x <= …

describe("reach", () => {
  it("6 covers (6, 0) and (4, 4) but not (5, 4)", () => {
    expect(inReach([0, 0], [6, 0], 6)).toBe(true);
    expect(inReach([0, 0], [4, 4], 6)).toBe(true);
    expect(inReach([0, 0], [5, 4], 6)).toBe(false);
    expect(inReach([3, -2], [9, -2], 6)).toBe(true);
  });
  it("counts the groups that can reach a point, once each", () => {
    const land = blank([[[0, 0], 0], [[1, 0], 0], [[8, 0], 1]]); // prettier-ignore
    const counts = reachCounts(land, [6, 6]);
    expect(counts[indexOf(HALF, [4, 0])]).toBe(2);
    expect(counts[indexOf(HALF, [-6, 0])]).toBe(1);
    expect(counts[indexOf(HALF, [0, 0])]).toBe(0);
    expect(reachCounts(land, [6, 6], 0)[indexOf(HALF, [4, 0])]).toBe(1);
  });
});

describe("resolving a round", () => {
  // Three rows, so claims of 10 and 14 can overlap on exactly 4.
  it("10 against 14 with 4 in common: the 10 wins them, and both end with 10", () => {
    const land = rows(line(-10, 9));
    const claims = [
      claim(0, 0, [-6, 0], [from(-10), upTo(-1)], 6), // −10…−1: 10 points, all within 6 of −6
      claim(1, 1, [2, 0], [from(-4), upTo(9)], 7), // −4…9: 14 points
    ];
    const r = resolveRound(land, null, claims);
    expect(r.claims.map((c) => c.cells.length)).toEqual([10, 14]);
    expect(r.claims.map((c) => c.won.length)).toEqual([10, 10]);
    expect(r.claims[0].contested).toHaveLength(4);
    expect(r.contests).toMatchObject([{ winner: 0, claims: [0, 1] }]);
    const after = applyRound(land, r);
    expect(line(-4, -1).every((p) => after.owner[indexOf(HALF, p)] === 0)).toBe(true);
  });
  it("12 against 12 with 4 in common: nobody gets those", () => {
    const land = rows(line(-10, 9));
    const claims = [claim(0, 0, [-4, 0], [from(-10), upTo(1)], 6), claim(1, 1, [4, 0], [from(-2), upTo(9)], 6)];
    const r = resolveRound(land, null, claims);
    expect(r.claims.map((c) => c.cells.length)).toEqual([12, 12]);
    expect(r.claims.map((c) => c.won.length)).toEqual([8, 8]);
    expect(r.disputed.map((i) => pointAt(HALF, i))).toEqual(line(-2, 1));
    expect(r.contests[0].winner).toBeNull();
    expect(applyRound(land, r).owner[indexOf(HALF, [0, 0])]).toBe(FREE);
  });
  it("a three-way overlap goes to the smallest", () => {
    const land = rows(line(-10, 9));
    const claims = [
      claim(0, 0, [-3, 0], [from(-8), upTo(1)], 6),
      claim(1, 1, [3, 0], [from(-2), upTo(8)], 6),
      claim(2, 2, [0, 0], [from(-1), upTo(1)], 6),
    ];
    const r = resolveRound(land, null, claims);
    expect(r.claims[2].won.map((i) => pointAt(HALF, i))).toEqual(line(-1, 1));
    expect(r.claims[0].won.map((i) => pointAt(HALF, i))).toEqual(line(-8, -2));
  });
  it("two bigger claims that tie don't spoil it for a smaller one", () => {
    const land = rows(line(-6, 6));
    const all = [from(-6), upTo(6)];
    const r = resolveRound(land, null, [claim(0, 0, [0, 0], all), claim(1, 1, [0, 0], all), claim(2, 2, [0, 0], [from(0), upTo(0)])]); // prettier-ignore
    expect(r.claims.map((c) => c.won.length)).toEqual([0, 0, 1]);
    expect(r.disputed).toHaveLength(12);
  });
  it("teammates never contest each other", () => {
    const land = rows(line(-6, 6));
    const all = [from(-6), upTo(6)];
    const r = resolveRound(land, null, [claim(0, 3, [0, 0], all), claim(1, 3, [0, 0], all), claim(2, 3, [0, 0], [from(0)])]); // prettier-ignore
    expect(r.disputed).toEqual([]);
    expect(r.contests).toEqual([]);
    expect(applyRound(land, r).owner.filter((g) => g === 3)).toHaveLength(13);
    // Equal claims of one team, both smaller than a rival's, still win.
    const more = resolveRound(land, null, [claim(0, 3, [0, 0], [from(1)]), claim(1, 3, [0, 0], [from(1)]), claim(2, 1, [0, 0], all)]); // prettier-ignore
    expect(more.disputed).toEqual([]);
    expect(applyRound(land, more).owner.filter((g) => g === 3)).toHaveLength(6);
  });
  it("owned land is ignored, by the winner and by sizes", () => {
    const land = blank([[[0, 0], 0], [[1, 0], 1], [[2, 0], 0]]); // prettier-ignore
    const { cells } = regionOf(land, null, { anchor: [0, 0], planes: [fence([0, 0], [0, 1])] }, 2);
    expect(cells.map((i) => pointAt(HALF, i))).not.toContainEqual([1, 0]);
    const r = resolveRound(land, null, [claim(0, 0, [0, 0], [fence([0, 0], [0, 1])], 2)]);
    expect(applyRound(land, r).owner[indexOf(HALF, [1, 0])]).toBe(1);
  });
  it("a flood keeps points out of claims and out of their size", () => {
    const land = rows(line(-6, 6));
    const zone: ZoneEvent = { kind: "flood", planes: [from(3)] };
    const r = resolveRound(land, zone, [claim(0, 0, [0, 0], [from(0)]), claim(1, 1, [0, 0], [from(-1), upTo(2)])]);
    expect(r.claims.map((c) => c.cells.length)).toEqual([3, 4]);
    expect(r.claims[0].flooded).toBe(4);
    expect(r.claims[0].won).toHaveLength(3); // tighter only because the flood shrank it
    expect(applyRound(land, r).owner[indexOf(HALF, [4, 0])]).toBe(FREE);
  });
  it("a boom adds 2, up to 7, only to land that's newly owned", () => {
    const land = blank([[[1, 0], 0]], [[[2, 0], 5], [[3, 0], 6], [[1, 0], 3]]); // prettier-ignore
    const zone: ZoneEvent = { kind: "boom", planes: [from(1)] };
    const r = resolveRound(land, zone, [claim(0, 0, [0, 0], [fence([0, 0], [0, 1], 1), fence([0, 0], [0, 1], -1)], 3)]);
    const { value } = applyRound(land, r);
    expect([-1, 0, 1, 2, 3, 4].map((x) => value[indexOf(HALF, [x, 0])])).toEqual([1, 1, 3, 7, 7, 1]);
    expect(r.claims[0].boom).toBe(3);
  });
});

describe("zones", () => {
  it("y < -3 floods (x, -4) but not (x, -3)", () => {
    const planes = [fence([0, -3], [0, 1], -1, "dashed")];
    for (let x = -5; x <= 5; x++) {
      expect(satisfiesAll(planes, [x, -4])).toBe(true);
      expect(satisfiesAll(planes, [x, -3])).toBe(false);
    }
  });
  it("cover 15 to 30 percent of the free land near the action", () => {
    for (const players of [4, 12, 30])
      for (let seed = 0; seed < 25; seed++)
        for (const band of [false, true]) {
          const t = new Table({ players, seed });
          const reaches = t.state.groups.map((g) => g.reach);
          const go = () => makeZone(t.state, reaches, { kind: "flood", band, rng: mulberry32(seed) })!;
          const zone = go();
          const covers = coverageOf(t.state, actionPoints(t.state, reaches), zone.planes);
          expect(covers).toBeGreaterThanOrEqual(COVERAGE[0]);
          expect(covers).toBeLessThanOrEqual(COVERAGE[1]);
          expect(go()).toEqual(zone);
          expect(zone.planes).toHaveLength(band ? 2 : 1);
          expect(zone.planes.every((h) => h.stake.every((n) => Math.abs(n) <= t.state.half))).toBe(true);
        }
  });
});

describe("the first map", () => {
  it("spaces everyone out for 2 to 40 players, over seeds 0 to 200", () => {
    for (let players = 2; players <= 40; players++)
      for (let seed = 0; seed <= 200; seed++) {
        const hqs = placeSpaced({
          count: players,
          half: halfFor(players) - 1,
          spacing: SPACING,
          rng: mulberry32(seed),
        })!;
        let least = Infinity;
        for (let i = 0; i < hqs.length; i++)
          for (let j = 0; j < i; j++) least = Math.min(least, chebyshev(hqs[i], hqs[j]));
        if (hqs.length !== players || least < 4) throw new Error(`${players} players, seed ${seed}: ${least} apart`);
      }
  }, 20_000);
  it("gives everyone nine points of their own", () => {
    for (let players = 2; players <= 40; players++) {
      const { state: s } = new Table({ players, seed: players });
      expect(s.owner.filter((g) => g !== FREE)).toHaveLength(9 * players);
    }
  });
  it("keeps gems at their share, and away from headquarters", () => {
    for (const players of [2, 9, 40]) {
      const { state: s } = new Table({ players, seed: players });
      const gems = s.value.flatMap((v, i) => (v > 1 ? [i] : []));
      expect(s.value.filter((v) => v === 3).length / s.value.length).toBeCloseTo(0.08, 2);
      expect(s.value.filter((v) => v === 5).length / s.value.length).toBeCloseTo(0.03, 2);
      for (const i of gems) for (const p of s.players) expect(chebyshev(pointAt(s.half, i), p.hq!)).toBeGreaterThan(2);
      expect(scoreList(s)).toEqual(Array(players).fill(9));
    }
  });
  it("puts teammates within 8 of their center, for teams of 2 to 6", () => {
    for (let size = 2; size <= 6; size++)
      for (const players of [size, 2 * size, 13, 24, 40])
        for (let seed = 0; seed < 8; seed++) {
          const names = Array.from({ length: players }, (_, i) => ({ id: `p${i}`, name: `${i}` }));
          const formed = formGroups(names, size, 6);
          const map = makeMap(halfFor(players), formed.players, formed.groups, mulberry32(seed));
          map.players.forEach((p, i) => {
            expect(chebyshev(p.hq!, map.groups[p.group].center!)).toBeLessThanOrEqual(8);
            map.players.slice(i + 1).forEach((q) => expect(chebyshev(p.hq!, q.hq!)).toBeGreaterThanOrEqual(4));
          });
        }
  });
  it("is as big as the class needs", () => {
    expect([1, 2, 9, 30, 40].map(halfFor)).toEqual([8, 9, 11, 17, 19]);
    expect(roomyHalfFor(40, 12, 8)).toBe(24);
    expect(roomyHalfFor(2, 2, 3)).toBeGreaterThanOrEqual(halfFor(2));
  });
  it("finds late arrivals a free plot, or the freest spot left", () => {
    const { owner } = blank([[[0, 0], 0]]);
    const spot = lateSpot(HALF, owner, [[0, 0]], undefined, mulberry32(1))!;
    expect(chebyshev(spot, [0, 0])).toBeGreaterThanOrEqual(4);
    expect(lateSpot(HALF, rows([[3, 3], [3, 4]]).owner, [], undefined, mulberry32(1))).toEqual(expect.arrayContaining([3])); // prettier-ignore
    expect(lateSpot(HALF, rows([]).owner, [], undefined, mulberry32(1))).toBeNull();
  });
});

describe("packing", () => {
  it("maps and claims come back the same", () => {
    const t = new Table({ players: 40, seed: 4, config: { mapSize: "roomy" } });
    const { owner, value, half } = t.state;
    expect(unpackOwners(packOwners(owner))).toEqual(owner);
    expect(unpackValues(packValues(value), value.length)).toEqual(value);
    const wide: Claim = { anchor: [-half, half], planes: [fence([half, -half], [-6, 5], -1, "dashed"), fence([0, 0], [1, 0])] }; // prettier-ignore
    expect(unpackClaim(packClaim(130, wide))).toEqual({ ...wide, seat: 130 });
    expect(JSON.stringify(packOwners(Array.from({ length: 80 }, (_, i) => i)))).toHaveLength(82);
  });
});

describe("the debrief", () => {
  /** Two rivals facing each other, with everything else out of the way. */
  const duel = (a: Claim["planes"], b: Claim["planes"]) => {
    const t = new Table({ players: 2, config: { ramp: false } }).to("plan");
    t.redraw({ 0: [[-4, 0]], 1: [[4, 0]] });
    return t
      .claim("p1", { anchor: [-4, 0], planes: a })
      .claim("p2", { anchor: [4, 0], planes: b })
      .to("review");
  };
  const kinds = (t: Table) => analyzeRound(t.state).map((h) => h.kind);
  it("notices contests, by size", () => {
    const t = duel([fence([0, 0], [1, 0], -1)], [fence([-2, 0], [1, 0], -1)]);
    const [first] = analyzeRound(t.state);
    expect(first.kind).toBe("contest");
    expect(first.text).toMatch(
      /^Name 1's \d+-point fence beat Name 2's \d+-point fence and won \d+ contested points?\.$/,
    );
  });
  it("notices parallel and perpendicular fences", () => {
    const parallel = duel([fence([-4, 1], [3, 2])], [fence([4, 1], [3, 2])]);
    expect(kinds(parallel)).toContain("parallel");
    expect(questionsFor(parallel.state)).toContain(
      "These two fences are parallel. Can the land they claim ever overlap?",
    );
    const square = duel([fence([-4, 1], [3, 2])], [fence([4, 1], [-2, 3])]);
    expect(kinds(square)).toContain("perpendicular");
    expect(kinds(square)).not.toContain("parallel");
  });
  it("notices when solid or dashed made the difference", () => {
    // Both want column 0. Including it makes the first claim bigger, and it loses the overlap.
    const t = duel([fence([0, 0], [1, 0], -1, "dashed")], [fence([0, 0], [1, 0], 1, "dashed")]);
    const call = analyzeRound(t.state).find((h) => h.kind === "boundary")!;
    expect(call.text).toContain("dashed fence");
    expect(call.question).toMatch(/was on the boundary\. Would a solid line have won it\? Test it\./);
  });
  it("shares awards for ties and never names a worst", () => {
    const t = duel([fence([-4, 1], [0, 1])], [fence([4, 1], [0, 1])]).to("final");
    const { players, teams } = awardsOf(t.state);
    expect(teams).toEqual([]);
    expect(players.map((a) => a.id)).toEqual(expect.arrayContaining(["cartographer", "tightest", "frontier"]));
    expect(players.every((a) => a.value > 0 && a.winners.length > 0)).toBe(true);
  });
});
