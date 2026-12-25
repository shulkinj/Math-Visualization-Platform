import { describe, expect, it } from "vitest";
import frozen from "./frozenLinks.json";
import { resolveParams } from "./params";
import { getMeta, loadVisualization } from "./registry";
import { decodeShare, hashUnlockCode, isLocked } from "./share";
import type { ParamSchema } from "./types";

/**
 * Links students may already have, made on 2026-12-25. They must open the same way forever, so never
 * regenerate frozenLinks.json to make a test pass. A link leaves out settings that match the default,
 * which means changing a default, a limit or an id changes old links too.
 * New settings may be added: only what was there then is compared.
 */
describe.each(frozen)("links already sent for $id", (link) => {
  const open = async (s: string) => {
    const payload = decodeShare(s);
    const { params } = await loadVisualization(link.id);
    return { payload, values: resolveParams(params as ParamSchema, payload?.p) };
  };

  it("still has its page", () => expect(getMeta(link.id)).toBeTruthy());

  it("opens with the same defaults", async () => {
    const { payload, values } = await open(link.plain);
    expect(payload).not.toBeNull();
    expect(values).toMatchObject(link.defaults);
  });

  it("opens with the same settings, lock and prompt", async () => {
    const { payload, values } = await open(link.changed);
    expect(values).toMatchObject(link.values);
    expect(isLocked(payload, link.lock)).toBe(true);
    expect(payload?.t).toBe("Try it");
  });
});

it("still accepts unlock codes in links already sent", () => {
  expect(hashUnlockCode("pi314", "flip-quest")).toBe("3129ycyg33");
});
