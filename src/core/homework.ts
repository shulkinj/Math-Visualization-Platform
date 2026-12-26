/**
 * What a student's work on an assignment comes to. The server, the teacher's table, the spreadsheet and the
 * student's page all use these, so they can't disagree.
 */
import type {
  Assignment,
  AssignmentDetails,
  ExtraCredit,
  GradebookForm,
  HomeworkStatus,
  OverrideValues,
  SetSummary,
} from "./classApi";

type Dates = Pick<AssignmentDetails, "dueAt" | "late">;
type Changes = OverrideValues & { restarts: number };

export const dueFor = (a: Dates, o?: OverrideValues | null) => o?.dueAt ?? a.dueAt;

/** No more work is taken. */
export const isClosed = (a: Dates, o: OverrideValues | null | undefined, at: number) =>
  a.late === "close" && at > dueFor(a, o);

/** The homework itself, out of all a student's sets: the newest, if they were told to start over. */
export function requiredSet<S extends Pick<SetSummary, "kind" | "number">>(sets: readonly S[], restarts = 0) {
  return sets.find((s) => s.kind === "required" && s.number === restarts);
}

export function statusOf(
  a: Dates,
  o: Changes | null | undefined,
  set: Pick<SetSummary, "answers" | "finishedAt"> | undefined,
  now: number,
): HomeworkStatus {
  if (o?.excused) return "excused";
  const due = dueFor(a, o);
  if (set?.finishedAt != null) return set.finishedAt > due ? "late" : "done";
  if (set?.answers) return "partly";
  return now > due ? "missing" : "not-started";
}

const round = (n: number) => Math.round(n * 100) / 100;

/**
 * Homework is marked by completion: a problem that's right in the end earns full points, however many tries or hints
 * it took. Those are kept and shown separately. Null when excused, or when nothing is due yet and nothing is done.
 */
export function pointsFor(
  a: Dates & Pick<Assignment, "points">,
  o: Changes | null | undefined,
  set: Pick<SetSummary, "answers" | "finishedAt" | "correct" | "count"> | undefined,
  now: number,
): number | null {
  if (o?.excused) return null;
  if (o?.score != null) return o.score;
  if (statusOf(a, o, set, now) === "not-started") return null;
  return set ? round((a.points * set.correct) / set.count) : 0;
}

/** What to copy into the gradebook. Null leaves the cell empty. */
export function gradebookValue(
  form: GradebookForm,
  a: Dates & Pick<Assignment, "points">,
  o: Changes | null | undefined,
  set: Pick<SetSummary, "answers" | "finishedAt" | "correct" | "count"> | undefined,
  now: number,
): string | number | null {
  const status = statusOf(a, o, set, now);
  if (status === "excused") return "Excused";
  const points = pointsFor(a, o, set, now);
  if (form === "points") return points;
  if (form === "percent") return points === null ? null : a.points > 0 ? round((100 * points) / a.points) : 100;
  if (status === "done" || status === "late") return "Done";
  // Work that isn't due yet isn't "not done".
  return now > dueFor(a, o) ? "Not done" : null;
}

/**
 * Something about a student's speed that a teacher may want to look into. It never changes a grade, and it's a sign,
 * not proof: a "perfect" student may simply know the skill well.
 */
export type PaceFlag = "perfect" | "rushing";
/** Too few to say anything about. */
const FEWEST_TO_JUDGE = 3;

export function paceFlag(s: Pick<SetSummary, "fast" | "done" | "count" | "firstTry" | "finishedAt">): PaceFlag | null {
  if (s.done < FEWEST_TO_JUDGE) return null;
  // Nearly all of them fast, and every one right the first time.
  if (s.finishedAt !== null && s.firstTry === s.count && s.fast >= 0.8 * s.count) return "perfect";
  // Two thirds and not half, because guessing between two choices gets about half right.
  return s.fast >= 0.5 * s.done && s.firstTry < (2 / 3) * s.done ? "rushing" : null;
}

/**
 * The number to type into Google Classroom, which has no "done". A class marked as done or not done gets all of the
 * points or none.
 */
export function classroomValue(
  form: GradebookForm,
  a: Dates & Pick<Assignment, "points">,
  o: Changes | null | undefined,
  set: Pick<SetSummary, "answers" | "finishedAt" | "correct" | "count"> | undefined,
  now: number,
): string | number | null {
  if (form !== "done" || o?.score != null) return gradebookValue("points", a, o, set, now);
  const value = gradebookValue("done", a, o, set, now);
  return value === "Done" ? a.points : value === "Not done" ? 0 : value;
}

/** Whether an extra set was good enough. Judged on first tries, because with enough tries everything ends up right. */
export const countsAsExtra = (rules: ExtraCredit, s: Pick<SetSummary, "firstTry" | "count" | "finishedAt">) =>
  s.finishedAt !== null && 100 * s.firstTry >= rules.accuracy * s.count;

/** Extra credit. It's kept apart from the homework's points and can only add. */
export function extraFor(
  rules: ExtraCredit | null,
  sets: readonly Pick<SetSummary, "kind" | "firstTry" | "count" | "finishedAt">[],
) {
  const extra = sets.filter((s) => s.kind === "extra");
  const good = rules ? extra.filter((s) => countsAsExtra(rules, s)).length : 0;
  const counted = Math.min(good, rules?.cap ?? 0);
  return {
    finished: extra.filter((s) => s.finishedAt !== null).length,
    counted,
    points: round(counted * (rules?.points ?? 0)),
    underway: extra.some((s) => s.finishedAt === null),
  };
}
