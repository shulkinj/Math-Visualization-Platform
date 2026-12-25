import { describe, expect, it } from "vitest";
import { mulberry32, streamFor } from "../../core/math";
import { equivalent, mustParse } from "../../core/math/expr";
import { defaultsOf } from "../../core/params";
import type { GameEvent } from "../../multiplayer/game";
import { playThrough } from "../../multiplayer/testing/playthrough";
import { readCustom } from "./custom";
import { toCsv } from "./debrief";
import game from "./index";
import { podCount, votingPods } from "./pods";
import { buildRevealBeats, lastBeat } from "./reveal";
import { choosePrompts, type Action } from "./rules";
import { BANK, CATEGORIES } from "./bank";
import { type Card, type State } from "./state";

type Setup = { players?: number; teams?: (string | undefined)[]; config?: object; seed?: number; prompt?: string };
type NoRound<A> = A extends unknown ? Omit<A, "round"> : never;

/** A game driven by hand. The first prompt is always 3(x − 2) unless told otherwise. */
class Table {
  state: State;
  now = 0;
  step = 0;
  notes: string[] = [];
  readonly seed: number;
  constructor({
    players = 4,
    teams = [],
    config = {},
    seed = 1,
    prompt = "3(x-2) = 3x-6 | 3x-2 | 3x+6 | x-6",
  }: Setup = {}) {
    this.seed = seed;
    this.state = game.init({
      config: { ...defaultsOf(game.config), customPrompts: prompt, ...config } as never,
      players: Array.from({ length: players }, (_, i) => ({
        id: `p${i + 1}`,
        name: `Name ${i + 1}`,
        ...(teams[i] && { teamId: teams[i] }),
      })),
      now: 0,
      rng: streamFor("init", seed),
    });
  }
  send(e: GameEvent<Action>) {
    const r = game.reduce(this.state, e, { now: this.now, rng: streamFor(`s${this.step}`, this.seed) });
    if (r.state !== this.state) this.step++;
    this.state = r.state;
    this.notes.push(...(r.effects ?? []).map((n) => n.text));
    return this;
  }
  act(id: string, action: NoRound<Action>) {
    return this.send({ type: "action", playerId: id, action: { ...action, round: this.state.round } as Action });
  }
  fake(id: string, text: string) {
    return this.act(id, { type: "submit", text }).act(id, { type: "lock" });
  }
  skip() {
    return this.send({ type: "host", command: "skip" });
  }
  to(phase: State["phase"]) {
    for (let i = 0; this.state.phase !== phase; i++) {
      if (i > 200) throw new Error(`Never reached ${phase}`);
      this.skip();
    }
    return this;
  }
  wait(ms: number) {
    this.now += ms;
    return this.send({ type: "tick" });
  }
  view(id: string) {
    return game.viewForPlayer(this.state, id);
  }
  get host() {
    return game.viewForHost(this.state);
  }
  podOf(id: string) {
    return this.state.pods.find((p) => p.players.includes(id))!;
  }
  cardOf(id: string, test: (c: Card) => boolean) {
    return this.podOf(id).cards.findIndex(test);
  }
  vote(id: string, card: number) {
    return this.act(id, { type: "vote", card }).act(id, { type: "lockVote" });
  }
  voteFor(id: string, author: string | "real") {
    return this.vote(
      id,
      this.cardOf(id, (c) => (author === "real" ? c.kind === "real" : c.authors.includes(author))),
    );
  }
}

const read = (s: string) => mustParse(s);
/** Four players in one pod: two write the same fake in different ways. */
const written = (setup: Setup = {}) =>
  new Table(setup).to("write").fake("p1", "3x-2").fake("p2", "-2+3x").fake("p3", "3x+6").fake("p4", "x^2+x-6");

describe("writing", () => {
  it("charges a try for a fake that is true, and nothing for one it can't read", () => {
    const t = new Table().to("write");
    t.act("p1", { type: "submit", text: "3x - 6" });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 2, rejected: { n: 1, text: "3x − 6" }, fake: null });
    t.act("p1", { type: "submit", text: "3(x - 2)" });
    expect(t.view("p1").write!.triesLeft).toBe(1);
    t.act("p1", { type: "submit", text: "3(x -" });
    expect(t.view("p1").write!.triesLeft).toBe(1);
    expect(t.notes.at(-1)).toMatch(/stuck after/);
    t.act("p1", { type: "submit", text: "x^2+x-6" });
    expect(t.view("p1").write).toMatchObject({ triesLeft: 1, fake: "x² + x − 6", agree: [0, 2], done: false });
  });
  it("lets players replace a fake until they lock it, and stops after three true ones", () => {
    const t = new Table().to("write");
    t.act("p1", { type: "submit", text: "3x" }).act("p1", { type: "submit", text: "3x+1" });
    expect(t.view("p1").write).toMatchObject({ fake: "3x + 1", triesLeft: 3 });
    t.act("p1", { type: "lock" }).act("p1", { type: "submit", text: "3x+2" });
    expect(t.view("p1").write!.fake).toBe("3x + 1");
    for (let i = 0; i < 3; i++) t.act("p2", { type: "submit", text: "3x-6" });
    expect(t.view("p2").write).toMatchObject({ triesLeft: 0, done: true });
    t.act("p2", { type: "submit", text: "3x" });
    expect(t.view("p2").write!.fake).toBeNull();
  });
  it("can't be locked empty", () => {
    expect(new Table().to("write").act("p1", { type: "lock" }).view("p1").write!.locked).toBe(false);
  });
  it("ends when everyone who is connected is done, or at the cap", () => {
    const t = new Table().to("write").fake("p1", "3x").fake("p2", "3x+1").fake("p3", "3x+2");
    expect(t.state.phase).toBe("write");
    t.send({ type: "leave", playerId: "p4", gone: false });
    expect(t.state.phase).toBe("build");

    const cap = new Table().to("write").act("p1", { type: "submit", text: "3x" });
    cap.wait(89_999);
    expect(cap.state.phase).toBe("write");
    cap.wait(1);
    expect(cap.state.phase).toBe("build");
    // An unlocked fake still counts, and the others can still vote.
    expect(cap.podOf("p1").cards.some((c) => c.authors.includes("p1"))).toBe(true);
    cap.to("vote").voteFor("p2", "real");
    expect(cap.view("p2").vote!.locked).toBe(true);
  });
  it("ignores moves from another round or phase", () => {
    const t = new Table().to("write");
    const before = t.state;
    t.send({ type: "action", playerId: "p1", action: { type: "submit", round: 2, text: "3x" } });
    t.act("p1", { type: "vote", card: 0 }).act("nobody", { type: "submit", text: "3x" });
    expect(t.state).toBe(before);
  });
});

describe("dealing", () => {
  it("merges fakes that mean the same thing and credits everyone", () => {
    const { cards } = written().podOf("p1");
    expect(cards.filter((c) => c.kind === "fake")).toHaveLength(3);
    const merged = cards.find((c) => c.authors.length === 2)!;
    expect([...merged.authors].sort()).toEqual(["p1", "p2"]);
    expect(merged.mistake).toBe(0);
    expect(cards.filter((c) => c.kind === "real").map((c) => c.text)).toEqual(["3x − 6"]);
    expect(cards.filter((c) => c.kind === "house")).toHaveLength(0);
  });
  it("fills up with the game's own fakes, never one a player already wrote", () => {
    for (let seed = 0; seed < 40; seed++) {
      const { cards } = new Table({ seed }).to("write").fake("p1", "-2+3x").to("vote").podOf("p1");
      expect(cards).toHaveLength(4);
      expect(cards.filter((c) => c.kind === "house")).toHaveLength(2);
      cards.forEach((a, i) =>
        cards.slice(i + 1).forEach((b) => expect(equivalent(read(a.text), read(b.text))).toBe(false)),
      );
    }
  });
  it("makes up wrong answers when the mistakes run out, and adds none when told not to", () => {
    const few = new Table({ prompt: "3(x-2) = 3x-6", config: { minOptions: 6 } }).to("vote").podOf("p1");
    expect(few.cards).toHaveLength(6);
    expect(few.cards.filter((c) => equivalent(read(c.text), read("3x-6")))).toHaveLength(1);
    const off = new Table({ config: { houseFakes: "off" } }).to("vote").podOf("p1");
    expect(off.cards.map((c) => c.kind)).toEqual(["real"]);
  });
  it("leaves out fakes over the limit and tells their authors", () => {
    const t = new Table({ players: 6, config: { maxOptions: 4, podSize: 6 } }).to("write");
    for (let i = 1; i <= 6; i++) t.fake(`p${i}`, `3x+${i}`);
    const pod = t.to("vote").podOf("p1");
    expect(pod.cards).toHaveLength(4);
    expect(pod.omitted).toHaveLength(3);
    const told = t.state.players.filter((p) => t.view(p.id).omitted).map((p) => p.id);
    expect(told.sort()).toEqual(pod.omitted.flatMap((o) => o.authors).sort());
  });
  it("puts the truth in a seeded place, and every place comes up", () => {
    const places = Array.from({ length: 60 }, (_, seed) => {
      const at = () => written({ seed }).cardOf("p1", (c) => c.kind === "real");
      expect(at()).toBe(at());
      return at();
    });
    expect(new Set(places)).toEqual(new Set([0, 1, 2, 3]));
  });
});

describe("voting pods", () => {
  const people = (n: number, teams = 0) =>
    Array.from({ length: n }, (_, i) => ({ id: `p${i}`, ...(teams && { teamId: `t${i % teams}` }) }));
  it("splits every class size evenly, and never over the maximum", () => {
    for (let max = 4; max <= 8; max++)
      for (let n = 1; n <= 40; n++) {
        const pods = votingPods(people(n), max, mulberry32(n));
        const sizes = pods.map((p) => p.length);
        expect(pods.flat().sort()).toEqual(
          people(n)
            .map((p) => p.id)
            .sort(),
        );
        expect(Math.max(...sizes)).toBeLessThanOrEqual(max);
        expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
        if (n >= 6) expect(Math.min(...sizes), `${n} by ${max}`).toBeGreaterThanOrEqual(3);
        expect(pods).toHaveLength(podCount(n, max));
      }
    expect(votingPods(people(29), 6, mulberry32(1)).map((p) => p.length)).toEqual([5, 5, 5, 5, 5, 4]);
    expect(votingPods(people(6), 6, mulberry32(1))).toHaveLength(1);
  });
  it("is seeded", () => {
    const at = (seed: number) => votingPods(people(20), 6, mulberry32(seed));
    expect(at(3)).toEqual(at(3));
    expect(at(3)).not.toEqual(at(4));
  });
  it("keeps small teams together and always leaves a rival to fool", () => {
    for (const [n, teams] of [
      [12, 4],
      [18, 6],
      [30, 5],
      [30, 2],
      [23, 3],
      [40, 8],
    ])
      for (let seed = 0; seed < 10; seed++) {
        const all = people(n, teams);
        const pods = votingPods(all, 6, mulberry32(seed)).map((ids) =>
          ids.map((id) => all.find((p) => p.id === id)!.teamId),
        );
        expect(pods.flat()).toHaveLength(n);
        for (const pod of pods) {
          expect(pod.length).toBeLessThanOrEqual(6);
          expect(new Set(pod).size, `${n} in ${teams}`).toBeGreaterThanOrEqual(2);
        }
        if (n / teams <= 3)
          for (let t = 0; t < teams; t++) expect(pods.filter((p) => p.includes(`t${t}`))).toHaveLength(1);
      }
  });
});

describe("voting", () => {
  it("refuses your own card, changes until locked, and tests a limited number of times", () => {
    const t = written().to("vote");
    const own = t.cardOf("p1", (c) => c.authors.includes("p1"));
    expect(t.view("p1").vote!.cards[own].flag).toBe("yours");
    t.act("p1", { type: "vote", card: own }).act("p1", { type: "lockVote" });
    expect(t.view("p1").vote).toMatchObject({ card: null, locked: false });
    t.act("p1", { type: "vote", card: 99 });
    expect(t.view("p1").vote!.card).toBeNull();

    t.act("p1", { type: "test", x: 2 }).act("p1", { type: "test", x: 2 });
    expect(t.view("p1").vote!.testsLeft).toBe(1);
    const [test] = t.view("p1").vote!.tests;
    const cards = t.podOf("p1").cards;
    expect(test.prompt).toBe("0");
    expect(test.cards[cards.findIndex((c) => c.kind === "real")]).toBe("0");
    expect(test.cards[t.cardOf("p1", (c) => c.authors.includes("p4"))]).toBe("0"); // a fake can match too
    expect(test.cards[own]).toBe("4");
    t.act("p1", { type: "test", x: 1 }).act("p1", { type: "test", x: 3 });
    expect(t.view("p1").vote!.tests).toHaveLength(2);

    const p3 = t.cardOf("p1", (c) => c.authors.includes("p3"));
    t.act("p1", { type: "vote", card: p3 }).voteFor("p1", "real").vote("p1", p3);
    expect(t.state.ballots.p1.card).toBe(cards.findIndex((c) => c.kind === "real"));
  });
  it("doesn't let teammates vote for each other", () => {
    const t = written({ teams: ["a", "b", "b", "c"] }).to("vote");
    const p3 = t.cardOf("p2", (c) => c.authors.includes("p3"));
    expect(t.view("p2").vote!.cards[p3].flag).toBe("teammate");
    // p1 and p2 wrote the same fake, so p2's teammate can't vote for it either.
    const shared = t.cardOf("p3", (c) => c.authors.includes("p1"));
    expect(t.view("p3").vote!.cards[shared].flag).toBe("teammate");
    t.act("p2", { type: "vote", card: p3 }).act("p3", { type: "vote", card: shared });
    expect(t.state.ballots.p2.card).toBeNull();
    expect(t.state.ballots.p3.card).toBeNull();
    expect(t.view("p4").vote!.cards.filter((c) => c.flag)).toHaveLength(1);
  });
  it("has no test tool when tests are off", () => {
    const t = written({ config: { testsPerRound: 0 } })
      .to("vote")
      .act("p1", { type: "test", x: 1 });
    expect(t.view("p1").vote).toMatchObject({ testsLeft: 0, tests: [] });
  });
});

describe("scoring", () => {
  const played = (setup: Setup = {}) =>
    written(setup).to("vote").voteFor("p1", "real").voteFor("p2", "p3").voteFor("p3", "p1").voteFor("p4", "p1");
  it("pays every author of a merged fake, and those who find the truth", () => {
    const t = played();
    expect(t.state.phase).toBe("reveal");
    expect(game.scores(t.state)).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 }); // not until the reveal is over
    t.to("proof");
    expect(game.scores(t.state)).toEqual({ p1: 3 + 4, p2: 4, p3: 2, p4: 0 });
  });
  it("doubles the last round", () => {
    const t = played({ config: { rounds: 1 } }).to("scores");
    expect(t.host.double).toBe(true);
    expect(game.scores(t.state)).toEqual({ p1: 14, p2: 8, p3: 4, p4: 0 });
  });
  it("pays nobody for the game's own fakes", () => {
    const t = new Table().to("vote");
    t.vote(
      "p1",
      t.cardOf("p1", (c) => c.kind === "house"),
    ).to("scores");
    expect(game.scores(t.state)).toEqual({ p1: 0, p2: 0, p3: 0, p4: 0 });
  });
  it("adds up teams", () => {
    const t = played({ teams: ["a", "b", "a", "b"] }).to("scores");
    const { teams, rows } = t.host.scores!;
    for (const { team, score } of teams)
      expect(score).toBe(rows.filter((r) => r.team === team).reduce((sum, r) => sum + r.score, 0));
  });
  it("keeps the points if the teacher ends the game during the reveal, and only once", () => {
    const t = played().send({ type: "host", command: "end" });
    expect(t.state.phase).toBe("over");
    expect(game.scores(t.state).p1).toBe(7);
  });
  it("lights a flame after fooling someone three rounds in a row", () => {
    const t = new Table({ players: 2 });
    for (let r = 1; r <= 3; r++) {
      const wrong = `${r}/7x`;
      t.to("write").fake("p1", wrong).fake("p2", `${r}/9x`).to("vote").voteFor("p2", "p1").to("scores");
      expect(t.host.scores!.rows.find((x) => x.seat === 0)!.flame).toBe(r === 3 ? 3 : 0);
      if (r < 3) t.skip();
    }
  });
});

describe("coming and going", () => {
  it("starts late joiners next round", () => {
    const t = new Table().to("write");
    t.send({ type: "join", player: { id: "late", name: "Late" }, back: false });
    expect(t.view("late")).toMatchObject({ playing: false });
    expect(t.host.nextRound).toEqual(["Late"]);
    t.act("late", { type: "submit", text: "3x" });
    expect(t.state.entries.late).toBeUndefined();
    t.to("vote");
    expect(t.view("late").vote).toBeUndefined();
    t.to("show").to("write");
    expect(t.view("late")).toMatchObject({ playing: true, round: 2 });
    expect(t.view("late").write).toBeDefined();
  });
  it("gives a player who reconnects the same state back", () => {
    const t = new Table().to("write").act("p1", { type: "submit", text: "3x-2" });
    const before = t.view("p1");
    t.send({ type: "leave", playerId: "p1", gone: false });
    expect(t.host.tiles[0].here).toBe(false);
    t.send({ type: "join", player: { id: "p1", name: "Name 1" }, back: true });
    expect(t.view("p1")).toEqual(before);
  });
  it("goes on when someone leaves for good, in any phase", () => {
    for (const phase of ["show", "write", "build", "vote", "reveal", "proof", "scores", "debrief"] as const) {
      const t = written({ config: { rounds: 1 } });
      if (phase === "show" || phase === "write") t.state = new Table({ config: { rounds: 1 } }).to(phase).state;
      t.to(phase).send({ type: "leave", playerId: "p1", gone: true });
      expect(game.scores(t.state)).not.toHaveProperty("p1");
      expect(t.host.phase).toBe(t.state.phase);
      for (const id of ["p2", "p3", "p4"]) t.view(id);
      t.to("over");
    }
  });
  it("can be played by one or two, with the game's own fakes", () => {
    for (const players of [1, 2]) {
      const t = new Table({ players }).to("vote");
      expect(t.view("p1").vote!.cards).toHaveLength(4);
    }
    expect(game.setupNotes!(defaultsOf(game.config) as never, 2)).toHaveLength(1);
    expect(game.setupNotes!(defaultsOf(game.config) as never, 3)).toHaveLength(0);
  });
});

describe("the reveal", () => {
  const t = written().to("vote").voteFor("p1", "real").voteFor("p2", "p3").voteFor("p3", "p1").voteFor("p4", "p1");
  it("goes from a drumroll through the fakes, fewest votes first, to the truth", () => {
    const beats = buildRevealBeats(t.state, 0);
    expect(beats.map((b) => b.k)).toEqual(["drum", "fake", "fake", "fake", "real"]);
    const fakes = beats.flatMap((b) => (b.k === "fake" ? [b] : []));
    expect(fakes.map((b) => b.voters.length)).toEqual([0, 1, 2]);
    expect(fakes[2]).toMatchObject({
      points: 4,
      house: false,
      mistake: { label: expect.any(String) },
      authors: [{ name: "Name 1" }, { name: "Name 2" }],
    });
    expect(fakes[0]).toMatchObject({ agree: [0, 2], mistake: null });
    expect(beats.at(-1)).toMatchObject({ k: "real", points: 3, voters: [{ name: "Name 1" }] });
    expect(buildRevealBeats(t.state, 0)).toEqual(beats);
    expect(buildRevealBeats(t.state, 9)).toEqual([]);
  });
  it("shows each screen only the beats so far", () => {
    const beats = buildRevealBeats(t.state, 0);
    for (let i = 0; i <= lastBeat(t.state); i++) {
      expect(t.state.beat).toBe(i);
      for (const id of ["p1", "p2", "p3", "p4"]) expect(t.view(id).reveal!.beats).toEqual(beats.slice(0, i + 1));
      expect(t.host.pods![0].beats).toEqual(beats.slice(0, i + 1));
      expect(JSON.stringify(t.host)).not.toContain('"real":');
      t.skip();
    }
    expect(t.state.phase).toBe("proof");
  });
  it("runs by itself when asked", () => {
    const auto = written({ config: { autoAdvance: true } }).to("reveal");
    for (let i = 0; i < 100 && auto.state.phase === "reveal"; i++) auto.wait(1000);
    expect(auto.state.phase).toBe("proof");
    expect(written().to("reveal").wait(1e6).state.phase).toBe("reveal");
  });
});

describe("who sees what", () => {
  const LONG = ["17x+101", "18x+102", "19x+103", "20x+104"];
  const secret = (setup: Setup = {}) => {
    const t = new Table(setup).to("write");
    LONG.forEach((f, i) => t.act(`p${i + 1}`, { type: "submit", text: f }));
    return t;
  };
  const shown = LONG.map((f) => f.replace("+", " + "));

  it("while writing: only your own words, and never the answer", () => {
    for (const teams of [[], ["a", "a", "b", "b"]]) {
      const t = secret({ teams });
      const host = JSON.stringify(t.host);
      shown.forEach((f, i) => {
        expect(host).not.toContain(f);
        for (let j = 0; j < 4; j++)
          expect(JSON.stringify(t.view(`p${j + 1}`)).includes(f), `p${j + 1} and "${f}"`).toBe(i === j);
      });
      for (const v of [t.host, ...["p1", "p2"].map((id) => t.view(id))])
        expect(JSON.stringify(v)).not.toContain("3x − 6");
      t.act("p1", { type: "submit", text: "3x-6" });
      expect(JSON.stringify(t.host)).not.toContain("3x − 6");
      expect(t.host.tiles[0]).toMatchObject({ triesLeft: 2, rejected: 1, status: "thinking" });
    }
  });
  it("while dealing: no words at all", () => {
    const t = secret().to("build");
    for (const f of [...shown, "3x − 6"]) {
      expect(JSON.stringify(t.host)).not.toContain(f);
      for (const id of ["p1", "p2", "p3", "p4"]) expect(JSON.stringify(t.view(id))).not.toContain(f);
    }
  });
  it("while voting: nothing that tells the truth, the game's fakes and players' fakes apart", () => {
    for (const teams of [[], ["a", "a", "b", "b"]]) {
      const t = new Table({ teams, players: 4 }).to("write").fake("p1", LONG[0]).fake("p2", LONG[1]).to("vote");
      for (const id of ["p1", "p2", "p3", "p4"]) t.act(id, { type: "test", x: 1 });
      t.voteFor("p3", "p1");
      // Swap which card is real, which is the game's own, and their labels. Nobody's screen may change.
      const twin: State = structuredClone(t.state);
      const { cards } = twin.pods[0];
      const real = cards.findIndex((c) => c.kind === "real");
      const house = cards.findIndex((c) => c.kind === "house");
      expect(real >= 0 && house >= 0).toBe(true);
      cards[real] = { ...cards[real], kind: "house", mistake: 0, agree: [1] };
      cards[house] = { ...cards[house], kind: "real", mistake: -1, agree: [] };
      expect(game.viewForHost(twin)).toEqual(t.host);
      for (const id of ["p1", "p2", "p3", "p4"]) expect(game.viewForPlayer(twin, id)).toEqual(t.view(id));
      // A rival can't tell a player's fake from the game's either.
      const fake = twin.pods[0].cards.findIndex((c) => c.authors.includes("p2"));
      twin.pods[0].cards[fake] = { ...twin.pods[0].cards[fake], kind: "house", authors: [] };
      expect(game.viewForPlayer(twin, "p3")).toEqual(t.view("p3"));
      expect(game.viewForHost(twin)).toEqual(t.host);

      for (const card of t.view("p3").vote!.cards)
        expect(Object.keys(card).filter((k) => k !== "flag")).toEqual(["text"]);
      for (const card of t.host.pods![0].cards) expect(Object.keys(card)).toEqual(["text"]);
      // Someone else's vote changes only how many have finished.
      const p4 = { ...t.view("p4"), done: null };
      t.vote(
        "p2",
        t.cardOf("p2", (c) => c.kind === "real"),
      );
      expect({ ...t.view("p4"), done: null }).toEqual(p4);
    }
  });
  it("in the reveal: scores and labels wait for their moment", () => {
    const t = written().to("vote").voteFor("p1", "real").voteFor("p2", "p3").voteFor("p3", "p1").voteFor("p4", "p1");
    const first = JSON.stringify([t.host, ...["p1", "p2", "p3", "p4"].map((id) => t.view(id))]);
    for (const word of ["Forgot", "teacher saw this", '"voters"', '"authors"', '"scores"', '"gain"'])
      expect(first).not.toContain(word);
    expect(t.view("p1").me.score).toBe(0);
  });
});

describe("prompts", () => {
  it("follow the filters, easiest first, without repeats", () => {
    const list = choosePrompts(6, [1, 2], ["squares", "factor"], [], mulberry32(2));
    const from = list.map((p) => BANK.find((b) => b.id === p.id)!);
    expect(from.every((p) => p.tier < 3 && ["squares", "factor"].includes(p.category))).toBe(true);
    expect(from.map((p) => p.tier)).toEqual(from.map((p) => p.tier).sort());
    const many = choosePrompts(12, [1], ["squares"], [], mulberry32(2));
    expect(new Set(many.map((p) => p.id)).size).toBe(12);
    expect(choosePrompts(12, [1, 2, 3], CATEGORIES, [], mulberry32(1))).toHaveLength(12);
  });
  it("can be the teacher's own, if they check out", () => {
    const ok = readCustom("2(n+1) = 2n+2 | 2n+1 | 3n ; x*x = x^2");
    expect(ok.problems).toEqual([]);
    expect(ok.prompts).toMatchObject([
      { expression: "2(n + 1)", answer: "2n + 2", variable: "n", mistakes: [{ expr: "2n + 1" }, { expr: "3n" }] },
      { expression: "x · x", answer: "x²" },
    ]);
    const bad = (s: string) => {
      const r = readCustom(s);
      expect(r.prompts).toEqual([]);
      return r.problems[0];
    };
    expect(bad("3(x-2) = 3x-2")).toMatch(/isn't equal/);
    expect(bad("3x - 2 = 3*x-2")).toMatch(/different way/);
    expect(bad("1/x = x")).toMatch(/divide by numbers/);
    expect(bad("sin(x) = x")).toMatch(/only letter/);
    expect(bad("3x")).toMatch(/expression = answer/);
    expect(bad("2x+2x = 4x | 4*x")).toMatch(/actually equal/);
    expect(readCustom("").prompts).toEqual([]);
  });
});

describe("the debrief", () => {
  it("remembers what happened, with questions about it", () => {
    const t = new Table({ config: { rounds: 1 } }).to("write");
    t.fake("p1", "3x-2").fake("p2", "x^2+x-6").fake("p3", "5x-10").fake("p4", "-2+3x");
    t.to("vote").voteFor("p1", "p2").voteFor("p2", "p1").voteFor("p3", "p1").voteFor("p4", "real").to("debrief");
    const d = t.host.debrief!;
    expect(d.topFake).toMatchObject({ votes: 2, names: expect.arrayContaining(["Name 1", "Name 4"]) });
    expect(d.mostFooled).toMatchObject({ times: 1 });
    expect(d.museum).toMatchObject([{ text: "3x − 2", count: 2 }]);
    expect(d.prompts).toMatchObject([{ found: 1, votes: 4 }]);
    expect(d.questions.some((q) => /both match .* at x = 2/.test(q))).toBe(true);
    const csv = toCsv(d.history);
    expect(csv).toContain('"Name 2"');
    expect(csv).not.toMatch(/p1|"[=+@-]/);
  });
});

describe("whole games with bots", () => {
  it("play out the same way for the same seed, and leak nothing", () => {
    for (const [seed, players, teams] of [
      [1, 3, 0],
      [2, 7, 0],
      [3, 12, 4],
      [4, 30, 0],
    ]) {
      const run = () => playThrough(game, { seed, players, ...(teams && { teams }) });
      const a = run();
      expect(run()).toEqual(a);
      for (const s of Object.values(a.scores)) expect(s).toBeGreaterThanOrEqual(0);
      expect((a.state as State).history).toHaveLength(6);
      expect((a.state as State).history.some((r) => r.fakes.length > 0)).toBe(true);
    }
  }, 60_000);
  it("turns away some of the bots' fakes", () => {
    let rejected = 0;
    for (let seed = 0; seed < 10; seed++) {
      const t = new Table({ seed, players: 1, config: { practice: true, bots: 12 } }).to("write");
      for (let i = 0; i < 60; i++) t.wait(250);
      rejected += t.host.tiles.reduce((sum, x) => sum + x.rejected, 0);
      expect(t.host.tiles.filter((x) => x.bot && x.status !== "thinking").length).toBeGreaterThan(6);
    }
    expect(rejected).toBeGreaterThan(0);
  });
  it("fits a class of 40 in the size limit", () => {
    expect(
      playThrough(game, { seed: 9, players: 40, config: { rounds: 2, podSize: 8, maxOptions: 9 } }).biggestView,
    ).toBeLessThan(7000);
  }, 60_000);
});

describe("untrusted input", () => {
  it("is refused or cleaned", () => {
    for (const raw of [
      null,
      3,
      "x",
      {},
      { type: "vote", round: 1, card: -1 },
      { type: "test", round: 1, x: 6 },
      { type: "test", round: 1, x: 0.5 },
      { type: "submit", round: 1, text: 5 },
      { type: "submit", round: 1, text: "x".repeat(101) },
      { type: "lock" },
      { type: "boom", round: 1 },
    ])
      expect(game.parseAction(raw)).toBeNull();
    expect(game.parseAction({ type: "lock", round: 1, extra: "x" })).toEqual({ type: "lock", round: 1 });
  });
});
