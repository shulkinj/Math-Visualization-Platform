#!/usr/bin/env node
// `npm run practice:list`: writes server/practiceList.ts, which names every activity's practice.ts. The website finds
// them by itself, but the server's bundle can't. `npm test` fails when the list is out of date.
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export const LIST = "server/practiceList.ts";

/** The activities with a practice.ts, in order. Folders starting with "_" aren't activities. */
export const practiceIds = (from = root) =>
  readdirSync(join(from, "src/visualizations"))
    .filter((id) => !id.startsWith("_") && existsSync(join(from, "src/visualizations", id, "practice.ts")))
    .sort();

export function practiceList(ids) {
  const name = (id) => id.replace(/-(.)/g, (_, c) => c.toUpperCase());
  return `// Made by \`npm run practice:list\`. Don't edit it by hand.
import type { AnyPractice } from "../src/core/practice";
${ids.map((id) => `import ${name(id)} from "../src/visualizations/${id}/practice";`).join("\n")}

/** Every activity that can be given as a checked set, by id. */
export const PRACTICE: Readonly<Record<string, AnyPractice>> = {
${ids.map((id) => `  "${id}": ${name(id)},`).join("\n")}
};
`;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  writeFileSync(join(root, LIST), practiceList(practiceIds()));
  console.log(`✓ ${LIST}`);
}
