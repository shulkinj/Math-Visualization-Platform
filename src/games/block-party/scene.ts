/** A pod's board as a 3D scene: plain data, worked out from what a screen was sent. */
import { FLOORS, TILE } from "../../components/stage3d/look";
import { type Box, cellToWorld, type Entity, type Mark, rollBox, type Scene, solidFrom, standingBox, type TileKind, type TilesEntity } from "../../core/engine3d"; // prettier-ignore
import { C, MANIM } from "../../theme/colors";
import { type Block, type BoardMap, floorOf, follow, type Move, roll, sameCell, standing } from "./board";
import type { Trace } from "./pod";

/**
 * One for each seat: a color and a picture, so nobody has to tell colors apart. Each picture looks the same after a
 * quarter turn, so a block's face never jumps between one turn and the next.
 */
export const LOOKS: readonly { name: string; color: string; edge: string; mark: Mark }[] = [
  { name: "Blue", color: "#2F6FB5", edge: MANIM.BLUE_B, mark: "circle" },
  { name: "Red", color: "#B53A55", edge: MANIM.RED_B, mark: "square" },
  { name: "Green", color: "#33804A", edge: MANIM.GREEN_B, mark: "plus" },
  { name: "Purple", color: "#7D52B8", edge: MANIM.PURPLE_B, mark: "diamond" },
];
const DRONE = { name: "Drone", color: "#565B73", edge: "#A6ACC6", mark: "hatch" as Mark };
export const lookOf = (slot: number, drone = false) => (drone ? DRONE : LOOKS[slot % LOOKS.length]);

export const blockId = (slot: number) => `block${slot}`;
export const goalId = (slot: number) => `goal${slot}`;
export const arrowId = (slot: number) => `arrow${slot}`;
export const scoreId = (slot: number) => `score${slot}`;

const IDENTITY = [0, 0, 0, 1] as const;

/** The engine's box for a block. */
export function boxOf({ x, y, orient }: Block): Box {
  if (orient === "stand") return standingBox({ x, y });
  return orient === "lieX" ? rollBox(standingBox({ x: x - 1, y }), "east") : rollBox(standingBox({ x, y: y - 1 }), "north"); // prettier-ignore
}

export interface SceneSeat {
  name: string;
  drone: boolean;
  at: Block | null;
}
export interface SceneInput {
  map: BoardMap;
  seats: readonly SceneSeat[];
  /** The turn that led here, so what fell or docked is there to be animated. */
  last?: Trace | null;
  /** The seat this screen belongs to. Its goal stands out, and the others' fade back. */
  mine?: number | null;
  /** The moves planned for `mine`, drawn as a line of ghosts. */
  plan?: readonly Move[];
  /** Small panels leave out the names. */
  names?: boolean;
}

export function podScene({ map, seats, last, mine = null, plan = [], names = true }: SceneInput): Scene {
  const goalAt = (c: { x: number; y: number }) =>
    map.slots.findIndex((s, i) => !seats[i]?.drone && sameCell(s.goal, c));
  const kinds: Record<string, TileKind> = { plain: FLOORS.plain, fragile: FLOORS.fragile };
  map.slots.forEach((_, i) => {
    const { edge, mark, name } = lookOf(i);
    const faint = mine !== null && mine !== i;
    kinds[`goal${i}`] = { ...TILE, edge, edgeStrength: faint ? 0.4 : 1, mark, markColor: edge, label: `${name} goal`, ...(faint && { markColor: "#7C86AE" }) }; // prettier-ignore
  });
  const floor: TilesEntity = {
    id: "floor",
    kind: "tiles",
    kinds,
    tiles: floorOf(map).map(({ x, y, fragile }) => {
      const goal = goalAt({ x, y });
      return { x, y, kind: goal >= 0 ? `goal${goal}` : fragile ? "fragile" : "plain" };
    }),
  };

  const scene: Entity[] = [floor];
  seats.forEach((seat, slot) => {
    const look = lookOf(slot, seat.drone);
    const me = slot === mine;
    const step = last?.steps.find((s) => s.slot === slot);
    if (!seat.drone) {
      const faint = mine !== null && !me;
      scene.push({
        id: goalId(slot),
        kind: "beacon",
        radius: 0.42,
        height: me ? 2.6 : faint ? 0.05 : 0.8,
        transform: { position: cellToWorld(map.slots[slot].goal) },
        material: { color: look.edge, emissive: me ? 0.7 : faint ? 0.3 : 0.45 },
      });
    }
    // Off the board now, but it may be seen falling or docking on the way out.
    const place = seat.at ?? step?.to ?? null;
    if (place) {
      const box = boxOf(place);
      const { color, edge, mark } = look;
      scene.push(
        solidFrom(blockId(slot), box, {
          color,
          edge: me ? C.WHITE : edge,
          edgeStrength: me ? 1.3 : 0.9,
          mark,
          ...(!seat.at && { opacity: 0 }),
        }),
      );
      if (names && !seat.drone)
        scene.push({
          id: `name${slot}`,
          kind: "label",
          text: me ? "You" : seat.name,
          size: me ? 17 : 13,
          attachTo: blockId(slot),
          transform: { position: [0, 2.1, 0] },
          material: { color: me ? C.YELLOW : C.WHITE },
        });
    }
    if (step?.from && step.roll) {
      const from = boxOf(step.from).center;
      const to = boxOf(roll(step.from, step.roll)).center;
      scene.push({
        id: arrowId(slot),
        kind: "path",
        points: [
          [from[0], 0.08, from[2]],
          [to[0], 0.08, to[2]],
        ],
        arrow: true,
        width: 0.24,
        material: { color: look.edge, emissive: 0.8, opacity: 0 },
      });
    }
    if (step?.points)
      scene.push({
        id: scoreId(slot),
        kind: "label",
        text: `+${step.points}`,
        size: 26,
        transform: { position: cellToWorld(map.slots[slot].goal, 1) },
        material: { color: C.YELLOW, opacity: 0 },
      });
  });

  if (mine !== null && plan.length) scene.push(...planned(map, mine, seats[mine].at, plan));
  return scene;
}

/**
 * The next stop as a ghost of the block, and the ones after as bright outlines on the floor, each with its number.
 * Waits don't show, since they don't go anywhere.
 */
function planned(map: BoardMap, slot: number, at: Block | null, plan: readonly Move[]): Entity[] {
  const { start, goal } = map.slots[slot];
  const { color, edge, mark } = lookOf(slot);
  const out: Entity[] = [];
  let first = true;
  follow(map, at ?? standing(start), plan, goal).forEach(({ move, at: to, end }, i) => {
    if (move === "wait") return;
    const bad = end === "falls";
    const box = boxOf(to);
    const [x, , z] = box.center;
    const lift = 0.05 + i * 0.03;
    const flat: Box = { center: [x, lift, z], quaternion: IDENTITY, size: [to.orient === "lieX" ? 1.9 : 0.9, 0.08, to.orient === "lieY" ? 1.9 : 0.9] }; // prettier-ignore
    const look = bad ? { color: "#C0283F", edge: C.RED } : { color: edge, edge: end === "docks" ? C.YELLOW : C.WHITE };
    out.push(solidFrom(`mark${i}`, flat, { ...look, edgeStrength: 1.3, opacity: bad ? 0.6 : 0.45 }));
    if (first) out.push(solidFrom(`ghost${i}`, box, bad ? { ...look, edgeStrength: 1.2, opacity: 0.45 } : { color, edge: C.WHITE, edgeStrength: 0.8, mark, opacity: 0.45 })); // prettier-ignore
    out.push({
      id: `step${i}`,
      kind: "label",
      text: bad ? "This will fall" : end === "docks" ? `${i + 1} Goal!` : `${i + 1}`,
      size: bad ? 16 : 20,
      transform: { position: [x, first ? 2 * box.center[1] + 0.35 : 0.3, z] },
      material: { color: bad ? "#FF9BAA" : C.YELLOW },
    });
    first = false;
  });
  return out;
}
