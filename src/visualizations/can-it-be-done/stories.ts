import type { Goal } from "./logic";

/* The words around each puzzle. The numbers change, and so do these. */

export interface PairStory {
  /** Everything a student needs to know. */
  rule: string;
  /** "handshake", and "handshakes". */
  one: string;
  many: string;
  /** What's being joined: "person", and "people". */
  each: string;
  all: string;
  names: readonly string[];
}
const PEOPLE = ["Ana", "Ben", "Cal", "Dee", "Eli", "Fay", "Gus"];
const LETTERS = ["A", "B", "C", "D", "E", "F", "G"];
export const PAIR_STORIES = {
  hands: {
    rule: "The number is how many handshakes each person wants, all with people in this group. Nobody shakes the same person's hand twice.",
    one: "handshake",
    many: "handshakes",
    each: "person",
    all: "people",
    names: PEOPLE,
  },
  games: {
    rule: "The number is how many games each player wants, all against players in this group. No two players meet twice.",
    one: "game",
    many: "games",
    each: "player",
    all: "players",
    names: PEOPLE,
  },
  roads: {
    rule: "The number is how many roads each town needs. A road joins two of these towns, and no two towns get a second road.",
    one: "road",
    many: "roads",
    each: "town",
    all: "towns",
    names: LETTERS,
  },
  cables: {
    rule: "The number is how many cables each computer needs. A cable joins two of these computers, and no two get a second cable.",
    one: "cable",
    many: "cables",
    each: "computer",
    all: "computers",
    names: LETTERS,
  },
} as const satisfies Record<string, PairStory>;
export type PairStoryId = keyof typeof PAIR_STORIES;

/** Each color has its own letter, so nobody has to tell the colors apart. */
export const COLORS = [
  { name: "red", letter: "R", fill: "#FF6480" },
  { name: "blue", letter: "B", fill: "#7BDFF2" },
  { name: "green", letter: "G", fill: "#86DF9C" },
  { name: "yellow", letter: "Y", fill: "#FCE38A" },
] as const;

export const GRAB_STORIES = {
  socks: { one: "sock", many: "socks", where: "in a dark drawer", place: "the drawer" },
  marbles: { one: "marble", many: "marbles", where: "in a bag", place: "the bag" },
  buttons: { one: "button", many: "buttons", where: "in a jar", place: "the jar" },
  pencils: { one: "pencil", many: "pencils", where: "in a deep box", place: "the box" },
} as const;
export type GrabStoryId = keyof typeof GRAB_STORIES;

/** What's wanted: "2 of the same color". */
export const goalSays = (goal: Goal) => ("alike" in goal ? `${goal.alike} of the same color` : "2 different colors");

/** "2 red, 1 blue and 3 green", without any there are none of. */
export function listColors(counts: readonly number[]): string {
  const parts = counts.flatMap((n, i) => (n ? [`${n} ${COLORS[i].name}`] : []));
  return parts.length < 2 ? (parts[0] ?? "nothing") : `${parts.slice(0, -1).join(", ")} and ${parts.at(-1)}`;
}
