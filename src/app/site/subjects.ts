import { listVisualizations } from "../../core/registry";
import { groupByTopic, type TopicGroup, type TopicName } from "../../core/topics";
import type { VisualizationMeta } from "../../core/types";

/** A name as it's written in an address: "Patterns & expressions" is "patterns-expressions". */
export const slug = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export type Subject = TopicGroup<VisualizationMeta>;
export type Unit = Subject["subtopics"][number];

/** Every subject with an activity, whether or not it has a practice set. */
export const SUBJECTS: readonly Subject[] = groupByTopic(listVisualizations());

/** What an address such as `/?subject=algebra&unit=inequalities` asks for. Anything it gets wrong is ignored. */
export function placeIn(params: URLSearchParams): { subject?: Subject; unit?: Unit } {
  const subject = SUBJECTS.find((s) => slug(s.name) === params.get("subject"));
  return { subject, unit: subject?.subtopics.find((u) => slug(u.name) === params.get("unit")) };
}

export const addressOf = (home: string, subject: string, unit?: string) =>
  `${home}?subject=${slug(subject)}${unit ? `&unit=${slug(unit)}` : ""}`;

/** With this many activities or fewer, there's nothing to gain by folding a subject's units away. */
export const ALL_OPEN = 3;

/**
 * The units that are open when a subject is first visited. It counts everything on Learn, so that a subject starts the
 * same way on Practice.
 */
export const openAtFirst = ({ count, subtopics }: Subject): readonly string[] =>
  count <= ALL_OPEN || subtopics.length === 1 ? subtopics.map((u) => u.name) : [];

/** The open units of each subject visited. Learn and Practice share them, for as long as the page is open. */
const open = new Map<TopicName, readonly string[]>();
export const openUnits = (subject: Subject) => open.get(subject.name) ?? openAtFirst(subject);
export const rememberOpen = (subject: Subject, units: readonly string[]) => void open.set(subject.name, units);

/** The id of a unit's button, for scrolling to it. */
export const unitButton = (unit: Unit) => `unit-${slug(unit.name)}`;
