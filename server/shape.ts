/**
 * Checks what was sent before anything uses it. An object must have exactly the fields listed: anything else is
 * refused, not ignored. That's what stops a name being sent by mistake, since no field is for one. A nickname
 * a student makes up is the exception, and has its own checks.
 */
import type { ClassError } from "../src/core/classApi";

/** Ends a request with this answer. */
export class Refused extends Error {
  readonly error: ClassError["error"];
  constructor(error: ClassError["error"]) {
    super(error);
    this.error = error;
  }
}
const bad = (): never => {
  throw new Refused("bad-request");
};

export type Shape<T> = (value: unknown) => T;
export type Sent<S> = S extends Shape<infer T> ? T : never;

export const flag: Shape<boolean> = (v) => (typeof v === "boolean" ? v : bad());
/** Trimmed, with no control characters. */
export const text =
  (max: number, min = 0): Shape<string> =>
  (v) => {
    if (typeof v !== "string") return bad();
    // eslint-disable-next-line no-control-regex
    const clean = v.replace(/[\u0000-\u001f\u007f]+/g, " ").trim();
    return clean.length >= min && clean.length <= max ? clean : bad();
  };
/** Trimmed, with no control characters except line breaks, for something longer. */
export const paragraphs =
  (max: number, min = 0): Shape<string> =>
  (v) => {
    if (typeof v !== "string") return bad();
    const clean = v
      .split(/\r\n?|\n/)
      // eslint-disable-next-line no-control-regex
      .map((line) => line.replace(/[\u0000-\u001f\u007f-\u009f]+/g, " ").trimEnd())
      .join("\n")
      .trim();
    return clean.length >= min && clean.length <= max ? clean : bad();
  };
export const number =
  (min: number, max: number): Shape<number> =>
  (v) =>
    typeof v === "number" && v >= min && v <= max ? v : bad();
export const whole =
  (min: number, max: number): Shape<number> =>
  (v) =>
    Number.isInteger(v) ? number(min, max)(v) : bad();
/** Milliseconds since 1970, from 2020 to 2100. */
export const time = whole(1_577_836_800_000, 4_102_444_800_000);
export const id: Shape<string> = (v) => (typeof v === "string" && /^[0-9a-f-]{36}$/.test(v) ? v : bad());
/** An activity's or game's id, such as "flip-quest". */
export const slug: Shape<string> = (v) => (typeof v === "string" && /^[a-z0-9-]{1,60}$/.test(v) ? v : bad());
export const oneOf =
  <const T extends string>(...options: T[]): Shape<T> =>
  (v) =>
    options.includes(v as T) ? (v as T) : bad();
export const orNull =
  <T>(shape: Shape<T>): Shape<T | null> =>
  (v) =>
    v === null ? null : shape(v);
export const list =
  <T>(shape: Shape<T>, max: number, min = 0): Shape<T[]> =>
  (v) =>
    Array.isArray(v) && v.length >= min && v.length <= max ? v.map(shape) : bad();
/** Any JSON at all, up to a size. For what an activity defines and checks itself. */
export const json =
  (max: number): Shape<unknown> =>
  (v) =>
    JSON.stringify(v ?? null).length <= max ? v : bad();
export const object =
  <S extends Record<string, Shape<unknown>>>(fields: S): Shape<{ [K in keyof S]: Sent<S[K]> }> =>
  (v) => {
    if (typeof v !== "object" || v === null || Array.isArray(v)) return bad();
    if (Object.keys(v).some((k) => !Object.hasOwn(fields, k))) return bad();
    const given = v as Record<string, unknown>;
    return Object.fromEntries(Object.entries(fields).map(([k, shape]) => [k, shape(given[k])])) as {
      [K in keyof S]: Sent<S[K]>;
    };
  };

const MOST = 256 * 1024;

/** Reads a request's JSON, stopping if it's too big to be ours. */
export async function readBody<T>(request: Request, shape: Shape<T>): Promise<T> {
  if (Number(request.headers.get("content-length") ?? 0) > MOST) return bad();
  const reader = request.body?.getReader();
  if (!reader) return bad();
  const decoder = new TextDecoder();
  let [size, sent] = [0, ""];
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MOST) return bad();
    sent += decoder.decode(value, { stream: true });
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(sent + decoder.decode());
  } catch {
    return bad();
  }
  return shape(parsed);
}
