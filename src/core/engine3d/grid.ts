import type { Vec3 } from "./math";

/**
 * How a game's grid sits in the world.
 *
 * A game counts cells x to the east and y to the north. In the world, Y is up and the board lies in the XZ plane:
 *
 *     game (x, y)  →  world (x, 0, -y)
 *
 * North is -Z, so a camera looking north from above shows x growing right and y growing up, as on graph paper.
 * Cell centers are at whole numbers, and a cell reaches 0.5 each way. The top of the floor is at height 0.
 */
export interface Cell {
  x: number;
  y: number;
}

export type Direction = "east" | "north" | "west" | "south";
export const DIRECTIONS: readonly Direction[] = ["east", "north", "west", "south"];

/** One step in game coordinates. */
export const STEP: Record<Direction, Cell> = {
  east: { x: 1, y: 0 },
  north: { x: 0, y: 1 },
  west: { x: -1, y: 0 },
  south: { x: 0, y: -1 },
};

/** Never -0, which would make equal places look different. */
const plain = (n: number) => n + 0;

export const cellToWorld = ({ x, y }: Cell, height = 0): Vec3 => [plain(x), height, plain(0 - y)];
export const worldToCell = (p: Vec3): Cell => ({ x: plain(Math.round(p[0])), y: plain(Math.round(0 - p[2])) });
export const directionToWorld = (d: Direction): Vec3 => cellToWorld(STEP[d]);
