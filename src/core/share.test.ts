import { describe, expect, it } from "vitest";
import { coerceParam, diffFromDefaults, resolveParams } from "./params";
import { decodeShare, encodeShare, hashUnlockCode, isLocked } from "./share";
import type { ParamSchema } from "./types";

const schema = {
  a: { type: "number", label: "a", default: 1, min: -3, max: 3 },
  show: { type: "boolean", label: "show", default: true },
  mode: { type: "select", label: "mode", default: "x", options: ["x", "y"] },
  p: { type: "point", label: "p", default: [1, 2] },
} satisfies ParamSchema;

describe("share links", () => {
  it("round-trips a payload", () => {
    const payload = { v: 1 as const, p: { a: 2.5, p: [0, 1] }, lock: ["a"], hide: true, t: "Try it" };
    expect(decodeShare(encodeShare(payload))).toEqual({ ...payload, code: undefined });
  });

  it("rejects garbage", () => {
    expect(decodeShare("not-a-real-payload")).toBeNull();
    expect(decodeShare(null)).toBeNull();
  });

  it("locks keys and wildcard", () => {
    expect(isLocked({ v: 1, lock: ["a"] }, "a")).toBe(true);
    expect(isLocked({ v: 1, lock: ["a"] }, "b")).toBe(false);
    expect(isLocked({ v: 1, lock: ["*"] }, "b")).toBe(true);
    expect(isLocked(null, "a")).toBe(false);
  });

  it("hashes unlock codes case-insensitively and per visualization", () => {
    expect(hashUnlockCode("Pi314", "viz")).toBe(hashUnlockCode(" pi314 ", "viz"));
    expect(hashUnlockCode("pi314", "viz")).not.toBe(hashUnlockCode("pi314", "other"));
  });
});

describe("params", () => {
  it("clamps numbers and drops invalid values", () => {
    expect(coerceParam(schema.a, 99)).toBe(3);
    expect(coerceParam(schema.mode, "z")).toBeUndefined();
    expect(coerceParam(schema.p, [1, "x"])).toBeUndefined();
  });

  it("resolves overrides onto defaults and diffs back", () => {
    const v = resolveParams(schema, { a: 2, mode: "bad", unknown: 5 });
    expect(v).toEqual({ a: 2, show: true, mode: "x", p: [1, 2] });
    expect(diffFromDefaults(schema, v)).toEqual({ a: 2 });
  });
});
