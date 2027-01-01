import { describe, expect, it } from "vitest";
import { KEEP_REPORT_DAYS, MOST_COMMENT } from "../src/core/reports";
import { deleteExpired } from "./db/deleting";
import { MOST_A_DAY } from "./db/reports";
import { DAY, START, testSite } from "./testing/site";

const REPORT = { section: "practice", item: "flip-quest", comment: "The button\ndoes nothing" };
const rows = (site: ReturnType<typeof testSite>) => site.raw.prepare("SELECT * FROM bug_reports ORDER BY at").all();

describe("bug reports", () => {
  it("are saved for anyone, with nothing about who sent them", async () => {
    const site = testSite();
    const { cards } = await site.classOf(await site.teacher("ada"), 1);
    await site.ok("/api/report", "", REPORT);
    await site.ok("/api/report", await site.student(cards[0].code), { ...REPORT, section: "other" });
    expect(rows(site)).toEqual([
      { id: expect.any(String), ...REPORT, at: START },
      { id: expect.any(String), ...REPORT, section: "other", item: null, at: START },
    ]);
  });

  it("work where signing in isn't set up, but not without a database", async () => {
    const open = testSite({ provider: null, cards: null });
    await open.ok("/api/report", "", REPORT);
    expect((await open.send("/api/session")).status).toBe(503);
    expect((await testSite({ db: null }).send("/api/report", "", REPORT)).status).toBe(503);
  });

  it("have exactly the right fields", async () => {
    const site = testSite();
    for (const wrong of [
      { ...REPORT, section: "home" },
      { ...REPORT, item: "<b>" },
      { ...REPORT, comment: " \n " },
      { ...REPORT, comment: "x".repeat(MOST_COMMENT + 1) },
      { ...REPORT, name: "Ada" },
    ])
      expect((await site.send("/api/report", "", wrong)).status).toBe(400);
    expect((await site.send("/api/report", "", REPORT, { origin: "https://elsewhere.example" })).status).toBe(403);
    expect(rows(site)).toEqual([]);
    await site.ok("/api/report", "", { ...REPORT, item: null, comment: " one\r\n\u001b[31mtwo\u009b " });
    expect(rows(site)).toMatchObject([{ item: null, comment: "one\n [31mtwo" }]);
  });

  it("can be slowed down, and stop at a number each day", async () => {
    const slow = testSite({ limits: { allow: async (what) => what !== "report" } });
    expect((await slow.send("/api/report", "", REPORT)).status).toBe(429);

    const site = testSite();
    for (let i = 0; i < MOST_A_DAY; i++) await site.ok("/api/report", "", REPORT);
    expect(await (await site.send("/api/report", "", REPORT)).json()).toEqual({ error: "enough-today" });
    site.clock.now += DAY;
    await site.ok("/api/report", "", REPORT);
  });

  it("are deleted after a year", async () => {
    const site = testSite();
    await site.ok("/api/report", "", REPORT);
    await deleteExpired(site.db, START + KEEP_REPORT_DAYS * DAY);
    expect(rows(site)).toHaveLength(1);
    await deleteExpired(site.db, START + KEEP_REPORT_DAYS * DAY + 1);
    expect(rows(site)).toEqual([]);
  });
});
