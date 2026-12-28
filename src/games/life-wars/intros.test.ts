import { describe, expect, it } from "vitest";
import { packZone, WILD, type Board } from "../../core/life";
import { EXAMPLES, neighbors, yourTurn } from "./intros";
import { FIRST } from "./layout";

const [block, blinker, glider, family] = EXAMPLES;
const live = ({ w, cells }: Board) => [...cells].flatMap((v, i) => (v ? [`${i % w},${Math.floor(i / w)}`] : []));

describe("the introduction tells the truth", () => {
  it("about the block", () => {
    const [before, after] = block.frames;
    expect(live(before)).toHaveLength(4);
    expect(after).toEqual(before);
    const n = neighbors(before);
    before.cells.forEach((v, i) => v && expect(n[i]).toBe(3));
  });
  it("about the blinker, which is back where it began after two generations", () => {
    const [a, b] = blinker.frames;
    expect(live(a)).toEqual(["1,2", "2,2", "3,2"]);
    expect(live(b)).toEqual(["2,1", "2,2", "2,3"]);
    // The loop goes from the last one shown back to the first.
    const n = neighbors(b);
    a.cells.forEach((v, i) => expect(!!v).toBe(n[i] === 3 || (n[i] === 2 && !!b.cells[i])));
  });
  it("about the glider, which loops smoothly", () => {
    const at = (g: number) => live(glider.frames[g % 32]);
    const moved = (by: number) => at(0).map((t) => t.split(",").map((n) => (Number(n) + by) % 8).join(",")).sort(); // prettier-ignore
    for (const steps of [1, 2, 7]) expect(at(4 * steps).sort()).toEqual(moved(steps));
    expect(glider.frames).toHaveLength(32);
  });
  it("about whose a new cell is", () => {
    const [before, after] = family.frames;
    const born = [...after.cells].flatMap((v, i) => (v && !before.cells[i] ? [v] : []));
    expect(born).toEqual([FIRST, WILD]);
    expect(live(before).every((c) => live(after).includes(c))).toBe(true);
  });
  it("about this game's own settings", () => {
    const { text, frames } = yourTurn({ cells: 6, generations: 50, wild: packZone([9, 20]) });
    expect(text.join(" ")).toMatch(/up to 6 cells.*50 generations.*wild/);
    expect(live(frames[0])).toEqual(["1,1", "4,2"]);
    expect(yourTurn({ cells: 6, generations: 50, wild: packZone([]) }).text.join()).not.toContain("wild");
  });
});
