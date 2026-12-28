import { describe, expect, it } from "vitest";
import { finish, packZone, run, tally, unpackZone, WILD, ZONE } from "../../core/life";
import { LIMITS } from "../../multiplayer/protocol";
import { findLeak } from "../../multiplayer/testing/leaks";
import { playThrough } from "../../multiplayer/testing/playthrough";
import game from "./index";
import { boardSize, colorsOf, cornerOf, EMPTY, FIRST, gridFor, PITCH, placeAt, plant } from "./layout";
import { parseAction, scores } from "./rules";
import { generationAt, runMs } from "./show";
import { groupScores, type Phase } from "./state";
import { Table } from "./table";
import { readPlacement } from "./views";

const BLOCK = [0, 1, 8, 9];
/** The first player's cells, as they see them. */
const mine = (t: Table) => unpackZone(readPlacement(t.view("p1").mine!).cells);

describe("whole games", () => {
  it("keep every platform rule, for 2 to 40 players", () => {
    for (const players of [2, 3, 5, 7, 8, 13, 24, 40]) {
      const options = { seed: players, players, config: { rounds: 2 } };
      const a = playThrough(game, options);
      expect(a.biggestView).toBeLessThan(LIMITS.messageBytes / 2);
      expect(playThrough(game, options)).toEqual(a);
    }
  });
  it("keep them with every option, and with teams from the lobby", () => {
    for (const colors of ["off", "2", "3", "4", "5", "6"])
      playThrough(game, { seed: 3, players: 9, config: { rounds: 2, colors } });
    playThrough(game, { seed: 4, players: 11, teams: 3, config: { rounds: 2, generations: "50", cells: 12, wild: 5 } });
    playThrough(game, { seed: 5, players: 4, config: { rounds: 1, generations: "20", cells: 5, wild: 0, tests: "unlimited", autoAdvance: true } }); // prettier-ignore
  });
  it("end after many different seeds", () => {
    for (let seed = 100; seed < 130; seed++)
      playThrough(game, { seed, players: 2 + (seed % 9), config: { rounds: 2 } });
  });
});

describe("the board", () => {
  it("has a place for everyone, wider than tall, and never fewer than 2 by 2", () => {
    for (let n = 2; n <= 40; n++) {
      const { cols, rows } = gridFor(n);
      expect(cols * rows).toBeGreaterThanOrEqual(n);
      expect(Math.min(cols, rows)).toBeGreaterThanOrEqual(2);
      expect(cols / rows).toBeLessThan(2.6);
      expect(cols * rows - n).toBeLessThanOrEqual(Math.max(2, n / 6));
    }
    expect(gridFor(40)).toEqual({ cols: 8, rows: 5 });
  });
  it("puts zones 12 apart with a gap of 4, all the way around", () => {
    const grid = { cols: 3, rows: 2 };
    const { w, h } = boardSize(grid);
    const places = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => placeAt(grid, x, y)));
    for (let place = 0; place < 6; place++) {
      const { x, y } = cornerOf(grid, place);
      expect(places[y][x]).toBe(place);
      expect(places[y + ZONE - 1][x + ZONE - 1]).toBe(place);
      expect(places.flat().filter((p) => p === place)).toHaveLength(ZONE * ZONE);
    }
    expect(cornerOf(grid, 1).x - cornerOf(grid, 0).x).toBe(PITCH);
    expect(cornerOf(grid, 0).x + w - (cornerOf(grid, 2).x + ZONE)).toBe(PITCH - ZONE);
  });
  it("plants everyone's cells and the same wild cells in every zone, but nothing in an empty place", () => {
    const planting = { cols: 2, rows: 2, places: [1, EMPTY, 0, 2], planted: [BLOCK, BLOCK, [63], []].map(packZone), wild: packZone([20, 30]) }; // prettier-ignore
    const count = tally(plant(planting), FIRST + 3);
    expect(count[WILD]).toBe(6);
    expect(count.slice(FIRST)).toEqual([4, 0, 1, 0]);
  });
  it("deals new wild cells and new places each round, with wild cells in the middle", () => {
    const t = new Table({ players: 12, config: { rounds: 8 } }).to("place");
    const seen = { wild: new Set<string>(), places: new Set<string>() };
    for (let round = 1; round <= 8; round++) {
      t.to("place", round);
      const wild = unpackZone(t.state.wild)!;
      expect(wild).toHaveLength(3);
      for (const i of wild) for (const c of [i % ZONE, Math.floor(i / ZONE)]) expect(c >= 1 && c <= 6).toBe(true);
      expect(t.state.places.filter((p) => p !== EMPTY).sort((a, b) => a - b)).toEqual([...Array(12).keys()]);
      seen.wild.add(t.state.wild);
      seen.places.add(t.state.places.join());
    }
    expect(seen.wild.size).toBe(8);
    expect(seen.places.size).toBe(8);
  });
});

describe("the introduction", () => {
  it("ends once everyone connected is ready", () => {
    const t = new Table();
    t.act("p1", { type: "ready", phase: "intro" }).act("p2", { type: "ready", phase: "intro" });
    expect(t.host.done).toEqual([2, 3]);
    expect(t.state.phase).toBe("intro");
    t.leave("p3");
    expect(t.state.phase).toBe("place");
  });
  it("gives a zone in round 1 to anyone who joins during it", () => {
    const t = new Table().join("p4").to("place");
    expect(t.view("p4").playing).toBe(true);
  });
});

describe("moving on after a run", () => {
  it("is up to the teacher", () => {
    const t = new Table().to("review");
    expect(t.state.endsAt).toBeNull();
    expect(t.view("p1").ready).toBeNull();
    for (const id of ["p1", "p2", "p3"]) t.act(id, { type: "ready", phase: "review" });
    expect(t.state.phase).toBe("review");
  });
  it("is up to the players when rounds start by themselves, so a solo game never gets stuck", () => {
    const t = new Table({ config: { autoAdvance: true, rounds: 1 } }).to("review");
    const all = (phase: Phase) => ["p1", "p2", "p3"].forEach((id) => t.act(id, { type: "ready", phase }));
    all("intro"); // too late to count
    expect(t.host.done).toEqual([0, 3]);
    all("review");
    expect(t.state.phase).toBe("final");
    expect(t.host.done).toEqual([0, 3]);
    all("final");
    expect(t.state.phase).toBe("over");
  });
});

describe("awards", () => {
  it("come at the end, from what happened in every round", () => {
    const t = new Table({ players: 4, config: { colors: "off", rounds: 2 } });
    const held: number[][] = [];
    for (const round of [1, 2]) {
      t.to("place", round);
      for (const p of t.state.players) t.place(p.id, t.free(8, p.seat * 5 + round));
      t.to("review", round);
      held.push(t.state.players.map((p) => t.state.last!.held[t.state.places.indexOf(p.seat)]));
      expect(t.host.awards).toBeUndefined();
    }
    t.to("final");
    const { players } = t.state;
    expect(players.map((p) => p.best)).toEqual(players.map((_, i) => Math.max(held[0][i], held[1][i])));
    expect(players.map((p) => p.rise)).toEqual(players.map((_, i) => Math.max(0, held[1][i] - held[0][i])));
    const most = Math.max(...held.flat());
    const [bloom] = t.host.awards!;
    expect(bloom[0]).toBe("Full Bloom");
    expect(bloom[1]).toContain(`${most} cell`);
    expect(bloom[2]).toEqual(players.filter((p) => p.best === most).map((p) => p.seat));
    expect(t.view("p1").awards).toEqual(t.host.awards);
  });
  it("aren't given for nothing", () => {
    expect(new Table({ config: { wild: 0 } }).to("final").host.awards).toEqual([]);
  });
});

describe("placing", () => {
  const start = (setup = {}) => new Table({ config: { colors: "off" }, ...setup }).to("place");

  it("starts the run as soon as everyone is in, and lets anyone change their mind before that", () => {
    const t = start();
    t.place("p1", t.free(8)).place("p2", t.free(8, 20));
    expect(t.host.done).toEqual([2, 3]);
    t.place("p1", t.free(4));
    expect(mine(t)).toHaveLength(8); // locked, so nothing changed
    t.act("p1", { type: "unlock", round: 1 });
    expect(t.view("p1").locked).toBe(false);
    t.place("p1", t.free(4)).place("p3", []);
    expect(t.state.phase).toBe("run");
  });
  it("counts whatever is there when time runs out", () => {
    const t = start();
    t.place("p1", t.free(6), "draft").wait(89_999);
    expect(t.state.phase).toBe("place");
    t.wait(1);
    expect(t.state.phase).toBe("run");
    expect(unpackZone(t.state.last!.planted[t.state.places.indexOf(0)])).toHaveLength(6);
  });
  it("refuses too many cells and wild cells, and says why", () => {
    const t = start();
    t.place("p1", t.free(9)).place("p1", unpackZone(t.state.wild)!);
    expect(t.view("p1").locked).toBe(false);
    expect(t.notes).toEqual(["You can place 8 cells at most.", "Wild cells are in the way there."]);
    t.act("p1", { type: "lock", round: 2, cells: packZone(t.free(3)) });
    expect(t.view("p1").locked).toBe(false);
  });
  it("ignores anything that isn't a placement", () => {
    const cells = packZone([1, 2, 3]);
    expect(parseAction({ type: "lock", round: 1, cells, extra: 1 })).toEqual({ type: "lock", round: 1, cells });
    for (const bad of [
      null,
      3,
      {},
      { type: "lock", round: 1 },
      { type: "lock", round: 1.5, cells },
      { type: "lock", round: 1, cells: [1, 2] },
      { type: "lock", round: 1, cells: "zzz" },
      { type: "lock", round: 1, cells: packZone(Array.from({ length: 13 }, (_, i) => i)) },
      { type: "win", round: 1, cells },
    ])
      // prettier-ignore
      expect(parseAction(bad)).toBeNull();
  });
  it("shows a placement to nobody else, or only to teammates once it's locked in", () => {
    const t = start({ players: 4, teams: ["A", "A", "B", "B"] });
    const cells = t.free(7);
    const secret = packZone(cells);
    const sees = () => ["p2", "p3", "p4"].filter((id) => JSON.stringify(t.view(id)).includes(secret));
    t.place("p1", cells, "draft");
    expect(sees()).toEqual([]);
    t.place("p1", cells);
    expect(sees()).toEqual(["p2"]);
    expect(JSON.stringify(t.host)).not.toContain(secret);
    t.to("run");
    expect(sees()).toEqual(["p2", "p3", "p4"]);
  });
  it("isn't fooled when a rival happens to choose the same cells as a teammate", () => {
    const t = start({ players: 4, teams: ["A", "A", "B", "B"] });
    const ids = t.state.players.map((p) => p.id);
    const leak = () => findLeak(game, t.state, ids, "p1", JSON.stringify(t.view("p1")));
    t.place("p3", t.free(8));
    expect(leak(), "with only the rival in").toBeNull();
    t.place("p2", t.free(8));
    expect(t.view("p1").mates).toHaveLength(1);
    expect(leak(), "with the teammate in too").toBeNull();
  });
});

describe("the run", () => {
  const played = (setup = {}) => {
    const t = new Table({ players: 6, config: { colors: "off" }, ...setup }).to("place");
    t.state.players.forEach((p, i) => t.place(p.id, t.free(8, i * 5)));
    return t;
  };
  it("scores the cells everyone holds at the end, which any device can work out", () => {
    const t = played();
    expect(t.state.phase).toBe("run");
    expect(Object.values(scores(t.state))).toEqual([0, 0, 0, 0, 0, 0]);
    const v = t.view("p2");
    const boards = run(plant({ ...v, planted: v.planted! }), colorsOf(v.places, (seat) => v.roster[seat][1]), v.generations); // prettier-ignore
    const count = tally(boards[30], FIRST + v.places.length - 1);
    t.wait(runMs(30));
    expect(t.state.phase).toBe("review");
    v.places.forEach((seat, place) => {
      if (seat !== EMPTY) expect(t.state.players[seat].score).toBe(count[place + FIRST]);
    });
    expect(count[WILD]).toBe(t.state.last!.wildHeld);
  });
  it("adds up over the rounds, for players and their teams", () => {
    const t = new Table({ players: 9, config: { rounds: 3 } });
    let total = 0;
    for (let round = 1; round <= 3; round++) {
      t.to("place", round);
      for (const p of t.state.players) t.place(p.id, t.free(8, p.seat * 3));
      t.to("review", round);
      total += t.state.last!.held.reduce((a, b) => a + b, 0);
    }
    expect(t.state.groups.map((g) => g.team)).toEqual(["Comets", "Foxes", "Owls", "Rockets"]);
    expect(Object.values(scores(t.state)).reduce((a, b) => a + b, 0)).toBe(total);
    expect(groupScores(t.state).reduce((a, b) => a + b, 0)).toBe(total);
    expect(t.host.groups.map(([score]) => score)).toEqual(groupScores(t.state));
    t.skip();
    expect(t.state.phase).toBe("final");
  });
  it("scores a run that was stopped partway, but not a placement", () => {
    const t = played().send({ type: "host", command: "end" });
    expect(t.state.phase).toBe("over");
    expect(Object.values(scores(t.state)).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    const early = new Table().to("place").place("p1", [0]).send({ type: "host", command: "end" });
    expect(Object.values(scores(early.state))).toEqual([0, 0, 0]);
  });
  it("gives colors, not credit, the say: teammates count as one color", () => {
    const t = new Table({ players: 6, teams: ["A", "B", "A", "B", "A", "B"] }).to("place");
    t.state.players.forEach((p, i) => t.place(p.id, t.free(8, i * 5)));
    const { last } = t.state;
    const teams = colorsOf(last!.places, (seat) => t.state.players[seat].group);
    // The same board with one number for each team instead of each player.
    const board = plant(last!);
    const merged = { ...board, cells: board.cells.map((v) => (v < 2 ? v : teams[v] + 1)) };
    const end = tally(finish(merged, [-1, 0, 1, 2], 30), 3);
    const held = [1, 2].map((g) => last!.held.reduce((sum, n, i) => sum + (teams[i + FIRST] === g ? n : 0), 0));
    expect(held).toEqual(end.slice(2));
  });
  it("shows every generation once, in order, slowly at first", () => {
    for (const generations of [20, 30, 50]) {
      const seen = Array.from({ length: runMs(generations) }, (_, ms) => generationAt(ms, generations));
      expect([...new Set(seen)]).toEqual(Array.from({ length: generations + 1 }, (_, g) => g));
      expect(seen).toEqual([...seen].sort((a, b) => a - b));
      expect(seen.filter((g) => g === 1).length).toBeGreaterThan(2 * seen.filter((g) => g === 15).length);
    }
    expect(runMs(30)).toBeGreaterThan(9_000);
    expect(runMs(30)).toBeLessThan(15_000);
  });
});

describe("coming and going", () => {
  it("someone late waits for the next board", () => {
    const t = new Table({ config: { colors: "off" } }).to("place").join("late");
    expect(t.view("late")).toMatchObject({ playing: false, group: 3 });
    expect(t.host.nextRound).toEqual(["Name late"]);
    t.place("late", t.free(3));
    expect(t.view("late").locked).toBe(false);
    for (const id of ["p1", "p2", "p3"]) t.place(id, t.free(8));
    expect(t.state.phase).toBe("run"); // nobody waits for them
    expect(t.to("place", 2).view("late").playing).toBe(true);
  });
  it("a late student joins their lobby team, or the smallest one", () => {
    const t = new Table({ players: 5, teams: ["A", "A", "A", "B", "B"] }).to("place");
    expect(t.join("x", false, "A").player("x").group).toBe(0);
    expect(t.join("y").player("y").group).toBe(1);
  });
  it("a refresh gives back the same cells, and nobody waits for someone offline", () => {
    const t = new Table({ config: { colors: "off" } }).to("place");
    const cells = t.free(5);
    t.place("p1", cells, "draft").leave("p1").join("p1", true);
    expect(mine(t)).toEqual(cells);
    t.place("p2", cells).place("p3", cells).leave("p1");
    expect(t.state.phase).toBe("run");
    expect(t.state.last!.held.length).toBe(t.state.places.length);
    expect(unpackZone(t.state.last!.planted[t.state.places.indexOf(0)])).toEqual(cells);
  });
  it("someone who leaves for good keeps the cells they placed, but gets no zone next round", () => {
    const t = new Table({ config: { colors: "off" } }).to("place");
    t.place("p1", BLOCK, "draft").leave("p1", true);
    t.to("run");
    expect(unpackZone(t.state.last!.planted[t.state.places.indexOf(0)])).toEqual(BLOCK);
    t.to("place", 2);
    expect(t.state.places).not.toContain(0);
    expect(scores(t.state)).not.toHaveProperty("p1");
    expect(t.join("p1", true).to("place", 3).view("p1").playing).toBe(true);
  });
  it("survives everyone leaving", () => {
    const t = new Table().to("place");
    for (const id of ["p1", "p2", "p3"]) t.leave(id, true);
    for (let i = 0; i < 20; i++) t.skip();
    expect(t.state.phase).toBe("over");
  });
});
