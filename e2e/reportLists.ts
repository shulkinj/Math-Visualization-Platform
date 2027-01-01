import { existsSync, readdirSync } from "node:fs";

const folders = (dir: string, file: string) =>
  readdirSync(dir).filter((id) => !id.startsWith("_") && existsSync(`${dir}/${id}/${file}`));

/** What each choice on the report page should list, from the folders themselves. */
export const listed = () =>
  [
    ["learn", "Which lesson?", folders("src/visualizations", "meta.ts")],
    ["practice", "Which practice set?", folders("src/visualizations", "practice.ts")],
    ["play", "Which game?", folders("src/games", "meta.ts")],
  ] as const;
