import { describe, expect, it } from "vitest";
import { packZone, run, tally, ZONE } from "../../core/life";
import { highlightsOf, quietOnes, storiesOf } from "./debrief";
import { colorsOf, cornerOf, FIRST, plant } from "./layout";
import { Table } from "./table";

/** A 2 by 2 board with these placements and no wild cells. */
function made(...planted: number[][]) {
  const places = [0, 1, 2, 3].map((p) => (p < planted.length ? p : -1));
  const roster = planted.map((_, i) => [`P${i}`, i, 0] as [string, number, number]);
  const view = { cols: 2, rows: 2, places, roster };
  const start = plant({ ...view, planted: places.map((p) => packZone(planted[p] ?? [])), wild: packZone([]) });
  return {
    view,
    frames: run(
      start,
      colorsOf(places, (s) => s),
      30,
    ),
  };
}
const at = (x: number, y: number) => y * ZONE + x;
const BLOCK = [at(2, 2), at(3, 2), at(2, 3), at(3, 3)];
const BLINKER = [at(2, 2), at(3, 2), at(4, 2)];
/** Heads right and down, into the next zone. */
const GLIDER = [at(5, 3), at(6, 4), at(4, 5), at(5, 5), at(6, 5)];

describe("quiet patterns", () => {
  it("finds a block, but not a blinker", () => {
    const { view, frames } = made(BLINKER, BLOCK);
    const { x, y } = cornerOf(view, 1);
    expect(quietOnes(frames)).toEqual([{ place: 1, name: "block", size: 4, since: 0, x: x + 2, y: y + 2 }]);
  });
  it("knows the common ones, whichever way they're turned", () => {
    const boat = [at(2, 2), at(3, 2), at(2, 3), at(4, 3), at(3, 4)];
    const turned = boat.map((i) => at(7 - Math.floor(i / ZONE), i % ZONE));
    expect(quietOnes(made(boat, turned).frames).map((q) => q.name)).toEqual(["boat", "boat"]);
  });
});

describe("stories", () => {
  it("counts cells born in rivals' zones", () => {
    const { view, frames } = made(GLIDER, [], [], []);
    const [glider] = storiesOf(view, frames);
    expect(glider).toMatchObject({ start: 5, end: 5 });
    expect(glider.away).toBeGreaterThan(0);
    expect(storiesOf(view, made(BLOCK, [], [], []).frames)[0]).toEqual({
      start: 4,
      end: 4,
      most: 4,
      mostAt: 0,
      away: 0,
    });
  });
  it("adds up to the scores the game gives", () => {
    const t = new Table({ players: 7, config: { colors: "off" } }).to("place");
    for (const p of t.state.players) t.place(p.id, t.free(8, p.seat * 4));
    const v = t.host;
    const frames = run(
      plant({ ...v, planted: v.planted! }),
      colorsOf(v.places, (s) => v.roster[s][1]),
      v.generations,
    );
    expect(storiesOf(v, frames).map((s) => s.end)).toEqual(t.state.last!.held);
    expect(tally(frames[30], FIRST + v.places.length - 1).slice(FIRST)).toEqual(t.state.last!.held);
  });
});

describe("highlights", () => {
  it("say something for any board, even an empty one", () => {
    for (const board of [made(BLOCK, BLINKER, GLIDER), made([], [])]) {
      const { highlights, questions } = highlightsOf(board.view, board.frames);
      expect(highlights.length).toBeGreaterThan(0);
      expect(questions.length).toBeGreaterThan(2);
      for (const h of highlights) expect(h.generation).toBeLessThanOrEqual(30);
    }
    const { highlights } = highlightsOf(...(Object.values(made(BLOCK, BLINKER)) as [never, never]));
    expect(highlights.map((h) => h.text)).toContain("P0's block hasn't changed since generation 0.");
  });
});
