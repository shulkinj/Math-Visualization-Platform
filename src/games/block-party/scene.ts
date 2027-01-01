/** The board as a 3D scene, and its moves as animation. All plain data, worked out from what a screen was sent. */
import { FLOORS, TILE } from "../../components/stage3d/look";
import { type Box, bump, cellToWorld, cue, delay, dock, type Entity, hingeToward, type Mark, parallel, rollAndSettle, rollBox, type Scene, solidFrom, standingBox, type TileKind, type Timeline, timeline } from "../../core/engine3d"; // prettier-ignore
import { C, MANIM } from "../../theme/colors";
import { type Block, type Board, DIRECTION, floorOf, roll, sameCell } from "./board";
import { LEAD_MS, TAIL_MS, TURN_MS } from "./rules";
import { type Mover, moversOf, type Run } from "./run";

/**
 * One for each block: a color and a picture, so nobody has to tell colors apart. Each picture looks the same after a
 * quarter turn, so a block's face never jumps between one turn and the next.
 */
const LOOKS: readonly { name: string; color: string; edge: string; mark: Mark; sign: string }[] = [
  { name: "Blue", color: "#2F6FB5", edge: MANIM.BLUE_B, mark: "circle", sign: "●" },
  { name: "Red", color: "#B53A55", edge: MANIM.RED_B, mark: "square", sign: "■" },
  { name: "Green", color: "#33804A", edge: MANIM.GREEN_B, mark: "plus", sign: "✚" },
  { name: "Purple", color: "#7D52B8", edge: MANIM.PURPLE_B, mark: "diamond", sign: "◆" },
];
const GRAY = { color: "#565B73", edge: "#A6ACC6", mark: "hatch" as Mark, sign: "▨" };

/** `mover` counts the students' blocks first, then the gray ones. */
export function lookOf(board: Board, mover: number) {
  const n = board.blocks.length;
  if (mover < n) return LOOKS[mover];
  return { ...GRAY, name: board.loops.length > 1 ? `Gray ${mover - n + 1}` : "Gray" };
}

const blockId = (i: number) => `block${i}`;
const goalId = (i: number) => `goal${i}`;

/** The engine's box for a block. */
export function boxOf({ x, y, orient }: Block): Box {
  if (orient === "stand") return standingBox({ x, y });
  return orient === "lieX" ? rollBox(standingBox({ x: x - 1, y }), "east") : rollBox(standingBox({ x, y: y - 1 }), "north"); // prettier-ignore
}

export interface SceneInput {
  board: Board;
  routes: readonly string[];
  /** Show everything as it is after this many turns. */
  turn: number;
  /** The block being planned. It stands out, and so does the rest of its route. */
  chosen?: number | null;
  /** These ran into something. */
  bumped?: readonly number[];
}

export function boardScene({ board, routes, turn, chosen = null, bumped = [] }: SceneInput): Scene {
  const kinds: Record<string, TileKind> = { plain: FLOORS.plain };
  board.blocks.forEach((_, i) => {
    const { edge, mark, name } = LOOKS[i];
    kinds[`goal${i}`] = { ...TILE, edge, mark, markColor: edge, label: `${name} goal` };
  });
  const scene: Entity[] = [
    {
      id: "floor",
      kind: "tiles",
      kinds,
      tiles: floorOf(board).map((c) => {
        const goal = board.blocks.findIndex((b) => sameCell(b.goal, c));
        return { ...c, kind: goal < 0 ? "plain" : `goal${goal}` };
      }),
    },
  ];
  const movers = moversOf(board, routes);
  const center = (b: Block, height: number): [number, number, number] => {
    const [x, , z] = boxOf(b).center;
    return [x, height, z];
  };

  // Where the gray blocks go, round and round.
  board.loops.forEach(({ route }, i) => {
    const m = movers[board.blocks.length + i];
    scene.push({
      id: `loop${i}`,
      kind: "path",
      points: Array.from({ length: route.length + 1 }, (_, t) => center(m.at(t)!, 0.1 + 0.02 * i)),
      width: 0.16,
      material: { color: GRAY.edge, emissive: 0.7, opacity: 0.85 },
    });
  });

  movers.forEach((m, i) => {
    const look = lookOf(board, i);
    const student = i < board.blocks.length;
    const at = m.at(turn);
    if (student)
      scene.push({
        id: goalId(i),
        kind: "beacon",
        radius: 0.42,
        height: i === chosen ? 2.4 : 0.5,
        transform: { position: cellToWorld(board.blocks[i].goal) },
        material: { color: look.edge, emissive: i === chosen ? 0.7 : 0.4 },
      });
    // One that has just got home is still there to be animated.
    const place = at ?? (student ? { ...board.blocks[i].goal, orient: "stand" as const } : null);
    if (!place) return;
    const wrong = bumped.includes(i);
    scene.push(
      solidFrom(blockId(i), boxOf(place), {
        color: look.color,
        edge: wrong ? C.YELLOW : i === chosen ? C.WHITE : look.edge,
        edgeStrength: wrong || i === chosen ? 1.4 : 0.9,
        mark: look.mark,
        ...(!at && { opacity: 0 }),
      }),
    );
  });

  if (chosen !== null && routes[chosen]?.length > turn) {
    const m = movers[chosen];
    const points = Array.from({ length: routes[chosen].length - turn + 1 }, (_, i) => center(m.at(turn + i)!, 0.12));
    const moving = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[2] !== points[i - 1][2]);
    if (moving.length > 1)
      scene.push({ id: "ahead", kind: "path", points: moving, arrow: true, width: 0.16, material: { color: LOOKS[chosen].edge, emissive: 0.8, opacity: 0.8 } }); // prettier-ignore
  }
  return scene;
}

// ---------- Animation ----------

/** Everyone's moves on one turn, together. */
function turnOf(movers: readonly Mover[], turn: number, blocks: number, stopped: readonly number[]): Timeline {
  return parallel(
    ...movers.flatMap((m, i) => {
      const [from, to, move] = [m.at(turn - 1), m.at(turn), m.move(turn)];
      if (!from || !to || move === "-") return [];
      const box = boxOf(from);
      const way = DIRECTION[move];
      if (stopped.includes(i)) {
        const { pivot } = hingeToward(box, way);
        return [
          bump(blockId(i), box, way, turn * 8 + i),
          timeline({
            effects: [{ type: "burst", t: 0.12, duration: 0.45, position: [pivot[0], 0.6, pivot[2]], color: C.YELLOW, count: 14, speed: 2.5, seed: i + 1 }], // prettier-ignore
          }),
        ];
      }
      const over = rollAndSettle(blockId(i), box, way);
      // It's out of the way from the next turn on.
      const home = i < blocks && !m.at(turn + 1);
      return home ? [over, delay(dock(blockId(i), boxOf(roll(from, move)), { beacon: goalId(i), color: LOOKS[i].edge, seed: i + 1 }), over.duration)] : [over]; // prettier-ignore
    }),
  );
}

/** One turn, for looking ahead a step at a time. */
export const stepTimeline = (board: Board, routes: readonly string[], turn: number): Timeline => {
  const movers = moversOf(board, routes);
  // Nobody docks while they're only looking.
  return turnOf(movers, turn, 0, []);
};

/** A whole run, taking exactly as long as the rules allow for watching it. */
export function runTimeline(board: Board, run: Run): Timeline {
  const movers = moversOf(board, run.routes);
  const turns = Array.from(
    { length: run.turns },
    (_, i) =>
    delay(turnOf(movers, i + 1, board.blocks.length, i + 1 === run.turns ? run.bumped : []), (LEAD_MS + i * TURN_MS) / 1000), // prettier-ignore
  );
  // A block that got home stays hidden until the end.
  const all = parallel(...turns, timeline({ duration: (LEAD_MS + run.turns * TURN_MS + TAIL_MS) / 1000 }));
  return run.bumped.length ? parallel(all, delay(cue("stopped"), (LEAD_MS + run.turns * TURN_MS) / 1000)) : all;
}
