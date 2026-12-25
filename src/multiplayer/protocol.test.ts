import { describe, expect, it } from "vitest";
import { mulberry32 } from "../core/math";
import {
  generateRoomCode,
  isTooBig,
  LIMITS,
  normalizeRoomCode,
  parseClientFrame,
  PROTOCOL_VERSION,
  randomId,
  ROOM_ALPHABET,
  TokenBucket,
} from "./protocol";
import { sha256 } from "./sha256";

const v = PROTOCOL_VERSION;
const parse = (x: unknown) => parseClientFrame(JSON.stringify(x));

describe("room codes", () => {
  it("draws 10,000 codes with no vowels and no repeats", () => {
    const rand = mulberry32(1);
    const used = new Set<string>();
    for (let i = 0; i < 10_000; i++) used.add(generateRoomCode(rand, (c) => used.has(c)));
    expect(used.size).toBe(10_000);
    for (const code of used) expect(code).toMatch(/^[BCDFGHJKMNPQRSTVWXZ]{4}$/);
    expect(ROOM_ALPHABET).not.toMatch(/[AEIOUYL]/);
  });

  it("gives up instead of looping forever when every code is taken", () => {
    expect(() => generateRoomCode(mulberry32(1), () => true)).toThrow();
  });

  it("accepts what students really type", () => {
    expect(normalizeRoomCode(" bc-df ")).toBe("BCDF");
    expect(normalizeRoomCode("BCD")).toBeNull();
    expect(normalizeRoomCode("BCDE")).toBeNull();
  });
});

describe("frames", () => {
  it("refuses another protocol version", () => {
    for (const f of [{ t: "create", key: "k".repeat(32) }, { t: "join" }, { t: "rejoin", id: "a", token: "b" }]) {
      expect(parse({ ...f, v: v + 1 })).toEqual({ ok: false, code: "version" });
      expect(parse(f)).toEqual({ ok: false, code: "version" });
      expect(parse({ ...f, v })).toMatchObject({ ok: true });
    }
  });

  it("measures size in bytes, not characters", () => {
    const room = LIMITS.messageBytes - 20;
    expect(parse({ t: "msg", d: "a".repeat(room) }).ok).toBe(true);
    expect(parse({ t: "msg", d: "a".repeat(LIMITS.messageBytes) })).toEqual({ ok: false, code: "too-big" });
    expect(isTooBig("é".repeat(LIMITS.messageBytes / 2 + 1))).toBe(true);
    expect(isTooBig("é".repeat(LIMITS.messageBytes / 2))).toBe(false);
  });

  it("drops fields it doesn't know, such as a forged sender", () => {
    expect(parse({ t: "msg", from: "someone-else", id: "x", d: 1 })).toEqual({ ok: true, frame: { t: "msg", d: 1 } });
  });

  it.each(["", "null", "[]", "7", "{", '{"t":"nope"}', '{"t":"to","d":1}', '{"t":"lock","on":"yes"}'])(
    "survives junk: %s",
    (text) => expect(parseClientFrame(text)).toEqual({ ok: false, code: "bad-frame" }),
  );
});

describe("rate limit", () => {
  it("allows a burst, then the steady rate", () => {
    const b = new TokenBucket({ perSecond: 20, burst: 40 }, 0);
    const take = (n: number, now: number) => Array.from({ length: n }, () => b.take(now)).filter(Boolean).length;
    expect(take(100, 0)).toBe(40);
    expect(take(100, 1000)).toBe(20);
    expect(take(100, 60_000)).toBe(40);
  });
});

describe("secrets", () => {
  it("matches the browser's own SHA-256", async () => {
    const standard = async (text: string) => {
      const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
      return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
    };
    for (const s of ["", "abc", "é".repeat(40), "x".repeat(55), "x".repeat(56), "x".repeat(64), "x".repeat(1000)])
      expect(sha256(s)).toBe(await standard(s));
  });

  it("makes ids of the right length that don't repeat", () => {
    const ids = new Set(Array.from({ length: 1000 }, () => randomId(24)));
    expect(ids.size).toBe(1000);
    for (const id of ids) expect(id).toMatch(/^[a-z2-9]{24}$/);
  });
});
