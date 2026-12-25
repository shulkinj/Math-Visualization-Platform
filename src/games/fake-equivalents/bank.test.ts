import { describe, expect, it } from "vitest";
import { equivalent, mustParse, parseExpr, render } from "../../core/math/expr";
import { BANK, CATEGORIES } from "./bank";

describe("the prompt bank", () => {
  it("covers every category and tier", () => {
    expect(BANK.length).toBeGreaterThanOrEqual(40);
    expect(new Set(BANK.map((p) => p.id)).size).toBe(BANK.length);
    for (const c of CATEGORIES) expect(BANK.filter((p) => p.category === c).length, c).toBeGreaterThanOrEqual(5);
    for (const t of [1, 2, 3]) expect(BANK.filter((p) => p.tier === t).length).toBeGreaterThanOrEqual(8);
  });
  it.each(BANK.map((p) => [p.id, p] as const))("%s: equal answer, unequal mistakes", (_, p) => {
    const read = (s: string) => {
      expect(parseExpr(s, { variable: p.variable })).toMatchObject({ ok: true });
      return mustParse(s, p.variable);
    };
    const prompt = read(p.expression);
    expect(equivalent(prompt, read(p.answer))).toBe(true);
    expect(render(prompt).text).not.toBe(render(read(p.answer)).text);
    expect(p.mistakes.length).toBeGreaterThanOrEqual(3);
    const seen = p.mistakes.map((m) => read(m.expr));
    seen.forEach((e, i) => {
      expect(equivalent(prompt, e), p.mistakes[i].expr).toBe(false);
      expect(
        seen.findIndex((o) => equivalent(o, e)),
        `${p.mistakes[i].expr} is listed twice`,
      ).toBe(i);
      expect(p.mistakes[i].label.length).toBeGreaterThan(3);
      expect(p.mistakes[i].why).toMatch(/\.$/);
    });
  });
});
