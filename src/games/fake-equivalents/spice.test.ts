import { describe, expect, it } from "vitest";
import { mulberry32 } from "../../core/math";
import { equivalent, evaluate, mustParse, parseExpr, qText, render, renderMarked } from "../../core/math/expr";
import { defaultsOf } from "../../core/params";
import { BANK } from "./bank";
import {
  CARD_IDS,
  CARDS,
  dealChallenges,
  eligibleCards,
  findSatisfier,
  hitsTarget,
  matchFake,
  satisfies,
  TARGETS,
  type CardId,
  type Challenge,
  type Dealt,
  type Task,
} from "./challenges";
import {
  disguises,
  editDistance,
  goodDisguises,
  mutate,
  NEAR_TWIN,
  nodeAt,
  plantLie,
  tamperings,
  tooClose,
  trivialSimplify,
} from "./disguise";
import game from "./index";
import { introFor } from "./intros";
import { buildRevealBeats, lastBeat } from "./reveal";
import { buildSchedule, effectiveSpice, MECHANICS, spiceNotes, timelineOf, type RoundPlan, type Spice, type SpiceConfig } from "./schedule"; // prettier-ignore
import { settleChips, settleRound } from "./settle";
import { isTarget, type State } from "./state";
import { Table, type Setup } from "./table";

const read = (s: string, v?: string) => mustParse(s, v);
const setup = (c: Partial<SpiceConfig>): SpiceConfig => ({
  ...(defaultsOf(game.config) as unknown as SpiceConfig),
  ...c,
});
const TASKS = BANK.map((p): Task & { id: string } => ({
  id: p.id,
  expression: render(read(p.expression, p.variable)).text,
  variable: p.variable ?? "x",
  mistakes: p.mistakes,
}));
const IDS = ["p1", "p2", "p3", "p4"];

/** Every round has the same prompt, 3(x − 2). */
const spiced = (config: Partial<SpiceConfig> & { maxWager?: number }, more: Setup = {}) =>
  new Table({
    prompt: Array(6).fill("3(x-2) = 3x-6 | 3x-2 | 3x+6 | x-6").join(";"),
    ...more,
    config: { rounds: 4, spice: "custom", ...config, ...more.config },
  });
const give = (t: Table, id: string, challenge: Challenge) => {
  t.state = { ...t.state, entries: { ...t.state.entries, [id]: { ...t.state.entries[id], challenge } } };
};
const views = (t: Table) => ({ host: t.host, ...Object.fromEntries(IDS.map((id) => [id, t.view(id)])) });

describe("the schedule", () => {
  /** Which rounds have what: { 3: "matchPoint", … } */
  const plan = (c: Partial<SpiceConfig>) =>
    Object.fromEntries(
      buildSchedule(setup(c)).flatMap((p) => (p.intros.length ? [[p.index, p.intros.join("+")]] : [])),
    );
  it("matches the plan for 6 and 8 rounds", () => {
    expect(plan({ spice: "mild", rounds: 6 })).toEqual({ 3: "matchPoint", 6: "wagers" });
    expect(plan({ spice: "medium", rounds: 6 })).toEqual({ 3: "matchPoint", 4: "constraints", 6: "wagers" });
    expect(plan({ spice: "hot", rounds: 6 })).toEqual({ 3: "matchPoint", 4: "constraints", 5: "truths", 6: "wagers" });
    expect(plan({ spice: "hot", rounds: 8 })).toEqual({ 4: "matchPoint", 5: "constraints", 7: "truths", 8: "wagers" });
    expect(plan({ spice: "none", rounds: 6 })).toEqual({});
  });
  it("keeps its promises for every preset and length", () => {
    for (const spice of ["none", "mild", "medium", "hot"] as Spice[])
      for (let rounds = 1; rounds <= 12; rounds++) {
        const all = buildSchedule(setup({ spice, rounds }));
        expect(all).toHaveLength(rounds);
        expect(all[0]).toMatchObject({ kind: "fake", intros: [], mechanics: { matchPoint: false, constraints: false, wagers: false } }); // prettier-ignore
        expect(all.map((p) => p.multiplier)).toEqual(all.map((_, i) => (i === rounds - 1 ? 2 : 1)));
        // Each twist is introduced once, in the first round that has it, and one at a time from 4 rounds up.
        const intros = all.flatMap((p) => p.intros);
        expect(new Set(intros).size).toBe(intros.length);
        if (rounds >= 4) for (const p of all) expect(p.intros.length).toBeLessThanOrEqual(1);
        for (const id of ["matchPoint", "constraints"] as const) {
          const from = all.findIndex((p) => p.mechanics[id]);
          const stays = all.slice(from).every((p) => p.mechanics[id] || (id === "matchPoint" && p.kind === "truths"));
          if (from >= 0) expect(stays && all[from].intros.includes(id), `${spice} ${rounds} ${id}`).toBe(true);
        }
        const wagers = all.filter((p) => p.mechanics.wagers).map((p) => p.index);
        expect(wagers).toEqual(spice === "none" || rounds === 1 ? [] : [rounds]);
        const truths = all.filter((p) => p.kind === "truths");
        expect(truths.map((p) => p.index)).toEqual(spice === "hot" && rounds >= 6 ? [rounds - 1] : []);
        for (const p of truths) expect(p.mechanics).toMatchObject({ matchPoint: false, constraints: true });
      }
  });
  it("falls back to a milder preset when there are too few rounds, and says so", () => {
    expect(effectiveSpice("hot", 5)).toBe("medium");
    expect(effectiveSpice("hot", 3)).toBe("mild");
    expect(effectiveSpice("medium", 3)).toBe("mild");
    expect(effectiveSpice("hot", 6)).toBe("hot");
    expect(plan({ spice: "hot", rounds: 5 })).toEqual(plan({ spice: "medium", rounds: 5 }));
    expect(spiceNotes(setup({ spice: "hot", rounds: 5 }))[0]).toMatch(/at least 6 rounds.*Medium/);
    const why = (o: string, rounds: number) =>
      game.problemWith!("spice", o, { ...defaultsOf(game.config), rounds } as never);
    expect(why("hot", 5)).toMatch(/6 rounds/);
    expect(why("medium", 3)).toMatch(/4 rounds/);
    expect([why("hot", 6), why("medium", 4), why("mild", 2), why("none", 1)]).toEqual([null, null, null, null]);
  });
  it("places Two Truths as a twist, the finale, or every round", () => {
    const kinds = (c: Partial<SpiceConfig>) => buildSchedule(setup({ spice: "custom", rounds: 5, ...c }));
    const at = (c: Partial<SpiceConfig>) => kinds(c).flatMap((p) => (p.kind === "truths" ? [p.index] : []));
    expect(at({ truthsPlacement: "off" })).toEqual([]);
    expect(at({ truthsPlacement: "twist", twistRound: 3 })).toEqual([3]);
    expect(at({ truthsPlacement: "finale" })).toEqual([5]);
    expect(kinds({ truthsPlacement: "finale" })[4]).toMatchObject({ mechanics: { wagers: true }, multiplier: 2, intros: ["truths", "wagers"] }); // prettier-ignore
    const every = { truthsPlacement: "mode", matchPoint: true, constraints: true, constraintsStart: 3, wagers: true } as const; // prettier-ignore
    expect(at(every)).toEqual([1, 2, 3, 4, 5]);
    expect(kinds(every).some((p) => p.mechanics.matchPoint)).toBe(false);
    expect(kinds(every).map((p) => p.mechanics.constraints)).toEqual([false, false, true, true, true]);
    expect(kinds(every).map((p) => p.mechanics.wagers)).toEqual([false, false, false, false, true]);
  });
  it("lets custom choose, with advice", () => {
    const early = setup({ spice: "custom", constraints: true, constraintsStart: 2 });
    expect(spiceNotes(early)[0]).toMatch(/couple of plain rounds/);
    expect(buildSchedule(early)[1].mechanics.constraints).toBe(true); // a warning, not a ban
    expect(spiceNotes(setup({ spice: "custom", constraints: true, constraintsStart: 3 }))).toEqual([]);
    expect(spiceNotes(setup({ spice: "custom", matchPoint: true, matchPointStart: 9 }))[0]).toMatch(/won't appear/);
    // Even a first round set by hand stays plain.
    expect(buildSchedule(setup({ spice: "custom", matchPoint: true, matchPointStart: 1 }))[0].mechanics.matchPoint).toBe(false); // prettier-ignore
  });
  it("shows the teacher a timeline", () => {
    const chips = timelineOf(setup({ spice: "hot", rounds: 6 })).map((s) => [s.label, ...s.chips.map((c) => (c.fresh ? "+" : "") + c.text)].join(" ")); // prettier-ignore
    expect(chips).toEqual([
      "R1 plain",
      "R2 plain",
      "R3 +Match-Point",
      "R4 Match-Point +Cards",
      "R5 +Two Truths Cards",
      "R6 Final Match-Point Cards +Wagers ×2",
    ]);
    expect(timelineOf(setup({ spice: "none" }))).toEqual([]);
  });
  it("explains each twist right before the round that has it, and nothing else", () => {
    const t = new Table({ config: { spice: "hot", rounds: 6 } });
    const seen: string[] = [];
    let last = "";
    while (t.state.phase !== "debrief") {
      const { intro } = t.host;
      if (t.state.phase === "intro") {
        expect(t.view("p1").intro).toEqual(intro);
        seen.push(`${t.state.round}:${intro!.id}`);
      } else expect(intro).toBeUndefined();
      if (last === "intro") expect(["intro", "show"]).toContain(t.state.phase);
      last = t.state.phase;
      t.skip();
    }
    expect(seen).toEqual(["3:matchPoint", "4:constraints", "5:truths", "6:wagers"]);
  });
  it("goes on by itself when an explainer's time is up", () => {
    const t = spiced({ truthsPlacement: "finale", rounds: 2 }).toRound(2, "intro");
    expect(t.host.intro).toEqual({ id: "truths", n: 1, of: 2 });
    t.wait(60_000);
    expect(t.host.intro).toEqual({ id: "wagers", n: 2, of: 2 });
    t.wait(60_000);
    expect(t.state.phase).toBe("show");
  });
  it("has checked examples in every explainer", () => {
    for (const id of MECHANICS) {
      const intro = introFor(id);
      expect(intro.beats).toHaveLength(3);
      expect(intro.rules.length).toBeGreaterThan(0);
    }
    const [, match] = introFor("matchPoint").beats;
    expect(match.show[0].text).toBe("x² + x − 6");
    expect(hitsTarget(read(match.show[0].text), read("3(x-2)"), 2)).toBe(true);
    expect(hitsTarget(read(match.show[1].text), read("3(x-2)"), 2)).toBe(false);
    const [good, bad] = introFor("constraints").beats[1].show;
    expect([good, bad].map((s) => satisfies("three", read(s.text), read("3(x-2)")))).toEqual([true, false]);
    const [disguise, lie] = introFor("truths").beats;
    expect(equivalent(read(disguise.show[1].text), read("3(x-2)"))).toBe(true);
    expect(equivalent(read(lie.show[0].text), read("3(x-2)"))).toBe(false);
  });
});

describe("one challenge each", () => {
  const people = Array.from({ length: 11 }, (_, i) => ({ id: `p${i}` }));
  const deal = (plans: RoundPlan[], seed: number) => {
    const got = new Map(people.map((p) => [p.id, { match: 0, card: 0 }]));
    let last: Record<string, Dealt> = {};
    const rounds = plans.map((plan) => {
      const players = people.map((p) => ({ ...p, lead: last[p.id]?.lead }));
      const dealt = dealChallenges(players, plan, TASKS[0], mulberry32(seed * 100 + plan.index));
      last = { ...last, ...dealt };
      for (const [id, { challenge }] of Object.entries(dealt)) got.get(id)![challenge.k]++;
      return dealt;
    });
    return { got, rounds };
  };
  it("is balanced over the game, for every preset length", () => {
    for (let rounds = 6; rounds <= 12; rounds++)
      for (let seed = 0; seed < 12; seed++) {
        const { got, rounds: all } = deal(buildSchedule(setup({ spice: "hot", rounds })), seed);
        for (const { match, card } of got.values()) expect(Math.abs(match - card), `${rounds}`).toBeLessThanOrEqual(1);
        expect(Object.keys(all[0])).toHaveLength(0);
      }
  });
  it("splits a class down the middle when nobody is owed either sort", () => {
    const both = buildSchedule(setup({ spice: "custom", matchPoint: true, matchPointStart: 2, constraints: true, constraintsStart: 2 })); // prettier-ignore
    const { got, rounds } = deal(both, 3);
    const targets = Object.values(rounds[1]).filter((d) => d.challenge.k === "match").length;
    expect([5, 6]).toContain(targets);
    for (const { match, card } of got.values()) expect(Math.abs(match - card)).toBeLessThanOrEqual(1);
  });
  it("starts the count again after a long run that can't be made up", () => {
    const late = buildSchedule(setup({ spice: "custom", rounds: 12, matchPoint: true, matchPointStart: 2, constraints: true, constraintsStart: 9 })); // prettier-ignore
    const { rounds } = deal(late, 1);
    for (const { id } of people) {
      const both = rounds.slice(8).map((r) => r[id].challenge.k);
      expect(Math.abs(both.filter((k) => k === "match").length - both.filter((k) => k === "card").length)).toBeLessThanOrEqual(1); // prettier-ignore
    }
  });
  it("gives only cards in truths rounds, and never Test-proof", () => {
    const [plan] = buildSchedule(setup({ spice: "hot", rounds: 6 })).filter((p) => p.kind === "truths");
    for (let seed = 0; seed < 20; seed++)
      for (const { challenge } of Object.values(dealChallenges(people, plan, TASKS[0], mulberry32(seed)))) {
        expect(challenge.k).toBe("card");
        expect(challenge).not.toMatchObject({ card: "testProof" });
      }
  });
});

describe("match-point", () => {
  it("knows a hit from a miss", () => {
    const truth = read("3(x-2)");
    expect(qText(evaluate(truth, 2))).toBe("0");
    expect(hitsTarget(read("x^2+x-6"), truth, 2)).toBe(true);
    expect(hitsTarget(read("3x-2"), truth, 2)).toBe(false);
    expect(hitsTarget(read("3x-6"), truth, 2)).toBe(false); // equal everywhere, so not a fake
  });
  it("always has a fake that fits, for every prompt and target", () => {
    for (const t of TASKS)
      for (const x0 of TARGETS)
        for (const k of [1, -1, 2]) {
          const parsed = parseExpr(matchFake(t, x0, k), { variable: t.variable });
          expect(parsed.ok && hitsTarget(parsed.expr, read(t.expression, t.variable), x0), `${t.id} ${x0}`).toBe(true);
        }
  });
  const played = (fake: string) => {
    const t = spiced({ matchPoint: true, matchPointStart: 2, rounds: 3 }).toRound(2);
    IDS.forEach((id) => give(t, id, { k: "match", x0: 2 }));
    return t.fake("p1", fake).fake("p2", "3x+6").fake("p3", "3x-2").fake("p4", "3x+1").to("vote");
  };
  it("pays one more for each vote, only when it hits", () => {
    const hit = played("x^2+x-6").voteFor("p2", "p1").voteFor("p3", "p1").voteFor("p4", "p2").voteFor("p1", "real");
    expect(settleRound(hit.state)).toMatchObject({ fool: { p1: 4, p2: 2 }, liar: { p1: 2 } });
    const beat = buildRevealBeats(hit.state, 0).find((b) => b.k === "fake" && b.authors[0]?.name === "Name 1");
    expect(beat).toMatchObject({ points: 4, extra: 2, liars: [{ name: "Name 1", x: 2 }] });
    hit.to("proof");
    expect(game.scores(hit.state)).toMatchObject({ p1: 3 + 6, p2: 2 });
    const miss = played("3x").voteFor("p2", "p1").voteFor("p3", "p1").voteFor("p4", "p2").voteFor("p1", "real");
    expect(settleRound(miss.state)).toMatchObject({ fool: { p1: 4 }, liar: {} });
  });
  it("never gets in the way, and tells only the writer", () => {
    const t = spiced({ matchPoint: true, matchPointStart: 2 }).toRound(2);
    give(t, "p1", { k: "match", x0: 2 });
    t.act("p1", { type: "submit", text: "3x-2" });
    expect(t.view("p1").write!.challenge).toEqual({ k: "match", x0: 2, hit: false });
    t.act("p1", { type: "submit", text: "x^2+x-6" });
    expect(t.view("p1").write!.challenge).toEqual({ k: "match", x0: 2, hit: true });
    t.act("p1", { type: "submit", text: "3x" }).act("p1", { type: "lock" });
    expect(t.view("p1").write).toMatchObject({ locked: true, challenge: { hit: false } });
  });
});

describe("constraint cards", () => {
  const truth = read("3(x-2)");
  it.each<[CardId, string[], string[]]>([
    ["squared", ["x^2+1", "(x+1)^2", "3x+2^2"], ["x^3", "2x", "x*x"]],
    ["parens", ["3(x-2)", "(2x)^3", "x(x+1)+1", "(6x-12)/2"], ["3x-6", "(x)3", "3*(-2)", "(3x)-6", "1/2x"]],
    ["three", ["3x-2+0", "x^2+x-6", "x+x+x"], ["3x-2", "3(x-2+1)", "x+1+1+1"]],
    ["two", ["3x-2", "x+(1+2)", "-x-7"], ["3x", "3(x-2)", "x+1+1"]],
    ["noMinus", ["3x+6", "x^2"], ["3x-6", "-x", "3(x-2)", "2*-3"]],
    ["division", ["(6x-12)/2", "1/2x"], ["0.5x", "3x"]],
    ["big", ["10x", "3x-12", "12.5x"], ["9x", "x^2+9", "9.9x"]],
    ["testProof", ["3x-5", "3x"], ["3x-6", "x^2+x-6", "2x-6"]],
    ["wild", ["x", "3x-6"], []],
  ])("%s", (card, yes, no) => {
    for (const s of yes) expect(satisfies(card, read(s), truth), s).toBe(true);
    for (const s of no) expect(satisfies(card, read(s), truth), s).toBe(false);
  });
  it("are dealt only when they can be done, for every prompt", () => {
    for (const t of TASKS)
      for (const kind of ["fake", "truths"] as const) {
        const cards = eligibleCards(t, kind);
        expect(cards).toContain("wild");
        expect(cards.length, `${t.id} ${kind}`).toBeGreaterThanOrEqual(6);
        for (const card of CARD_IDS) {
          const text = findSatisfier(card, t, kind, mulberry32(7));
          if (!cards.includes(card)) {
            expect(text).toBeNull();
            continue;
          }
          // It must get past the same door as a student's typing.
          const e = parseExpr(text!, { variable: t.variable });
          const prompt = read(t.expression, t.variable);
          expect(e.ok && satisfies(card, e.expr, prompt), `${t.id} ${card}: ${text}`).toBe(true);
          expect(e.ok && equivalent(e.expr, prompt)).toBe(kind === "truths");
          if (kind === "truths") expect(e.ok && tooClose(e.expr, prompt)).toBe(false);
        }
      }
    expect(eligibleCards(TASKS[0], "truths")).not.toContain("testProof");
    // 3x − 6 can't be written without a minus sign.
    expect(findSatisfier("noMinus", TASKS[0], "truths")).toBeNull();
  });
  const table = () => {
    const t = spiced({ constraints: true, constraintsStart: 2 }).toRound(2);
    give(t, "p1", { k: "card", card: "division" });
    return t;
  };
  it("must be met before locking, and missing one never costs a try", () => {
    const t = table();
    for (const s of ["3x-2", "3x-6"]) t.act("p1", { type: "submit", text: s }).act("p1", { type: "lock" });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 3, fake: null, locked: false, rejected: null });
    expect(t.notes.at(-1)).toMatch(/Divide by something.*didn't cost/);
    t.act("p1", { type: "submit", text: "(6x-12)/2" });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 2, fake: null }); // it was true
    t.fake("p1", "(6x-2)/2");
    expect(t.view("p1").write).toMatchObject({ locked: true, fake: "(6x − 2)/2" });
  });
  it("can be swapped once a game, for one that can be done", () => {
    const t = table().act("p1", { type: "submit", text: "(6x-2)/2" });
    expect(t.view("p1").write!.challenge).toMatchObject({ canSwap: true });
    t.act("p1", { type: "swap" });
    const now = t.view("p1").write!;
    expect(now.challenge).toMatchObject({ k: "card", canSwap: false });
    const { card } = now.challenge as { card: CardId };
    expect(card).not.toBe("division");
    expect(now.fake === null || satisfies(card, read(now.fake), truth)).toBe(true);
    const after = t.state;
    t.act("p1", { type: "swap" });
    expect(t.state).toBe(after);
    t.toRound(3);
    expect(t.view("p1").write!.challenge).toMatchObject({ canSwap: false });
    expect(t.view("p2").write!.challenge).toMatchObject({ canSwap: true });
  });
});

describe("wagers", () => {
  const wagered = (more: Setup = {}, bets: Record<string, number> = {}) => {
    const t = spiced({ rounds: 2, wagers: true, maxWager: 5 }, more).toRound(2);
    t.fake("p1", "3x-2").fake("p2", "-2+3x").fake("p3", "3x+6").fake("p4", "x^2+x-6").to("vote");
    for (const [id, chips] of Object.entries(bets)) t.act(id, { type: "wager", chips });
    return t;
  };
  it("settle one by one in order of id, and never below 0", () => {
    const r = settleChips({ a: 4, b: 1, c: 0 }, [
      { id: "c", chips: 3, right: false, authors: ["a"] },
      { id: "b", chips: 5, right: false, authors: ["c"] },
      { id: "a", chips: 2, right: true, authors: [] },
    ]);
    // a wins 2. b has only 1 to lose, to c. So c has 1 to lose, to a.
    expect(r.payouts.map((p) => [p.id, p.moved])).toEqual([["a", 2], ["b", 1], ["c", 1]]); // prettier-ignore
    expect(r).toMatchObject({ scores: { a: 7, b: 0, c: 0 }, bank: 2, vanished: 0 });
  });
  it("split evenly between authors, with the rest to the lowest id", () => {
    const r = settleChips({ z: 9, m: 0, k: 0 }, [{ id: "z", chips: 5, right: false, authors: ["m", "k"] }]);
    expect(r.scores).toEqual({ z: 4, m: 2, k: 3 });
    const gone = settleChips({ z: 9 }, [{ id: "z", chips: 5, right: false, authors: [] }]);
    expect(gone).toMatchObject({ scores: { z: 4 }, vanished: 5 });
  });
  it("keep the total the same, but for the bank and what vanishes", () => {
    const rng = mulberry32(4);
    const n = (max: number) => Math.floor(rng() * (max + 1));
    for (let i = 0; i < 300; i++) {
      const ids = Array.from({ length: 2 + n(6) }, (_, j) => `p${j}`);
      const before = Object.fromEntries(ids.map((id) => [id, n(8)]));
      const stakes = ids.map((id) => ({ id, chips: n(5), right: rng() < 0.4, authors: ids.filter((o) => o !== id && rng() < 0.3) })); // prettier-ignore
      const { scores, bank, vanished } = settleChips(before, stakes);
      const sum = (s: Record<string, number>) => Object.values(s).reduce((a, b) => a + b, 0);
      expect(sum(scores)).toBe(sum(before) + bank - vanished);
      expect(Math.min(...Object.values(scores))).toBeGreaterThanOrEqual(0);
    }
  });
  it("come after the points, which double while chips don't", () => {
    const t = wagered({}, { p1: 5, p2: 2, p3: 5, p4: 3 });
    t.voteFor("p1", "real").voteFor("p2", "p3").voteFor("p3", "p1").voteFor("p4", "p1");
    // Points: p1 6 + 8, p2 8, p3 4, p4 0. Then p1 +5; p2 −2 to p3 (6); p3 −5 to p1 and p2 (3 and 2); p4 has nothing.
    t.to("proof");
    expect(game.scores(t.state)).toEqual({ p1: 14 + 5 + 3, p2: 8 - 2 + 2, p3: 4 + 2 - 5, p4: 0 });
  });
  it("are off until their round, capped, and locked in with the vote", () => {
    const t = spiced({ rounds: 2, wagers: true, maxWager: 3 }).to("vote");
    expect(t.view("p1").vote!.wager).toBeUndefined();
    const before = t.state;
    expect(t.act("p1", { type: "wager", chips: 1 }).state).toBe(before);
    t.toRound(2, "vote").act("p1", { type: "wager", chips: 4 });
    expect(t.view("p1").vote!.wager).toEqual({ chips: 0, max: 3 });
    t.act("p1", { type: "wager", chips: 2 }).voteFor("p1", "real").act("p1", { type: "wager", chips: 0 });
    expect(t.view("p1").vote!.wager).toEqual({ chips: 2, max: 3 });
    expect(game.parseAction({ type: "wager", round: 1, chips: 6 })).toBeNull();
    expect(game.parseAction({ type: "wager", round: 1, chips: 1.5 })).toBeNull();
  });
  it("add up for teams, person by person", () => {
    const t = wagered({ teams: ["a", "b", "a", "b"] }, { p1: 5, p4: 5 });
    t.voteFor("p1", "real").voteFor("p2", "real").voteFor("p3", "p4").voteFor("p4", "p3").to("scores");
    const { teams, rows } = t.host.scores!;
    for (const { team, score } of teams)
      expect(score).toBe(rows.filter((r) => r.team === team).reduce((sum, r) => sum + r.score, 0));
    expect(rows.find((r) => r.name === "Name 1")!.score).toBe(6 + 5);
  });
  it("get a look at the standings first, only before a last round played for chips", () => {
    const t = spiced({ rounds: 2, wagers: true }).to("scores").skip();
    expect(t.state.phase).toBe("stakes");
    const { stakes } = t.host;
    // 3 × 2 for the truth, 3 chips, and 3 rivals fooled for 2 × 2 and 3 chips each.
    expect(stakes).toMatchObject({ most: 6 + 3 + 3 * 7, chips: 12 });
    expect(t.view("p1").stakes).toMatchObject({ most: stakes!.most, me: { name: "Name 1" } });
    expect(t.skip().state).toMatchObject({ phase: "intro", round: 2 });
    expect(spiced({ rounds: 2, matchPoint: true, matchPointStart: 2 }).to("scores").skip().state.phase).toBe("intro");
  });
  it("never win more than the most that was announced", () => {
    const t = wagered({}, { p1: 5, p2: 5, p3: 5, p4: 5 });
    t.voteFor("p4", "real").voteFor("p1", "p4").voteFor("p2", "p4").voteFor("p3", "p4").to("proof");
    expect(game.scores(t.state).p4).toBeLessThanOrEqual(6 + 5 + 3 * 9);
  });
});

describe("rewriting and tampering", () => {
  const prompt = read("3(x-2)");
  it("turns away tiny changes and accepts real algebra", () => {
    for (const s of [
      "3(x-2)+0",
      "1*3(x-2)",
      "(x-2)3",
      "3(x-2)-0",
      "3(x-2)^1",
      "3(x-2)/1",
      "3*(-2+x)",
      "--3(x-2)",
      "0+3(x-2)",
    ])
      expect(tooClose(read(s), prompt), s).toBe(true);
    for (const s of ["(6x-12)/2", "3x-2*3", "3x-6", "3(x-1)-3", "x+x+x-6"]) {
      expect(tooClose(read(s), prompt), s).toBe(false);
      expect(equivalent(read(s), prompt), s).toBe(true);
    }
    expect(tooClose(read("x+(x+x)+x"), read("x+x+x+x"))).toBe(true);
    for (const t of TASKS) {
      const e = read(t.expression, t.variable);
      expect(equivalent(trivialSimplify(e), e), t.id).toBe(true);
    }
  });
  it("finds plenty of disguises for every prompt, all equal", () => {
    for (const t of TASKS) {
      const e = read(t.expression, t.variable);
      expect(goodDisguises(e, t.variable).length, t.id).toBeGreaterThanOrEqual(9);
      for (const d of disguises(e, t.variable)) expect(equivalent(d, e), render(d).text).toBe(true);
    }
  });
  it("changes one thing, says what, and points at it", () => {
    const all = tamperings(read("(6x-12)/2"), "x");
    const texts = all.map((t) => t.text);
    expect(texts).toEqual(expect.arrayContaining(["(6x + 12)/2", "(6x − 10)/2", "(6x − 11)/2", "(5x − 12)/2", "(6x)/2"].slice(0, 4))); // prettier-ignore
    expect(all.find((t) => t.text === "(6x + 12)/2")).toMatchObject({ kind: "sign", was: "(6x − 12)/2", say: "the + used to be a −" }); // prettier-ignore
    expect(all.find((t) => t.text === "(6x − 10)/2")).toMatchObject({ kind: "number", say: "the 10 used to be 12" });
    expect(all.some((t) => t.kind === "term")).toBe(true);
    expect(tamperings(read("x^2+1"), "x").some((t) => t.kind === "power" && t.text === "x³ + 1")).toBe(true);
    for (const task of TASKS)
      for (const source of goodDisguises(read(task.expression, task.variable), task.variable).slice(0, 6))
        for (const t of tamperings(source, task.variable)) {
          const e = read(t.text, task.variable);
          expect(equivalent(e, source), t.text).toBe(false);
          if (t.path !== null) expect(renderMarked(e, nodeAt(e, t.path)).tex, t.text).toContain("textcolor");
        }
    expect(mutate(read("(6x-12)/2"), mulberry32(1))).toEqual(mutate(read("(6x-12)/2"), mulberry32(1)));
  });
  it("counts differences between expressions", () => {
    expect(editDistance("3x − 6", "3x−6")).toBe(0);
    expect(editDistance("3x − 6", "3x + 6")).toBe(1);
    expect(editDistance("", "abc")).toBe(3);
  });
  it("plants a lie that isn't a near twin of a card on the table", () => {
    const cards = ["(6x − 12)/2", "3x − 6", "−(−3x + 6)"];
    for (let seed = 0; seed < 30; seed++) {
      // From another group's cards, unless they'd only make twins.
      const lie = plantLie(cards, ["x + 2x − 6", "3(x + 1) − 9"], prompt, "x", mulberry32(seed));
      expect(["x + 2x − 6", "3(x + 1) − 9"]).toContain(lie.was);
      const alone = plantLie(cards, [], prompt, "x", mulberry32(seed));
      const twins = plantLie(cards, ["3x − 6", "−6 + 3x"], prompt, "x", mulberry32(seed));
      for (const l of [lie, alone, twins]) {
        expect(equivalent(read(l.text), prompt)).toBe(false);
        expect(cards).not.toContain(l.was);
        for (const c of cards) expect(editDistance(l.text, c), `${l.text} beside ${c}`).toBeGreaterThan(NEAR_TWIN);
      }
    }
  });
});

describe("two truths and a lie", () => {
  const truths = (more: Setup = {}, config: Partial<SpiceConfig> = {}) =>
    spiced({ truthsPlacement: "mode", ...config }, more).to("write");
  const written = (more: Setup = {}, config: Partial<SpiceConfig> = {}) =>
    truths(more, config).fake("p1", "(6x-12)/2").fake("p2", "3x-2*3").fake("p3", "x+x+x-6").fake("p4", "-3(2-x)");
  const lieOf = (t: Table, id: string) => t.cardOf(id, (c) => c.kind === "lie");

  it("wants something equal that looks different", () => {
    const t = truths();
    for (const s of ["3(x-2)+0", "1*3(x-2)", "(x-2)3"]) t.act("p1", { type: "submit", text: s });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 3, fake: null });
    expect(t.notes.at(-1)).toMatch(/Too close/);
    t.act("p1", { type: "submit", text: "3x-5" });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 2, rejected: { n: 1, text: "3x − 5" }, fake: null });
    t.act("p1", { type: "submit", text: "3x-" });
    expect(t.view("p1").write!.triesLeft).toBe(2);
    t.act("p1", { type: "submit", text: "(6x-12)/2" });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 2, fake: "(6x − 12)/2", agree: [] });
  });
  it("deals the group's true cards and exactly one lie", () => {
    for (let seed = 0; seed < 25; seed++) {
      const { cards } = written({ seed }).to("vote").podOf("p1");
      expect(cards.filter((c) => c.kind === "lie")).toHaveLength(1);
      for (const c of cards) expect(equivalent(read(c.text), read("3(x-2)"))).toBe(c.kind === "true");
      const lie = cards.find(isTarget)!;
      for (const c of cards) if (c !== lie) expect(editDistance(c.text, lie.text)).toBeGreaterThan(NEAR_TWIN);
      expect(lie.tamper).toMatchObject({ text: lie.text, say: expect.any(String) });
    }
  });
  it("puts the same disguise on one card, for everyone who wrote it", () => {
    const t = truths().fake("p1", "(6x-12)/2").fake("p2", "(-12+6x)/2").fake("p3", "3x-6").fake("p4", "x+x+x-6").to("vote"); // prettier-ignore
    const shared = t.podOf("p1").cards.filter((c) => c.authors.length > 1);
    expect(shared.map((c) => [...c.authors].sort())).toEqual([["p1", "p2"]]);
    expect(t.view("p1").vote!.cards.filter((c) => c.flag === "yours")).toHaveLength(1);
  });
  it("still works when nobody writes anything, and with too many cards", () => {
    const empty = truths().to("vote").podOf("p1").cards;
    expect(empty).toHaveLength(4);
    expect(empty.filter((c) => c.kind === "true" && !c.authors.length)).toHaveLength(3);
    const full = written({ config: { maxOptions: 4, minOptions: 3 } })
      .to("vote")
      .podOf("p1");
    expect(full.cards).toHaveLength(4);
    expect(full.omitted).toHaveLength(1);
  });
  it("takes the lie from another group's card when there is one", () => {
    const t = truths({ players: 12, config: { podSize: 4 } });
    const pool = ["(6x-12)/2", "3x-6", "x+x+x-6", "3x-2*3", "-(6-3x)", "3(x-1)-3", "3(x+1)-9", "2x+x-6", "3x-4-2", "(9x-18)/3", "(12x-24)/4", "3x-3-3"]; // prettier-ignore
    pool.forEach((s, i) => t.fake(`p${i + 1}`, s));
    t.to("vote");
    expect(t.state.pods.length).toBeGreaterThan(1);
    for (const pod of t.state.pods) {
      const { was } = pod.cards.find(isTarget)!.tamper!;
      expect(pod.cards.map((c) => c.text)).not.toContain(was);
      expect(t.state.pods.some((o) => o !== pod && o.cards.some((c) => c.text === was))).toBe(true);
    }
  });
  it("pays for finding the imposter and for being wrongly accused, with bets on top", () => {
    const t = written({}, { rounds: 1 }).to("vote");
    t.vote("p1", lieOf(t, "p1")).voteFor("p2", "p1").voteFor("p3", "p1").voteFor("p4", "p2").to("proof");
    expect(game.scores(t.state)).toEqual({ p1: 6 + 8, p2: 4, p3: 0, p4: 0 }); // the last round doubles

    const bet = spiced({ truthsPlacement: "finale", rounds: 2 }).toRound(2);
    bet.fake("p1", "(6x-12)/2").fake("p2", "3x-2*3").fake("p3", "x+x+x-6").fake("p4", "-3(2-x)").to("vote");
    bet.act("p1", { type: "wager", chips: 3 }).act("p2", { type: "wager", chips: 2 });
    bet.vote("p1", lieOf(bet, "p1")).voteFor("p2", "p1").voteFor("p3", "p2").voteFor("p4", "p1").to("proof");
    expect(game.scores(bet.state)).toEqual({ p1: 6 + 8 + 3 + 2, p2: 4 - 2, p3: 0, p4: 0 });
  });
  it("lets nobody accuse their own or a teammate's card", () => {
    const t = written({ teams: ["a", "a", "b", "b"] })
      .to("vote")
      .voteFor("p1", "p2");
    expect(t.state.ballots.p1.card).toBeNull();
    expect(
      t
        .view("p1")
        .vote!.cards.map((c) => c.flag)
        .filter(Boolean)
        .sort(),
    ).toEqual(["teammate", "yours"]);
  });
  it("unmasks the imposter last, with what was done to it", () => {
    const t = written().to("vote");
    t.vote("p1", lieOf(t, "p1")).voteFor("p2", "p1").voteFor("p3", "p1").voteFor("p4", "p2");
    const beats = buildRevealBeats(t.state, 0);
    expect(beats.map((b) => b.k)).toEqual(["drum", "true", "true", "true", "true", "lie"]);
    expect(beats.flatMap((b) => (b.k === "true" ? [b.voters.length] : []))).toEqual([0, 0, 1, 2]);
    expect(beats.at(-1)).toMatchObject({ points: 3, edit: { was: expect.any(String), say: expect.any(String) } });
    const debrief = t.to("debrief").host.debrief!;
    expect(debrief.topDisguise).toMatchObject({ text: "(6x − 12)/2", votes: 2 });
    expect(debrief.questions.some((q) => /was true, but/.test(q))).toBe(true);
  });
});

describe("who sees what, with twists", () => {
  /** Both sorts of challenge and wagers, in the last of two rounds. */
  const full = (more: Setup = {}, config: Partial<SpiceConfig> = {}) => {
    const all = {
      rounds: 2,
      matchPoint: true,
      matchPointStart: 2,
      constraints: true,
      constraintsStart: 2,
      wagers: true,
    };
    const t = spiced({ ...all, ...config }, more).toRound(2);
    give(t, "p1", { k: "match", x0: 2 });
    give(t, "p2", { k: "card", card: "division" });
    give(t, "p3", { k: "card", card: "big" });
    give(t, "p4", { k: "match", x0: -3 });
    return t;
  };
  /** What everyone but `me` sees, after changing something that's only `me`'s business. */
  const unchanged = (t: Table, me: string, change: (s: State) => void) => {
    const twin = structuredClone(t.state);
    change(twin);
    expect(game.viewForHost(twin)).toEqual(t.host);
    for (const id of IDS) if (id !== me) expect(game.viewForPlayer(twin, id), id).toEqual(t.view(id));
    expect(game.viewForPlayer(twin, me)).not.toEqual(t.view(me));
  };

  it("keeps challenges to their owner while writing", () => {
    for (const teams of [[], ["a", "a", "b", "b"]]) {
      const t = full({ teams });
      t.act("p1", { type: "submit", text: "x^2+x-6" });
      expect(t.host.inPlay).toEqual({ cards: 2, targets: 2 });
      unchanged(t, "p1", (s) => (s.entries.p1.challenge = { k: "match", x0: 3 }));
      unchanged(t, "p1", (s) => (s.entries.p1.hit = false));
      unchanged(t, "p2", (s) => (s.entries.p2.challenge = { k: "card", card: "wild" }));
      unchanged(t, "p2", (s) => (s.players[1].swapped = true));
      expect(JSON.stringify(t.host)).not.toMatch(/x0|division|"challenge"|canSwap/);
    }
  });
  it("says nothing about them before writing or while voting", () => {
    const t = full();
    t.fake("p1", "x^2+x-6").fake("p2", "x/2").fake("p3", "10x").fake("p4", "3x").to("vote");
    t.act("p1", { type: "wager", chips: 3 });
    expect(t.view("p1").vote!.wager!.chips).toBe(3);
    unchanged(t, "p1", (s) => (s.ballots.p1.wager = 1));
    for (const v of Object.values(views(t)))
      expect(JSON.stringify(v)).not.toMatch(/x0|"challenge"|liars|"hit"|division/);
    expect(JSON.stringify(t.host)).not.toContain('wager":');
    const early = full().state;
    for (const phase of ["intro", "show"] as const)
      for (const v of [
        game.viewForHost({ ...early, phase }),
        ...IDS.map((id) => game.viewForPlayer({ ...early, phase }, id)),
      ])
        // prettier-ignore
        expect(JSON.stringify(v)).not.toMatch(/x0|"challenge"/);
  });
  it("brings out targets and bets only in their own beat of the reveal", () => {
    const t = full();
    t.fake("p1", "x^2+x-6").fake("p2", "x/2").fake("p3", "10x").fake("p4", "3x").to("vote");
    t.act("p1", { type: "wager", chips: 3 }).act("p2", { type: "wager", chips: 1 });
    t.voteFor("p1", "real").voteFor("p2", "p1").voteFor("p3", "p1").voteFor("p4", "p2");
    const beats = buildRevealBeats(t.state, 0);
    expect(beats.at(-1)).toMatchObject({
      k: "chips",
      pot: 4,
      rows: [{ name: "Name 1", right: true }, { name: "Name 2" }],
    });
    const liar = beats.findIndex((b) => b.k === "fake" && b.liars);
    for (let i = 0; i <= lastBeat(t.state); i++, t.skip())
      for (const v of Object.values(views(t))) {
        expect(JSON.stringify(v).includes('"liars"')).toBe(i >= liar);
        expect(JSON.stringify(v).includes('"pot"')).toBe(i === beats.length - 1);
      }
    expect(t.state.phase).toBe("proof");
  });
  it("can't tell the lie from the true cards while voting", () => {
    const t = spiced({ truthsPlacement: "mode" }).to("write");
    t.fake("p1", "(6x-12)/2").fake("p2", "3x-2*3").fake("p3", "x+x+x-6").to("vote");
    const twin: State = structuredClone(t.state);
    const { cards } = twin.pods[0];
    const [lie, own] = [cards.findIndex(isTarget), cards.findIndex((c) => c.authors.includes("p1"))];
    const { tamper } = cards[lie];
    cards[lie] = { ...cards[lie], kind: "true", tamper: undefined };
    cards[own] = { ...cards[own], kind: "lie", tamper };
    expect(game.viewForHost(twin)).toEqual(t.host);
    for (const id of IDS) expect(game.viewForPlayer(twin, id)).toEqual(t.view(id));
    for (const c of t.view("p4").vote!.cards) expect(Object.keys(c)).toEqual(["text"]);
    for (const c of t.host.pods![0].cards) expect(Object.keys(c)).toEqual(["text"]);
    for (const v of Object.values(views(t))) expect(JSON.stringify(v)).not.toMatch(/tamper|used to be|"lie"|authors/);
    // In the reveal, the edit waits for the last beat.
    t.to("reveal");
    for (; t.state.beat < lastBeat(t.state); t.skip()) expect(JSON.stringify(views(t))).not.toMatch(/used to be|went missing/); // prettier-ignore
    expect(JSON.stringify(t.host)).toMatch(/used to be|went missing/);
  });
  it("gives someone who reconnects the same card, target and bet", () => {
    const back = (t: Table, id: string) => {
      const before = t.view(id);
      t.send({ type: "leave", playerId: id, gone: false });
      t.send({ type: "join", player: { id, name: `Name ${id.slice(1)}` }, back: true });
      expect(t.view(id)).toEqual(before);
    };
    const t = full();
    back(t, "p1");
    back(t, "p2");
    t.to("vote").act("p2", { type: "wager", chips: 2 });
    back(t, "p2");
    expect(t.view("p2").vote!.wager!.chips).toBe(2);
  });
  it("tells late arrivals what they missed, until their first round is under way", () => {
    const t = new Table({ config: { spice: "hot", rounds: 6 } }).toRound(4);
    t.send({ type: "join", player: { id: "late", name: "Late" }, back: false });
    expect(t.view("late")).toMatchObject({ playing: false, catchUp: ["matchPoint", "constraints"] });
    expect(t.view("p1").catchUp).toBeUndefined();
    t.toRound(5, "intro");
    expect(t.view("late")).toMatchObject({ catchUp: ["matchPoint", "constraints"], intro: { id: "truths" } });
    t.to("write");
    expect(t.view("late").write!.challenge).toMatchObject({ k: "card" });
    t.toRound(6);
    expect(t.view("late").catchUp).toBeUndefined();
    const plain = new Table().toRound(2);
    plain.send({ type: "join", player: { id: "late", name: "Late" }, back: false });
    expect(plain.view("late").catchUp).toBeUndefined();
  });
  it("adds nothing to a plain game", () => {
    const t = new Table();
    for (; t.state.phase !== "debrief"; t.skip())
      for (const v of Object.values(views(t)))
        for (const key of ["truths", "twists", "intro", "stakes", "catchUp", "inPlay"])
          expect(v).not.toHaveProperty(key);
    expect(CARDS.wild.rule).toBeTruthy();
  });
});
