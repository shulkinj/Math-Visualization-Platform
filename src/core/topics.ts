/**
 * How Learn and Practice are organized: topics (subjects) in teaching order, each with its subtopics (units) in
 * teaching order. An activity's meta.ts names one of each. Add a line here when a new activity doesn't fit, and name
 * what's inside: "Scatter plots & lines of fit", not "Patterns in pairs". Empty ones aren't shown.
 */
export const TOPICS = [
  { name: "Arithmetic", subtopics: ["Fractions", "Negatives & inverses", "Order of operations", "Number puzzles"] },
  {
    name: "Algebra",
    subtopics: ["Patterns & expressions", "Equations", "Inequalities", "Quadratics & factoring"],
  },
  { name: "Geometry", subtopics: ["Constructions"] },
  { name: "Linear Algebra", subtopics: ["Matrices & transformations"] },
  { name: "Calculus", subtopics: ["Derivatives"] },
  { name: "Logic", subtopics: ["Proof", "Logic puzzles"] },
] as const;

/** Every activity's id, in teaching order. Add a new one where it should be taught: the lists follow this order. */
export const TEACHING_ORDER: readonly string[] = [
  // Arithmetic
  "fractions-explorer",
  "opposites-reciprocals",
  "how-many-answers",
  "odd-sum-out",
  "crossed-facts",
  "signs-wanted",
  // Algebra
  "visual-patterns",
  "solving-equations",
  "sign-flip",
  "flip-quest",
  "solving-inequalities",
  "tile-rectangles",
  // Geometry
  "no-numbers-allowed",
  // Linear Algebra
  "linear-transformation",
  // Calculus
  "function-explorer",
  // Logic
  "are-you-sure",
  "can-it-be-done",
  "knight-errands",
];

/** Sorts activities into teaching order. One that isn't on the list goes last. */
export function byTeachingOrder(a: { id: string }, b: { id: string }): number {
  const place = ({ id }: { id: string }) => (TEACHING_ORDER.includes(id) ? TEACHING_ORDER.indexOf(id) : Infinity);
  return place(a) === place(b) ? a.id.localeCompare(b.id) : place(a) - place(b);
}

export interface OpeningQuestion {
  /** The activity that answers it, which must be the first in its subject. */
  activity: string;
  ask: string;
  answers: readonly [string, string, string];
}

/** What each subject asks on Learn before anything else. The page never says which answer is right. */
export const OPENING_QUESTIONS: readonly OpeningQuestion[] = [
  {
    activity: "fractions-explorer",
    ask: "Is one half plus one third the same as two fifths?",
    answers: ["Yes", "No", "Not sure"],
  },
  {
    activity: "visual-patterns",
    ask: "Could you know how many dots are in figure 100 without drawing it?",
    answers: ["Yes", "No", "Not sure"],
  },
  {
    activity: "no-numbers-allowed",
    ask: "Can you draw a triangle with three equal sides without measuring anything?",
    answers: ["Yes", "No", "Not sure"],
  },
  {
    activity: "linear-transformation",
    ask: "You know where two arrows land. Do you know where every other point lands?",
    answers: ["Yes", "No", "Not sure"],
  },
  {
    activity: "function-explorer",
    ask: "A curve goes up, then down, then up again. How many times is it perfectly flat?",
    answers: ["Once", "Twice", "Three times"],
  },
  {
    activity: "are-you-sure",
    ask: "Joining dots on a circle makes 2 regions, then 4, 8 and 16. What comes next?",
    answers: ["32", "Something else", "Not sure"],
  },
];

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
