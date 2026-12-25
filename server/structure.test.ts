import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

it("keeps SQL inside the data layer", () => {
  const files = readdirSync(import.meta.dirname, { recursive: true, encoding: "utf8" }).filter(
    (f) => /\.ts$/.test(f) && !/\.test\.ts$|^testing|^db/.test(f),
  );
  expect(files.length).toBeGreaterThan(5);
  for (const f of files)
    expect(readFileSync(join(import.meta.dirname, f), "utf8"), f).not.toMatch(
      /\b(SELECT\s.+\sFROM|INSERT\s+INTO|UPDATE\s+\w+\s+SET|DELETE\s+FROM)\b/,
    );
});
