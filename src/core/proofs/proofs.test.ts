import { describe, expect, it } from "vitest";
import {
  circles,
  dropCard,
  emptyPlacing,
  firstLoose,
  isFull,
  isWhole,
  knownFor,
  proofProblem,
  removeCard,
  toggleCard,
  wrongPlaces,
  type Fact,
  type Placing,
  type Proof,
} from ".";

/** Shaking hands: every handshake uses two hands, so the count of hands shaken is even. */
const HANDS: Proof = {
  id: "hands",
  goal: "The number of hands shaken is even",
  proves: "hands-even",
  steps: [
    { id: "two", says: "Each handshake uses two hands.", needs: [], uses: ["people-have-hands"] },
    { id: "count", says: "Count hands one handshake at a time.", needs: [] },
    { id: "pairs", says: "So the count goes up by 2 each time.", needs: ["two", "count"] },
    { id: "even", says: "Counting by 2 from 0 only reaches even numbers.", needs: ["pairs"] },
  ],
  flaws: [{ id: "tried", insteadOf: "pairs", says: "It was even at my last party.", kind: "examples" }],
};
const FACTS: Fact[] = [
  { id: "people-have-hands", says: "People shake one hand each." },
  { id: "hands-even", says: "The number of hands shaken is even." },
];

describe("putting steps in order", () => {
  it("accepts every logical order, not only the written one", () => {
    expect(isWhole(HANDS.steps, ["two", "count", "pairs", "even"])).toBe(true);
    expect(isWhole(HANDS.steps, ["count", "two", "pairs", "even"])).toBe(true);
  });
  it("finds the first step that doesn't follow", () => {
    expect(firstLoose(HANDS.steps, ["two", "pairs", "count", "even"])).toBe(1);
    expect(firstLoose(HANDS.steps, ["even", "two", "count", "pairs"])).toBe(0);
    expect(firstLoose(HANDS.steps, ["two", "two"])).toBe(1);
    expect(firstLoose(HANDS.steps, ["two", "tried"])).toBe(1);
  });
  it("doesn't call half a proof whole", () => {
    expect(firstLoose(HANDS.steps, ["two", "count"])).toBeNull();
    expect(isWhole(HANDS.steps, ["two", "count"])).toBe(false);
  });
});

describe("finding what's wrong in a proof", () => {
  it("blames the flaw, and not the steps that rest on it", () => {
    expect(wrongPlaces(HANDS, ["two", "count", "tried", "even"])).toEqual([2]);
    expect(wrongPlaces(HANDS, ["two", "count", "pairs", "even"])).toEqual([]);
  });
  it("blames a step that comes too early", () => {
    expect(wrongPlaces(HANDS, ["two", "pairs", "count", "even"])).toEqual([1]);
  });
});

describe("checking how proofs are written", () => {
  it("passes a good one", () => expect(proofProblem(HANDS)).toBeNull());
  it("notices a step nothing needs, and one before what it needs", () => {
    const [two, count, pairs, even] = HANDS.steps;
    expect(proofProblem({ ...HANDS, steps: [two, count, pairs, { ...even, needs: [] }] })).toMatch(/nothing needs/);
    expect(proofProblem({ ...HANDS, steps: [pairs, two, count, even] })).toMatch(/comes before/);
  });
  it("finds circles", () => {
    expect(circles(FACTS, [HANDS])).toEqual([]);
    expect(circles([...FACTS].reverse(), [HANDS])).toEqual(["hands uses people-have-hands, which comes later"]);
    const [first, ...rest] = HANDS.steps;
    const itself = { ...HANDS, steps: [{ ...first, uses: ["hands-even"] }, ...rest] };
    expect(circles(FACTS, [itself])).toEqual(["hands uses hands-even, which comes later"]);
    expect(circles([], [HANDS])[0]).toMatch(/isn't on the list/);
  });
  it("lists what a proof may use", () =>
    expect(knownFor(FACTS, HANDS).map((f) => f.id)).toEqual(["people-have-hands"]));
});

describe("placing cards", () => {
  const click = (placing: Placing, ...cards: number[]) => cards.reduce(toggleCard, placing);
  it("fills the first empty space, and leaves a gap when one comes out", () => {
    const three = click(emptyPlacing(3), 2, 0, 1);
    expect(three).toEqual([2, 0, 1]);
    expect(isFull(three)).toBe(true);
    expect(click(three, 0)).toEqual([2, null, 1]);
    expect(click(three, 3)).toEqual(three); // no room
  });
  it("lets two cards change places with clicks alone", () => {
    expect(click([2, 0, 1], 2, 0, 0, 2)).toEqual([0, 2, 1]);
  });
  it("swaps when a card is dropped on another", () => {
    expect(dropCard([2, 0, 1], 1, 0)).toEqual([1, 0, 2]);
    expect(dropCard([null, 0, 1], 0, 0)).toEqual([0, null, 1]);
    expect(removeCard([2, 0, 1], 0)).toEqual([2, null, 1]);
  });
  it("makes room for a new card without losing one", () => {
    expect(dropCard([2, null, null], 1, 0)).toEqual([1, 2, null]);
    expect(dropCard([null, 2, 0, null], 1, 2)).toEqual([null, 2, 1, 0]);
    expect(dropCard([null, 2, 0, 3], 1, 2)).toEqual([2, 0, 1, 3]);
    expect(dropCard([2, 0], 1, 0)).toEqual([1, 0]); // full, so it takes that place
  });
});
