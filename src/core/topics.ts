/**
 * How the home page is organized: topics in teaching order, each with its subtopics in teaching order.
 * An activity's meta.ts names one of each. Add a line here when a new activity doesn't fit. Empty ones aren't shown.
 */
export const TOPICS = [
  { name: "Arithmetic", subtopics: ["Order of operations", "Fractions", "Negatives & inverses", "Number puzzles"] },
  {
    name: "Algebra",
    subtopics: ["Patterns & expressions", "Equations", "Inequalities", "Quadratics & factoring"],
  },
  { name: "Geometry", subtopics: ["Constructions"] },
  { name: "Linear Algebra", subtopics: ["Matrices & transformations"] },
  { name: "Calculus", subtopics: ["Derivatives"] },
  { name: "Logic", subtopics: ["Proof"] },
] as const;

type Topic = (typeof TOPICS)[number];
export type TopicName = Topic["name"];

/** A topic with one of its own subtopics, so a mismatched pair or a typo is a type error. */
export type TopicPlace = {
  [T in Topic as T["name"]]: { topic: T["name"]; subtopic: T["subtopics"][number] };
}[TopicName];

export interface TopicGroup<M> {
  name: TopicName;
  count: number;
  subtopics: { name: string; items: M[] }[];
}

/** Sort activities into topics and subtopics, in the order above, leaving out empty ones. */
export function groupByTopic<M extends TopicPlace>(items: readonly M[]): TopicGroup<M>[] {
  return TOPICS.map((t) => {
    const inTopic = items.filter((m) => m.topic === t.name);
    return {
      name: t.name,
      count: inTopic.length,
      subtopics: t.subtopics
        .map((name) => ({ name, items: inTopic.filter((m) => m.subtopic === name) }))
        .filter((s) => s.items.length > 0),
    };
  }).filter((t) => t.count > 0);
}

/** Whether every word typed appears somewhere in the activity's title, description, tags, topic or subtopic. */
export function matchesSearch(
  m: TopicPlace & { title: string; description: string; tags?: string[] },
  search: string,
): boolean {
  return hasEveryWord([m.title, m.description, m.topic, m.subtopic, ...(m.tags ?? [])], search);
}

/** Whether every word typed appears somewhere in these. */
export function hasEveryWord(places: string[], search: string): boolean {
  const text = places.join(" ").toLowerCase();
  return search
    .toLowerCase()
    .split(/\s+/)
    .every((word) => text.includes(word));
}
