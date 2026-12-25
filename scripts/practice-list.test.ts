import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { PRACTICE } from "../server/practiceList";
import { LIST, practiceIds, practiceList } from "./practice-list.mjs";

it("the server's list of practice files is up to date", () => {
  const now = readFileSync(join(import.meta.dirname, "..", LIST), "utf8");
  expect(now, "run `npm run practice:list`").toBe(practiceList(practiceIds()));
});

it("gives the server working practice files", () => {
  for (const id of practiceIds()) {
    const { levels, generate } = PRACTICE[id];
    expect(generate({ seed: 1, level: levels[0].id, count: 2 })).toHaveLength(2);
  }
});
