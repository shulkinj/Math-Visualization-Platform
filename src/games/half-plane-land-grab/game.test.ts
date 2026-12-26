import { describe, expect, it } from "vitest";
import { chebyshev } from "../../core/math";
import { LIMITS } from "../../multiplayer/protocol";
import { findLeak } from "../../multiplayer/testing/leaks";
import { playThrough } from "../../multiplayer/testing/playthrough";
import game from "./index";
import { introFor } from "./intros";
import { FREE, packClaim, type Claim } from "./map";
import { claimProblem, scoreList } from "./rules";
import { buildSchedule, effectiveSpice, MECHANICS, spiceNotes, timelineOf, zonesFrom, type ScheduleConfig } from "./schedule"; // prettier-ignore
import { fence, Table } from "./table";

const plain: ScheduleConfig = {
  rounds: 8,
  ramp: true,
  spice: "none",
  zones: false,
  zonesStart: 4,
  bands: false,
  wedge: false,
  wedgeStart: 6,
};

describe("the schedule", () => {
  it("adds one thing at a time, for 4 to 12 rounds", () => {
    for (let rounds = 4; rounds <= 12; rounds++)
      for (const spice of ["none", "mild", "hot"] as const) {
        const plan = buildSchedule({ ...plain, rounds, spice });
        const e = zonesFrom(rounds);
        const plays = effectiveSpice(spice, rounds);
        expect(e).toBe(Math.max(3, Math.ceil(rounds / 2)));
        expect(plays).toBe(spice === "hot" && rounds < 5 ? "mild" : spice);
        expect(plan).toHaveLength(rounds);
        for (const p of plan) {
          expect(p.dashed).toBe(p.index >= 2);
          expect(p.slopes).toBe(p.index >= 3 ? "full" : "basic");
          expect(!!p.zones).toBe(plays !== "none" && p.index >= e);
          expect(p.zones === "band").toBe(plays === "hot" && p.index > e);
          expect(p.wedge).toBe(plays === "hot" && p.index >= e + 2);
        }
        const intros = plan.flatMap((p) => p.intros);
        expect(new Set(intros).size).toBe(intros.length);
        expect(intros).toEqual(["basics", "dashed", "slopes", ...(plays !== "none" ? ["zones"] : []), ...(plays === "hot" ? ["wedge"] : [])]); // prettier-ignore
      }
  });
  it("matches the example for 8 hot rounds", () => {
    const fresh = timelineOf({ ...plain, spice: "hot" }).map((s) => s.chips.filter((c) => c.fresh).map((c) => c.text));
    expect(fresh).toEqual([[], ["dashed"], ["full slopes"], ["zones"], [], ["wedge"], [], []]);
    expect(timelineOf(plain)[0]).toEqual({ label: "R1", chips: [{ text: "basic" }] });
  });
  it("without the ramp, everything but the twists is there from the start", () => {
    const [first] = buildSchedule({ ...plain, ramp: false, spice: "mild" });
    expect(first).toMatchObject({ slopes: "full", dashed: true, zones: false, wedge: false, intros: ["basics"] });
  });
  it("custom twists start when they're told, but never in round 1", () => {
    const custom = { ...plain, spice: "custom" as const, zones: true, zonesStart: 5, wedge: true, wedgeStart: 2 };
    const plan = buildSchedule(custom);
    expect(plan.map((p) => !!p.zones)).toEqual([0, 0, 0, 0, 1, 1, 1, 1].map(Boolean));
    expect(plan.map((p) => p.wedge)).toEqual([0, 1, 1, 1, 1, 1, 1, 1].map(Boolean));
    expect(plan.some((p) => p.zones === "band")).toBe(false);
    expect(buildSchedule({ ...custom, wedgeStart: 1 })[0].wedge).toBe(false);
    expect(spiceNotes({ ...custom, rounds: 4 }).join()).toContain("won't appear: Zones");
    expect(spiceNotes({ ...plain, rounds: 4, spice: "hot" })[0]).toContain("Hot needs at least 5 rounds");
    expect(spiceNotes(plain)).toEqual([]);
  });
  it("has a checked example for everything it introduces", () => {
    for (const id of MECHANICS) {
      const intro = introFor(id);
      expect(intro.beats).toHaveLength(3);
      for (const b of intro.beats) for (const p of b.points ?? []) expect(typeof p.inside).toBe("boolean");
    }
  });
});

describe("a round", () => {
  const start = (setup = {}) => new Table({ players: 3, ...setup }).to("plan");
  const own = (t: Table, id: string, up: 1 | -1 = 1): Claim => ({ anchor: t.hq(id), planes: [fence(t.hq(id), [0, 1], up)] }); // prettier-ignore

  it("ends as soon as everyone has locked in, and the land changes hands after the show", () => {
    const t = start();
    for (const id of ["p1", "p2"]) t.claim(id, own(t, id));
    expect(t.state.phase).toBe("plan");
    expect(t.host.done).toEqual([2, 3]);
    t.claim("p3", own(t, "p3"));
    expect(t.state.phase).toBe("resolve");
    expect(scoreList(t.state)).toEqual([9, 9, 9]);
    const shows = t.state.endsAt! - t.now;
    expect(shows).toBeGreaterThan(3000);
    t.wait(shows);
    expect(t.state.phase).toBe("review");
    expect(scoreList(t.state).every((n) => n > 9)).toBe(true);
    expect(game.scores(t.state)).toEqual(Object.fromEntries(scoreList(t.state).map((n, i) => [`p${i + 1}`, n])));
  });
  it("counts a draft when time runs out, and nothing for someone who never touched it", () => {
    const t = start().claim("p1", { anchor: [0, 0], planes: [] } as never, "draft");
    t.claim("p1", own(t, "p1"), "draft").wait(75_000);
    expect(t.state.phase).toBe("resolve");
    expect(t.state.last!.claims.map((c) => c.seat)).toEqual([0]);
    t.to("review");
    expect(t.state.groups[1].gain).toBe(0);
  });
  it("refuses what the round doesn't allow", () => {
    const t = start();
    const p = t.player("p1");
    const why = (c: Claim) => claimProblem(t.state, p, c);
    const { anchor, planes } = own(t, "p1");
    expect(why({ anchor, planes })).toBeNull();
    expect(why({ anchor: t.hq("p2"), planes })).toMatch(/land you own/);
    expect(why({ anchor, planes: [fence(anchor, [3, 2])] })).toMatch(/slope/);
    expect(why({ anchor, planes: [fence(anchor, [2, 4])] })).toBeNull(); // the same as 1/2
    expect(why({ anchor, planes: [fence(anchor, [1, 1], 1, "dashed")] })).toMatch(/Dashed/);
    expect(why({ anchor, planes: [planes[0], planes[0]] })).toMatch(/One fence/);
    t.claim("p1", { anchor, planes: [fence(anchor, [3, 2])] });
    expect(t.state.claims.p1).toBeUndefined();
    expect(t.notes.at(-1)).toMatch(/slope/);
    t.to("plan", 3);
    expect(why({ anchor, planes: [fence(anchor, [3, 2], 1, "dashed")] })).toBeNull();
  });
  it("lets players change their mind", () => {
    const t = start();
    t.claim("p1", own(t, "p1")).claim("p1", own(t, "p1", -1));
    expect(t.state.claims.p1.planes[0].side).toBe(1);
    t.unlock("p1").claim("p1", own(t, "p1", -1));
    expect(t.state.claims.p1).toMatchObject({ locked: true, planes: [{ side: -1 }] });
  });
  it("keeps a player's claim through a lost connection", () => {
    const t = start();
    const mine = own(t, "p1");
    t.claim("p1", mine, "draft").send({ type: "leave", playerId: "p1", gone: false }).join("p1", true);
    expect(t.view("p1").mine).toBe(packClaim(0, mine));
    expect(t.view("p1").locked).toBe(false);
  });
  it("gives someone new their own land in the next round", () => {
    const t = start().join("late");
    expect(t.view("late").playing).toBe(false);
    expect(t.host.nextRound).toEqual(["Name late"]);
    t.to("plan", 2);
    const at = t.hq("late");
    expect(["p1", "p2", "p3"].every((id) => chebyshev(t.hq(id), at) >= 4)).toBe(true);
    expect(t.view("late").playing).toBe(true);
    expect(scoreList(t.state)[3]).toBeGreaterThanOrEqual(9);
    expect(t.claim("late", own(t, "late")).state.claims.late.locked).toBe(true);
  });
  it("reaches one further for anyone with at most half the leader's land", () => {
    const t = start({ players: 2 });
    const [a] = [t.hq("p1")];
    t.claim("p1", { anchor: a, planes: [fence([a[0], -8], [0, 1])] }).to("plan", 2);
    expect(scoreList(t.state)[0]).toBeGreaterThan(18);
    expect(t.state.groups.map((g) => g.reach)).toEqual([6, 7]);
    const off = start({ players: 2, config: { underdogReach: false } });
    const [b] = [off.hq("p1")];
    off.claim("p1", { anchor: b, planes: [fence([b[0], -8], [0, 1])] }).to("plan", 2);
    expect(off.state.groups.map((g) => g.reach)).toEqual([6, 6]);
  });
  it("stops early only when nobody could claim anything more", () => {
    const t = start().to("review");
    t.state = { ...t.state, owner: t.state.owner.map((g) => (g === FREE ? 0 : g)) };
    expect(t.skip().state).toMatchObject({ phase: "final", full: true });
  });
  it("ignores nonsense from a browser", () => {
    const good = { type: "lock", round: 1, claim: { anchor: [0, 0], planes: [fence([1, 1], [1, 2])] } };
    expect(game.parseAction(good)).toEqual(good);
    const bad = [
      null,
      "lock",
      { ...good, round: "1" },
      { ...good, claim: null },
      { ...good, claim: { ...good.claim, anchor: [0.5, 0] } },
      { ...good, claim: { ...good.claim, planes: [] } },
      { ...good, claim: { ...good.claim, planes: Array(3).fill(good.claim.planes[0]) } },
      ...[{ dir: { rise: 7, run: 1 } }, { dir: { rise: 1, run: -1 } }, { dir: { rise: 0, run: 0 } }, { side: 2 }, { boundary: "dotted" }, { stake: [99, 0] }, { stake: undefined }] // prettier-ignore
        .map((x) => ({ ...good, claim: { ...good.claim, planes: [{ ...good.claim.planes[0], ...x }] } })),
    ];
    for (const b of bad) expect(game.parseAction(b)).toBeNull();
  });
});

describe("secrets", () => {
  const ids = ["p1", "p2", "p3", "p4"];
  it("nobody sees a rival's claim before the show, and teammates see it once it's locked", () => {
    const t = new Table({ players: 4, teams: ["Owls", "Owls", "Foxes", "Foxes"] }).to("plan");
    const mine: Claim = { anchor: t.hq("p1"), planes: [fence(t.hq("p1"), [2, 1])] };
    const packed = packClaim(0, mine);
    const seenBy = () => ids.filter((id) => JSON.stringify(t.view(id)).includes(packed));
    t.claim("p1", mine, "draft");
    expect(seenBy()).toEqual(["p1"]);
    t.claim("p1", mine);
    expect(seenBy()).toEqual(["p1", "p2"]);
    expect(t.view("p2").mates).toEqual([packed]);
    expect(JSON.stringify(t.host)).not.toContain(packed);
    expect(t.host.done).toEqual([1, 4]);
    for (const viewer of [null, ...ids])
      expect(findLeak(game, t.state, ids, viewer, JSON.stringify(viewer ? t.view(viewer) : t.host))).toBeNull();
    t.to("resolve");
    expect(seenBy()).toEqual(ids);
    expect(t.host.claims).toEqual([packed]);
  });
  it("the leak check would notice", () => {
    const t = new Table().to("plan");
    t.claim("p1", { anchor: t.hq("p1"), planes: [fence(t.hq("p1"), [2, 1])] });
    const { mine } = t.view("p1");
    expect(findLeak(game, t.state, ids, "p2", JSON.stringify({ ...t.view("p2"), oops: mine }))).toBe("p1");
  });
});

describe("teams", () => {
  it("of a chosen size include the bots, share land, and add up", () => {
    const t = new Table({ players: 1, config: { teamSize: "5", practice: true, bots: 9 } }).to("plan");
    expect(t.state.groups.map((g) => g.team)).toEqual(["Comets", "Foxes"]);
    expect([0, 1].map((g) => t.state.players.filter((p) => p.group === g).length)).toEqual([5, 5]);
    expect(scoreList(t.state)).toEqual([45, 45]);
    const mate = t.state.players.find((p) => p.bot && p.group === 0)!;
    t.claim("p1", { anchor: mate.hq!, planes: [fence(mate.hq!, [0, 1])] });
    expect(t.state.claims.p1.locked).toBe(true);
    t.to("review");
    expect(t.state.players.filter((p) => p.group === 0).reduce((n, p) => n + p.worth, 0)).toBe(scoreList(t.state)[0]);
  });
  it("one team of students still gets rivals", () => {
    const t = new Table({ players: 1, teams: ["Owls"], config: { practice: true, bots: 5 } });
    expect(t.state.groups.map((g) => g.team)).toEqual(["Owls", "Comets"]);
  });
  it("someone late joins their team's side of the map", () => {
    const t = new Table({ players: 4, teams: ["Owls", "Owls", "Foxes", "Foxes"] }).to("plan");
    t.join("late", false, "Foxes").to("plan", 2);
    expect(t.player("late").group).toBe(1);
    expect(t.state.groups).toHaveLength(2);
  });
});

describe("the whole game", () => {
  it("keeps every platform rule, and repeats with the seed", () => {
    for (const [seed, players, teams] of [[1, 2, 0], [2, 7, 0], [3, 9, 3]]) {
      const setup = { seed, players, teams, config: { rounds: 6, spice: "hot" } };
      const a = playThrough(game, setup);
      expect(JSON.stringify(playThrough(game, setup))).toBe(JSON.stringify(a));
    } // prettier-ignore
  });
  it("fits every view for 40 players with long names on the biggest map in one message", () => {
    const names = Array.from({ length: 40 }, (_, i) => `Longest Name ${i + 100}`);
    const config = { mapSize: "roomy", spice: "custom", wedge: true, wedgeStart: 2, ramp: false, zones: true, bands: true, zonesStart: 2 }; // prettier-ignore
    const t = new Table({ players: 40, names, config }).to("plan", 2);
    expect(t.state.half).toBe(24);
    for (let i = 1; i <= 40; i++) {
      const at = t.hq(`p${i}`);
      t.claim(`p${i}`, { anchor: at, planes: [fence(at, [1, 2]), fence(at, [-1, 2], -1)] });
    }
    for (const phase of ["resolve", "review", "final"] as const) {
      t.to(phase);
      expect(JSON.stringify(t.view("p1")).length).toBeLessThan(LIMITS.messageBytes - 1024);
    }
  });
});
