import { EPS, fmt, transform, type Op } from "./transform";

/** All the numbers on one side of `end`: x < end, x > end, or with the end included. */
export interface Ray {
  dir: "lt" | "gt";
  end: number;
  /** Whether the end itself is included (≤ or ≥). */
  closed: boolean;
}

export function contains(ray: Ray, v: number): boolean {
  if (Math.abs(v - ray.end) < EPS) return ray.closed;
  return ray.dir === "lt" ? v < ray.end : v > ray.end;
}

/**
 * Where the ray lands when every number on the line is transformed.
 * Null when it stops being a ray: multiplying by 0 squashes it, dividing by 0 can't be done.
 */
export function applyOp(ray: Ray, op: Op, k: number): Ray | null {
  if (op !== "add" && Math.abs(k) < EPS) return null;
  const end = transform(op, k, ray.end);
  if (end === undefined) return null;
  const reverses = op !== "add" && k < 0;
  return { dir: reverses ? (ray.dir === "lt" ? "gt" : "lt") : ray.dir, end, closed: ray.closed };
}

/** TeX for the symbol alone: <, >, \le or \ge. */
export const rayTex = (ray: Ray) => (ray.dir === "lt" ? (ray.closed ? "\\le" : "<") : ray.closed ? "\\ge" : ">");

/** "x > -4", "x \le 3" */
export const toTex = (ray: Ray, label = "x") => `${label} ${rayTex(ray)} ${fmt(ray.end)}`;
