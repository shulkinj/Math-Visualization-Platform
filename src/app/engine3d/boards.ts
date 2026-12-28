import {
  appear,
  beat,
  type Box,
  bump,
  type Cell,
  cellsUnder,
  type Direction,
  DIRECTIONS,
  delay,
  dock,
  fall,
  keys,
  parallel,
  pick,
  roll,
  rollAndSettle,
  rollBox,
  type Scene,
  sequence,
  solidFrom,
  standingBox,
  tileId,
  type TilesEntity,
  type Timeline,
} from "../../core/engine3d";
import { FLOORS } from "../../components/stage3d";
import { C, MANIM } from "../../theme/colors";

/** Made-up boards for trying out the engine. Not a game: the rules here are only what it takes to show each effect. */
export interface Play {
  scene: Scene;
  timeline: Timeline | null;
}

const at = (c: Cell) => `${c.x},${c.y}`;
const SIZE = 12;
const START: Cell = { x: 2, y: 2 };
const GOAL: Cell = { x: 9, y: 8 };
const HOLES = new Set(["5,5", "6,5", "5,6", "6,6", "9,3", "10,3", "2,8", "2,9"]);
const FRAGILE = new Set(["4,2", "5,2", "4,3", "5,3", "8,6", "9,6", "3,6", "3,7"]);

const kindAt = (c: Cell) => (at(c) === at(GOAL) ? "goal" : FRAGILE.has(at(c)) ? "fragile" : "plain");
const cells = (width: number, height: number) =>
  Array.from({ length: width * height }, (_, i) => ({ x: i % width, y: Math.floor(i / width) }));

const FLOOR: TilesEntity = {
  id: "floor",
  kind: "tiles",
  kinds: FLOORS,
  tiles: cells(SIZE, SIZE).flatMap((c) => (HOLES.has(at(c)) ? [] : [{ ...c, kind: kindAt(c) }])),
};

const inside = (c: Cell, width = SIZE, height = SIZE) => c.x >= 0 && c.y >= 0 && c.x < width && c.y < height;

export const startBox = () => standingBox(START);

const labScene = (box: Box): Scene => [
  FLOOR,
  solidFrom("block", box),
  { id: "goal", kind: "beacon", transform: { position: [GOAL.x, 0, -GOAL.y] }, material: { color: C.GREEN } },
  { id: "score", kind: "label", text: "+10", tex: true, size: 34, material: { color: C.YELLOW, opacity: 0 } },
  { id: "name", kind: "label", text: "\\text{goal}", tex: true, size: 15, transform: { position: [GOAL.x, 2.7, -GOAL.y] }, material: { color: C.GREEN } }, // prettier-ignore
];

export const labStart = (): Play & { box: Box } => ({ box: startBox(), scene: labScene(startBox()), timeline: null });

export type Turn = Play & { box: Box; said: string };

/** One press of an arrow: a roll, a bump on the edge, a fall through a hole or a fragile tile, or a dock at the goal. */
export function press(box: Box, direction: Direction, seed: number): Turn {
  const next = rollBox(box, direction);
  const under = cellsUnder(next);
  const done = (to: Box, timeline: Timeline, said: string): Turn => ({ box: to, scene: labScene(to), timeline, said });
  if (!under.every((c) => inside(c))) return done(box, bump("block", box, direction, seed), "bump");

  const back = startBox();
  const again = beat("again", appear("block", back));
  const standing = under.length === 1;
  const breaks = standing && kindAt(under[0]) === "fragile";
  if (breaks || under.some((c) => HOLES.has(at(c)))) {
    const crumble = breaks
      ? [
          keys(tileId("floor", under[0]), "position", [
            { t: 0, value: [under[0].x, 0, -under[0].y] },
            { t: 0.8, value: [under[0].x, -6, -under[0].y], ease: "fall" },
          ]),
          keys(tileId("floor", under[0]), "opacity", [
            { t: 0, value: 1 },
            { t: 0.8, value: 0 },
            { t: 1.2, value: 0 },
            { t: 1.5, value: 1 },
          ]),
        ]
      : [];
    const drop = beat("fall", parallel(sequence(fall("block", next, direction), again), ...crumble));
    return done(back, sequence(roll("block", box, direction), drop), breaks ? "the tile broke" : "fell");
  }
  const move = rollAndSettle("block", box, direction);
  if (standing && at(under[0]) === at(GOAL)) return done(back, sequence(move, dockAt(next, seed), again), "docked");
  return done(next, move, standing ? "standing" : "lying");
}

const dockAt = (box: Box, seed: number) =>
  beat("dock", dock("block", box, { beacon: "goal", label: "score", color: C.GREEN, seed }));

/** Each effect by itself, wherever the block is. */
export function show(effect: "bump" | "fall" | "dock", box: Box, seed: number): Turn {
  if (effect === "bump") return { box, scene: labScene(box), timeline: bump("block", box, "east", seed), said: "bump" };
  const back = startBox();
  const first = effect === "fall" ? fall("block", box, "east") : dockAt(box, seed);
  const timeline = sequence(first, beat("again", appear("block", back)));
  return { box: back, scene: labScene(back), timeline, said: effect === "fall" ? "fell" : "docked" };
}

// ---- Blocks that wander by themselves ----

const COLORS = [
  { color: MANIM.BLUE_D, edge: MANIM.BLUE_A },
  { color: MANIM.RED_D, edge: MANIM.RED_A },
  { color: MANIM.GREEN_D, edge: MANIM.GREEN_A },
  { color: MANIM.PURPLE_C, edge: MANIM.PURPLE_A },
];

export interface Crowd extends Play {
  floor: TilesEntity;
  width: number;
  height: number;
  boxes: Box[];
}

const crowdScene = (floor: TilesEntity, boxes: Box[]): Scene => [
  floor,
  ...boxes.map((b, i) => solidFrom(`block${i}`, b, COLORS[i % COLORS.length])),
  { id: "goal", kind: "beacon", transform: { position: [1, 0, -1] } },
];

export function crowd(width: number, height: number, blocks: number): Crowd {
  const floor: TilesEntity = {
    id: "floor",
    kind: "tiles",
    kinds: FLOORS,
    tiles: cells(width, height).map((c) => ({ ...c, kind: (c.x * 7 + c.y * 5) % 23 === 0 ? "fragile" : "plain" })),
  };
  const columns = Math.ceil(Math.sqrt(blocks));
  const boxes = Array.from({ length: blocks }, (_, i) =>
    standingBox({
      x: Math.floor(((i % columns) + 0.5) * (width / columns)),
      y: Math.floor((Math.floor(i / columns) + 0.5) * (height / Math.ceil(blocks / columns))),
    }),
  );
  return { floor, width, height, boxes, scene: crowdScene(floor, boxes), timeline: null };
}

/** Rolls every block one way or another, not quite together, keeping them apart. */
export function wander(c: Crowd, rand: () => number): Crowd {
  const taken = new Set(c.boxes.flatMap((b) => cellsUnder(b).map(at)));
  const parts: Timeline[] = [];
  const boxes = c.boxes.map((box, i) => {
    const choices = DIRECTIONS.filter((d) => {
      const own = new Set(cellsUnder(box).map(at));
      return cellsUnder(rollBox(box, d)).every((x) => inside(x, c.width, c.height) && (own.has(at(x)) || !taken.has(at(x)))); // prettier-ignore
    });
    if (!choices.length) return box;
    const direction = pick(rand, choices);
    const next = rollBox(box, direction);
    for (const x of cellsUnder(next)) taken.add(at(x));
    parts.push(delay(rollAndSettle(`block${i}`, box, direction), rand() * 0.25));
    return next;
  });
  return { ...c, boxes, scene: crowdScene(c.floor, boxes), timeline: parallel(...parts) };
}
