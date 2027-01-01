import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { importsIn } from "../../scripts/check-boundaries.mjs";
import { getThumbnail, listVisualizations } from "../core/registry";
import { groupByTopic, matchesSearch, OPENING_QUESTIONS, TEACHING_ORDER, TOPICS } from "../core/topics";
import { listGames } from "../multiplayer/registry";
import { getGameThumbnail } from "./play/gameArt";

const all = listVisualizations();
const sources = import.meta.glob<string>(["../visualizations/*/thumbnail.tsx", "../games/*/thumbnail.tsx"], {
  eager: true,
  query: "?raw",
  import: "default",
});

describe("topics", () => {
  it("shows every activity exactly once", () => {
    const shown = groupByTopic(all).flatMap((t) => t.subtopics.flatMap((s) => s.items.map((m) => m.id)));
    expect(shown.sort()).toEqual(all.map((m) => m.id).sort());
  });

  it("keeps the order in topics.ts and leaves out empty ones", () => {
    const [first, last] = [all.find((m) => m.topic === "Calculus")!, all.find((m) => m.topic === "Arithmetic")!];
    expect(groupByTopic([first, last]).map((t) => t.name)).toEqual(["Arithmetic", "Calculus"]);
    expect(groupByTopic([])).toEqual([]);
  });

  it("gives every topic a color", () => {
    const look = readFileSync("src/theme/moonrise.css", "utf8");
    for (const { name } of TOPICS) expect(look).toContain(`[data-topic="${name}"] { --hue`);
  });

  it("has no repeated names", () => {
    for (const names of [TOPICS.map((t) => t.name), ...TOPICS.map((t) => t.subtopics)])
      expect(new Set<string>(names).size).toBe(names.length);
  });
});

describe("teaching order", () => {
  it("has every activity exactly once", () => {
    for (const { id } of all)
      expect(
        TEACHING_ORDER.filter((o) => o === id),
        `Put "${id}" once in TEACHING_ORDER in src/core/topics.ts, where it should be taught`,
      ).toHaveLength(1);
    const ids = all.map((m) => m.id);
    for (const id of TEACHING_ORDER)
      expect(ids, `TEACHING_ORDER in src/core/topics.ts has "${id}", which isn't an activity`).toContain(id);
  });

  it("is the order the lists are in, one subject and unit after another", () => {
    expect(groupByTopic(all).flatMap((t) => t.subtopics.flatMap((s) => s.items.map((m) => m.id)))).toEqual(
      TEACHING_ORDER,
    );
  });

  it("asks each opening question about the first activity in its subject", () => {
    const first = groupByTopic(all).map((t) => t.subtopics[0].items[0].id);
    for (const { activity, ask } of OPENING_QUESTIONS)
      expect(
        first,
        `"${activity}" is no longer first in its subject. In OPENING_QUESTIONS in src/core/topics.ts, replace "${ask}" with one about the activity that is`,
      ).toContain(activity);
    expect(new Set(OPENING_QUESTIONS.map((q) => q.activity)).size).toBe(OPENING_QUESTIONS.length);
  });
});

describe("search", () => {
  const find = (search: string) => all.filter((m) => matchesSearch(m, search)).map((m) => m.id);
  it("looks for every word in titles, tags and subtopics", () => {
    expect(find("")).toHaveLength(all.length);
    expect(find("  FACTORING tiles")).toEqual(["tile-rectangles"]);
    expect(find("inequalities")).toEqual(expect.arrayContaining(["flip-quest", "sign-flip", "solving-inequalities"]));
    expect(find("zzz")).toEqual([]);
  });
});

/** Every activity and game needs a thumbnail.tsx. Start from the one in _template. */
describe.each([
  ...all.map((m) => ({ id: m.id, folder: "visualizations", thumbnail: getThumbnail(m.id) })),
  ...listGames().map((g) => ({ id: g.id, folder: "games", thumbnail: getGameThumbnail(g.id) })),
])("the thumbnail of $folder/$id", ({ id, folder, thumbnail }) => {

  it("exists, and plays for 5 seconds at most", () => {
    expect(thumbnail, `src/${folder}/${id}/thumbnail.tsx is missing`).toBeDefined();
    expect(thumbnail!.seconds).toBeGreaterThan(0);
    expect(thumbnail!.seconds).toBeLessThanOrEqual(5);
  });

  it("draws every frame, moves, and stays small", () => {
    const frames = Array.from({ length: 101 }, (_, i) => renderToStaticMarkup(<svg>{thumbnail!.draw(i / 100)}</svg>));
    for (const frame of frames) {
      expect(frame).not.toMatch(/NaN|Infinity|undefined/);
      expect(frame).not.toMatch(/\sid=/); // ids would clash with other thumbnails
      expect(frame).not.toMatch(/\s(width|height|r|rx)="-/); // the browser refuses these
      expect(frame.length).toBeLessThan(12_000);
    }
    expect(new Set(frames).size).toBeGreaterThan(20);
  });

  it("imports only light things, because its page loads them all", () => {
    const allowed = ["components/thumbnail", "core/defineVisualization", "core/easing", "theme/colors"];
    const imports = importsIn(sources[`../${folder}/${id}/thumbnail.tsx`]);
    expect(imports.filter((i) => !allowed.some((a) => i === `../../${a}`))).toEqual([]);
  });
});
