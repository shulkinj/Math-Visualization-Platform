import {
  add,
  bump,
  type Box,
  type Cell,
  cellsUnder,
  cellToWorld,
  delay,
  DIRECTIONS,
  dock,
  dot,
  edgesOf,
  type Entity,
  fall,
  hop,
  keys,
  length,
  MARKS,
  type MeshEntity,
  parallel,
  pick,
  pulse,
  reveal,
  RAD,
  rollAndSettle,
  rollBox,
  type Scene,
  sequence,
  slide,
  slideBox,
  solidFrom,
  type SolidEntity,
  standingBox,
  STEP,
  sub,
  type TileKind,
  type TilesEntity,
  type Timeline,
  turn,
  UP,
  type Vec3,
  wait,
} from "../../core/engine3d";
import { FLOORS, TILE } from "../../components/stage3d";
import { C, MANIM } from "../../theme/colors";
import type { Play } from "./boards";

/**
 * Stand-ins for the 3D games on the to-do list, as heavy as each would ever be. They have no rules: they show that the
 * engine has what each game needs, and give the speed tests something real to draw.
 */
export const at = (c: Cell) => `${c.x},${c.y}`;

export const PLAYERS = [
  { color: MANIM.BLUE_D, edge: MANIM.BLUE_A },
  { color: MANIM.RED_D, edge: MANIM.RED_A },
  { color: MANIM.GREEN_D, edge: MANIM.GREEN_A },
  { color: MANIM.PURPLE_C, edge: MANIM.PURPLE_A },
  { color: "#B8860B", edge: C.YELLOW },
  { color: "#2A8C82", edge: C.TEAL },
  { color: "#A8507E", edge: "#F2B8D4" },
  { color: "#5F6B8A", edge: "#DDE3F5" },
].map((p, i) => ({ ...p, mark: MARKS[i] }));

// ---- Block Party: eight blocks on a 17 by 17 board of about 160 tiles, with everything Stages 2 and 3 add ----

const WIDE = 17;
const KINDS = {
  ...FLOORS,
  zone: { ...TILE, color: "#3A2140", edge: MANIM.RED_D, mark: "hatch", markColor: "#8C4A66", label: "restricted" },
  switch: { ...TILE, mark: "circle", markColor: C.YELLOW, label: "switch" },
} satisfies Record<string, TileKind>;

/** A ring road, two crossing roads and a middle: the same from all four sides. */
const PARTY: TilesEntity = {
  id: "floor",
  kind: "tiles",
  kinds: KINDS,
  tiles: Array.from({ length: WIDE * WIDE }, (_, i) => ({ x: i % WIDE, y: Math.floor(i / WIDE) })).flatMap((c) => {
    const [dx, dy] = [Math.abs(c.x - 8), Math.abs(c.y - 8)];
    const [near, far] = [Math.min(dx, dy), Math.max(dx, dy)];
    if (!(far >= 7 || near <= 1 || far <= 2)) return [];
    const kind =
      far === 5 && near === 0
        ? "fragile"
        : far === 8 && near === 8
          ? "zone"
          : far === 3 && near === 1
            ? "switch"
            : "plain";
    return [{ ...c, kind }];
  }),
};
export const STARTS: readonly Cell[] = [[1, 1], [15, 1], [15, 15], [1, 15], [8, 1], [15, 8], [8, 15], [1, 8]].map(([x, y]) => ({ x, y })); // prettier-ignore

export interface Party extends Play {
  boxes: Box[];
}

function partyScene(boxes: readonly Box[], routes: readonly Entity[] = []): Scene {
  return [
    PARTY,
    ...boxes.map((b, i) => solidFrom(`block${i}`, b, PLAYERS[i])),
    ...boxes.map((_, i): Entity => ({ id: `name${i}`, kind: "label", text: `P${i + 1}`, size: 13, attachTo: `block${i}`, transform: { position: [0, 1.6, 0] } })), // prettier-ignore
    ...STARTS.map((_, i): Entity => ({ id: `goal${i}`, kind: "beacon", radius: 0.38, height: i ? 0.5 : 2.4, transform: { position: cellToWorld(STARTS[(i + 2) % 8]) }, material: { color: PLAYERS[i].edge, emissive: i ? 0.4 : 1 } })), // prettier-ignore
    ...routes,
  ];
}

export const partyStart = (blocks = 8): Party => {
  const boxes = STARTS.slice(0, blocks).map((c) => standingBox(c));
  return { boxes, scene: partyScene(boxes), timeline: null };
};

const onFloor = new Set(PARTY.tiles.map(at));

/** One turn: every block rolls, bumps or falls, all at once, with an arrow for each move. */
export function partyTurn(party: Party, rand: () => number): Party {
  const taken = new Set(party.boxes.flatMap((b) => cellsUnder(b).map(at)));
  const parts: Timeline[] = [];
  const arrows: Entity[] = [];
  const boxes = party.boxes.map((box, i) => {
    const id = `block${i}`;
    const seed = Math.floor(rand() * 1e9);
    const direction = pick(rand, DIRECTIONS);
    const next = rollBox(box, direction);
    const under = cellsUnder(next);
    const from = add(box.center, [0, 0.05 - box.center[1], 0]);
    arrows.push({ id: `arrow${i}`, kind: "path", points: [from, add(from, cellToWorld({ x: STEP[direction].x * 1.5, y: STEP[direction].y * 1.5 }))], arrow: true, width: 0.22, material: { color: PLAYERS[i].edge, emissive: 0.6 } }); // prettier-ignore
    const own = new Set(cellsUnder(box).map(at));
    if (under.some((c) => taken.has(at(c)) && !own.has(at(c)))) {
      parts.push(bump(id, box, direction, seed));
      return box;
    }
    for (const c of under) taken.add(at(c));
    if (!under.every((c) => onFloor.has(at(c)))) {
      const back = standingBox(STARTS[i]);
      parts.push(sequence(fall(id, box, direction), returns(id, back)));
      return back;
    }
    if (rand() < 0.1) {
      const back = standingBox(STARTS[i]);
      parts.push(sequence(rollAndSettle(id, box, direction), dock(id, next, { beacon: `goal${i}`, color: PLAYERS[i].edge, seed }), returns(id, back))); // prettier-ignore
      return back;
    }
    parts.push(rollAndSettle(id, box, direction));
    return next;
  });
  return {
    boxes,
    scene: partyScene(boxes, arrows),
    timeline: parallel(...parts, ...arrows.map((a) => reveal(a.id, 0.2))),
  };
}

const returns = (id: string, box: Box): Timeline =>
  parallel(
    keys(id, "position", [{ t: 0, value: box.center }]),
    keys(id, "quaternion", [{ t: 0, value: box.quaternion }]),
    keys(id, "opacity", [{ t: 0, value: 0 }, { t: 0.4, value: 1 }]), // prettier-ignore
  );

/** A whole level as one timeline, for a replay with a scrubber. */
export function partyReplay(turns: number, rand: () => number): Party {
  let party = partyStart();
  const list: Timeline[] = [];
  for (let i = 0; i < turns; i++) {
    party = partyTurn(party, rand);
    // The arrows are only in the scene for their own turn, so a replay does without them.
    const tl = party.timeline!;
    list.push({ ...tl, tracks: tl.tracks.filter((t) => !t.entity.startsWith("arrow")) }, wait(0.1));
  }
  return { ...party, scene: partyScene(party.boxes), timeline: sequence(...list) };
}

// ---- Sealed Programs: conveyors, pushers and gaps ----

const BELT = {
  ...TILE,
  color: "#22405E",
  mark: "chevrons",
  markColor: "#7FB8E6",
  flow: 1.2,
  label: "conveyor",
} satisfies TileKind;
const LOOP: readonly Cell[] = [
  ...[2, 3, 4, 5, 6, 7].map((x) => ({ x, y: 2 })),
  ...[2, 3, 4, 5, 6].map((y) => ({ x: 8, y })),
  ...[8, 7, 6, 5, 4, 3].map((x) => ({ x, y: 7 })),
  ...[7, 6, 5, 4, 3].map((y) => ({ x: 2, y })),
];
const beltAt = (i: number) => (i < 6 ? "east" : i < 11 ? "north" : i < 17 ? "west" : "south");

export const PROGRAMS: TilesEntity = {
  id: "floor",
  kind: "tiles",
  kinds: { ...KINDS, ...Object.fromEntries(DIRECTIONS.map((d) => [d, { ...BELT, facing: d }])) },
  tiles: Array.from({ length: 110 }, (_, i) => ({ x: i % 11, y: Math.floor(i / 11) })).flatMap((c) => {
    const i = LOOP.findIndex((x) => at(x) === at(c));
    if (i >= 0) return [{ ...c, kind: beltAt(i) }];
    return (c.x * 5 + c.y * 3) % 17 === 0 ? [] : [{ ...c, kind: "plain" }];
  }),
};
const SMALL: Vec3 = [0.8, 0.8, 0.8];
const riderAt = (i: number) => standingBox(LOOP[i % LOOP.length], SMALL);

export function programs(step: number): Play {
  const riders = [0, 4, 9, 13, 18];
  const pushed = standingBox({ x: 5, y: 4 + (step % 2) }, SMALL);
  const pushes = step % 2 ? "north" : "south";
  return {
    scene: [
      PROGRAMS,
      ...riders.map((r, i) => solidFrom(`rider${i}`, riderAt(r + step), PLAYERS[i])),
      solidFrom("crate", pushed, { color: "#6B4A2B", edge: C.ORANGE, mark: "plus" }),
    ],
    timeline: step
      ? sequence(
          parallel(
            ...riders.map((r, i) => slide(`rider${i}`, riderAt(r + step - 1), beltAt((r + step - 1) % LOOP.length))),
            delay(slide("crate", slideBox(pushed, pushes, -1), pushes), 0.15),
          ),
          wait(0.35),
        )
      : wait(0.35),
  };
}

// ---- Mirror Maze: beams that bounce ----

const MAZE: TilesEntity = {
  id: "floor",
  kind: "tiles",
  kinds: KINDS,
  tiles: Array.from({ length: 144 }, (_, i) => ({ x: i % 12, y: Math.floor(i / 12), kind: "plain" })),
};

/** Six lasers. Each mirror leans one way or the other, and sends a beam around a corner. */
export function maze(step: number): Play {
  const mirrors = new Map<string, 1 | -1>();
  for (let i = 0; i < 26; i++) {
    const c = { x: (i * 7 + 3) % 12, y: (i * 5 + Math.floor(i / 4)) % 12 };
    mirrors.set(at(c), (i + (i === (step * 5) % 26 ? step : 0)) % 2 ? 1 : -1);
  }
  const high = (x: number, y: number): Vec3 => [x, 0.5, -y];
  const beams = [0, 1, 2, 3, 4, 5].map((i): Entity => {
    let [x, y] = i % 2 ? [-1, 2 * i] : [2 * i + 1, -1];
    let [dx, dy] = i % 2 ? [1, 0] : [0, 1];
    const points = [high(x, y)];
    for (let n = 0; n < 80; n++) {
      [x, y] = [x + dx, y + dy];
      const lean = mirrors.get(at({ x, y }));
      if (lean) {
        points.push(high(x, y));
        [dx, dy] = [lean * dy, lean * dx];
      }
      if (x < 0 || y < 0 || x > 11 || y > 11) break;
    }
    points.push(high(x, y));
    return { id: `beam${i}`, kind: "path", points, width: 0.34, material: { color: PLAYERS[i].edge } };
  });
  return {
    scene: [
      MAZE,
      ...[...mirrors].map(([id, lean]): SolidEntity => {
        const [x, y] = id.split(",").map(Number);
        const transform = { position: [x, 0.45, -y] as Vec3, quaternion: turn(UP, lean * 45 * RAD) };
        return { id: `mirror ${id}`, kind: "solid", size: [1.05, 0.9, 0.08], transform, material: { color: "#8FA6C8", edge: "#FFFFFF", edgeStrength: 0.5 }, pickable: true }; // prettier-ignore
      }),
      { id: "prism", kind: "solid", shape: "prism", size: [0.9, 0.9, 0.9], transform: { position: [5, 0.45, -6] }, material: { color: "#BFD8F2", edge: "#FFFFFF", opacity: 0.45 } }, // prettier-ignore
      ...beams,
    ],
    timeline: sequence(parallel(...beams.map((b) => reveal(b.id, 0.9))), wait(0.6)),
  };
}

// ---- Cops and Robber: pawns on the corners of a polyhedron ----

const G = (1 + Math.sqrt(5)) / 2;
const signs = [-1, 1];
const DODECA: readonly Vec3[] = [
  ...signs.flatMap((x) => signs.flatMap((y) => signs.map((z): Vec3 => [x, y, z]))),
  ...signs.flatMap((a) => signs.flatMap((b): Vec3[] => [[0, a / G, b * G], [a / G, b * G, 0], [a * G, 0, b / G]])), // prettier-ignore
].map(([x, y, z]) => [x * 2, y * 2, z * 2]);

/** Each face is the five corners furthest along the way it looks, put in order around it. */
const FACES = signs
  .flatMap((a) =>
    signs.flatMap((b): Vec3[] => [
      [0, a * G, b],
      [a, 0, b * G],
      [a * G, b, 0],
    ]),
  ) // prettier-ignore
  .map((way) => {
    const along = (v: Vec3) => dot(v, way);
    const five = DODECA.map((v, i) => ({ v, i })).sort((p, q) => along(q.v) - along(p.v)).slice(0, 5); // prettier-ignore
    const next = (from: Vec3, used: Set<number>) =>
      five.filter((p) => !used.has(p.i)).sort((p, q) => length(sub(p.v, from)) - length(sub(q.v, from)))[0];
    const used = new Set([five[0].i]);
    let last = five[0];
    while (used.size < 5) used.add((last = next(last.v, used)).i);
    return [...used];
  });

export const DODECAHEDRON: MeshEntity = {
  id: "solid",
  kind: "mesh",
  vertices: DODECA,
  faces: FACES,
  material: { color: "#1D2B63", edge: MANIM.BLUE_D, edgeStrength: 0.7, opacity: 0.55 },
};
export const EDGES = edgesOf(DODECAHEDRON);
export const neighbors = (i: number) => EDGES.flatMap(([a, b]) => (a === i ? [b] : b === i ? [a] : []));
const outside = (i: number): Vec3 => DODECA[i].map((n) => n * 1.12) as unknown as Vec3;

export interface Chase extends Play {
  pawns: number[];
}
const PAWNS = [
  { color: MANIM.RED_D, edge: MANIM.RED_A },
  { color: MANIM.BLUE_D, edge: MANIM.BLUE_A },
  { color: MANIM.BLUE_D, edge: MANIM.BLUE_A },
  { color: MANIM.BLUE_D, edge: MANIM.BLUE_A },
];

/** Moves the robber to a corner, and each cop along an edge. */
export function chase(old: Chase | null, robber: number, rand: () => number): Chase {
  const from = old?.pawns ?? [0, 7, 12, 17];
  const pawns = from.map((p, i) => (!old ? p : i ? pick(rand, neighbors(p)) : robber));
  const ways = neighbors(pawns[0]);
  return {
    pawns,
    scene: [
      DODECAHEDRON,
      ...DODECA.map((v, i): Entity => ({ id: `corner${i}`, kind: "solid", shape: "sphere", size: [0.36, 0.36, 0.36], transform: { position: v }, pickable: true, material: { color: ways.includes(i) ? C.YELLOW : "#6F84C9", emissive: ways.includes(i) ? 0.5 : 0.1 } })), // prettier-ignore
      ...pawns.map((p, i): Entity => ({ id: `pawn${i}`, kind: "solid", shape: i ? "cylinder" : "cone", size: [0.55, 0.7, 0.55], transform: { position: outside(p) }, material: PAWNS[i] })), // prettier-ignore
      ...pawns.map((_, i): Entity => ({ id: `name${i}`, kind: "label", text: i ? `cop ${i}` : "robber", size: 13, attachTo: `pawn${i}`, transform: { position: [0, 0.65, 0] } })), // prettier-ignore
      ...ways.map((w, i): Entity => ({ id: `way${i}`, kind: "path", points: [DODECA[pawns[0]], DODECA[w]], width: 0.25, material: { color: C.YELLOW } })), // prettier-ignore
    ],
    timeline: old
      ? parallel(
          ...pawns.map((p, i) => hop(`pawn${i}`, outside(from[i]), outside(p), 0.5)),
          ...ways.map((_, i) => delay(pulse(`way${i}`, 0.8, 0.5), 0.3)),
        )
      : null,
  };
}
