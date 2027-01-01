import { listVisualizations } from "../../core/registry";
import type { ReportSection } from "../../core/reports";
import { groupByTopic } from "../../core/topics";
import { listGames } from "../../multiplayer/registry";

export interface Group {
  name: string;
  items: { id: string; title: string }[];
}

const bySubject = (items: ReturnType<typeof listVisualizations>): Group[] =>
  groupByTopic(items).map((t) => ({ name: t.name, items: t.subtopics.flatMap((s) => s.items) }));

/** Everything a report can be about, from the same lists as Learn, Practice and Play, so new ones appear by themselves. */
export const PLACES: Record<Exclude<ReportSection, "other">, { label: string; which: string; groups: Group[] }> = {
  learn: { label: "A lesson (Learn)", which: "Which lesson?", groups: bySubject(listVisualizations()) },
  practice: {
    label: "A practice set (Practice)",
    which: "Which practice set?",
    groups: bySubject(listVisualizations().filter((v) => v.practice)),
  },
  play: { label: "A game (Play)", which: "Which game?", groups: [{ name: "Games", items: listGames() }] },
};

export const isIn = (section: ReportSection, id: string) =>
  section !== "other" && PLACES[section].groups.some((g) => g.items.some((i) => i.id === id));

/** What an address on the site is about: `/practice/flip-quest` is the practice set for Flip Quest. */
export function placeAt(path: string | undefined): { section: ReportSection; item: string } | null {
  const [, area, id] = path?.split("/") ?? [];
  const section = ({ v: "learn", practice: "practice", game: "play", host: "play", solo: "play" } as const)[area];
  return section && id && isIn(section, id) ? { section, item: id } : null;
}
