/**
 * What a signed-in student could do next, and the short marks on activities. Both are worked out in the browser, from
 * the homework and progress that Learn and Practice fetch. Nothing here says a student is behind, or compares them.
 */
import type { StudentAssignment, StudentHome } from "./classApi";

type Known = Pick<StudentHome, "assignments" | "progress">;

/** An activity with a practice set. */
export interface Practicable {
  id: string;
  title: string;
  subject: string;
}

export interface Step {
  /** Which rule chose it. Phase 3 adds more between "underway" and "new". */
  rule: "homework" | "underway" | "new";
  activity: string;
  title: string;
  reason: string;
  /** Opens the exact problem. */
  to: string;
  button: "Start" | "Carry on";
}

const DAY = 86_400_000;
const weekday = new Intl.DateTimeFormat("en-US", { weekday: "long" });
const date = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric" });
const midnight = (at: number) => new Date(at).setHours(0, 0, 0, 0);

/** "today", "Friday", or "Jan 15" when that's more than six days away or has passed. */
export function dayWords(at: number, now: number): string {
  // Rounded, because a day is an hour shorter or longer when the clocks change.
  const days = Math.round((midnight(at) - midnight(now)) / DAY);
  if (days === 0) return "today";
  if (days === 1) return "tomorrow";
  return days > 1 && days < 7 ? weekday.format(at) : date.format(at);
}
export const dueWords = (at: number, now: number) => `Due ${dayWords(at, now)}`;

/** Homework that can still be done, soonest due first. When two are due together, one that's begun comes first. */
export function homeworkToDo(assignments: readonly StudentAssignment[]): StudentAssignment[] {
  return assignments
    .filter((a) => !a.closed && !["done", "late", "excused"].includes(a.status))
    .sort((a, b) => a.dueAt - b.dueAt || Number(b.done > 0) - Number(a.done > 0));
}

export const homeworkAddress = (id: string) => `/class/a/${id}`;
/** Opens straight into the set for a signed-in student. For anyone else it's the page for choosing a level. */
export function practiceAddress(activity: string, way?: { mode: string | null; level: number }): string {
  const search = new URLSearchParams();
  if (way?.mode) search.set("mode", way.mode);
  if (way) search.set("level", String(way.level));
  search.set("start", "1");
  return `/practice/${activity}?${search}`;
}

const MOST = 3;

/**
 * Up to three things to do next, best first: homework, then practice that was begun, then the next activity in
 * teaching order that has a practice set and isn't finished. `activities` is every activity with a practice set, in
 * teaching order. Inside a subject, only that subject counts.
 */
export function nextSteps(
  { assignments, progress }: Known,
  now: number,
  activities: readonly Practicable[],
  subject?: string,
): Step[] {
  const known = new Map(activities.map((a) => [a.id, a]));
  const here = (id: string) => !!known.get(id) && (!subject || known.get(id)!.subject === subject);

  const homework = homeworkToDo(assignments)
    .filter((a) => (subject ? here(a.activity) : true))
    .map((a): Step => {
      const done = a.done
        ? `You've done ${a.done} of ${a.count}.`
        : `${a.count} ${a.count === 1 ? "problem" : "problems"}.`;
      return {
        rule: "homework",
        activity: a.activity,
        title: a.title,
        reason: `${dueWords(a.dueAt, now)}. ${done}`,
        to: homeworkAddress(a.id),
        button: a.done ? "Carry on" : "Start",
      };
    });

  // One for each activity: the one worked on last.
  const latest = progress.underway.filter((u, i, all) => all.findIndex((x) => x.activity === u.activity) === i);
  const underway = latest
    .filter((u) => here(u.activity))
    .map((u): Step => ({
      rule: "underway",
      activity: u.activity,
      title: known.get(u.activity)!.title,
      reason: u.done
        ? `You've done ${u.done} of ${u.count}, and they're saved.`
        : "You've started this one, and it's saved.",
      to: practiceAddress(u.activity, u),
      button: "Carry on",
    }));

  const taken = new Set([...homework, ...underway].map((s) => s.activity).concat(progress.finished));
  const last = progress.last && known.get(progress.last)?.subject;
  const fresh = activities.filter((a) => here(a.id) && !taken.has(a.id));
  const ordered = [...fresh.filter((a) => a.subject === last), ...fresh.filter((a) => a.subject !== last)].map(
    (a): Step => ({
      rule: "new",
      activity: a.id,
      title: a.title,
      reason: "New for you.",
      to: practiceAddress(a.id),
      button: "Start",
    }),
  );
  return [...homework, ...underway, ...ordered].slice(0, MOST);
}

export interface Mark {
  kind: "due" | "underway" | "done";
  words: string;
}

/** At most one mark for each activity: homework first, then practice that was begun, then "Done". */
export function marksFor({ assignments, progress }: Known, now: number): ReadonlyMap<string, Mark> {
  const marks = new Map<string, Mark>(progress.finished.map((id) => [id, { kind: "done", words: "Done" }]));
  // Each of these replaces what's there, so the last one put in wins.
  for (const u of [...progress.underway].reverse())
    marks.set(u.activity, { kind: "underway", words: u.done ? `${u.done} of ${u.count} done` : "Started" });
  for (const a of homeworkToDo(assignments).reverse())
    marks.set(a.activity, { kind: "due", words: dueWords(a.dueAt, now) });
  return marks;
}

/** For a subject's card: "1 due Friday", or "3 due, starting Friday" when the days differ. Null when nothing is. */
export function dueIn(
  { assignments }: Pick<Known, "assignments">,
  now: number,
  has: (activity: string) => boolean,
): string | null {
  const due = homeworkToDo(assignments).filter((a) => has(a.activity));
  if (!due.length) return null;
  const days = new Set(due.map((a) => midnight(a.dueAt)));
  return `${due.length} due${days.size > 1 ? ", starting" : ""} ${dayWords(due[0].dueAt, now)}`;
}
