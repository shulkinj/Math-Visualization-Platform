/** Turning rows into what the pages use. Shared by the teacher's and the student's data. */
import type { Assignment, Override, SavedAttempt, SetSummary } from "../../src/core/classApi";
import type { SkillId } from "../../src/core/practice/skills";

export const ASSIGNMENT = `a.id, a.activity, a.title, a.note, a.settings, a.mode, a.level, a.count, a.points,
  a.opens_at AS opensAt, a.due_at AS dueAt, a.late, a.shared_seed AS sharedSeed, a.extra_points AS extraPoints,
  a.extra_accuracy AS extraAccuracy, a.extra_cap AS extraCap`;
export interface AssignmentRow extends Omit<Assignment, "extra" | "sameForAll"> {
  settings: string;
  sharedSeed: number | null;
  extraPoints: number | null;
  extraAccuracy: number | null;
  extraCap: number | null;
}
export function assignmentFrom(row: AssignmentRow): Assignment {
  const { settings: _, sharedSeed, extraPoints, extraAccuracy, extraCap, ...rest } = row;
  const extra = extraPoints === null ? null : { points: extraPoints, accuracy: extraAccuracy ?? 0, cap: extraCap ?? 0 };
  return { ...rest, sameForAll: sharedSeed !== null, extra };
}

export const OVERRIDE = `o.assignment_id AS assignment, o.user_id AS seat, o.excused, o.due_at AS dueAt, o.restarts,
  o.score`;
export type OverrideRow = Omit<Override, "excused"> & { excused: number };
export const overrideFrom = (row: OverrideRow): Override => ({ ...row, excused: row.excused === 1 });

export const SET = `p.id, p.assignment_id AS assignment, p.user_id AS seat, p.kind, p.number, p.count, p.done, p.correct,
  p.first_try AS firstTry, p.long_way AS longWay, p.answers, p.hints_used AS hintsUsed, p.started_at AS startedAt,
  p.finished_at AS finishedAt, p.fast, p.usual_seconds AS usualSeconds`;
export type SetRow = SetSummary;

export const ATTEMPT = `t.set_id AS setId, t.key, t.problem, t.try, t.response, t.correct, t.long_way AS longWay,
  t.mistake, t.detail, t.skills, t.hints, t.seconds, t.answered_at AS answeredAt, t.received_at AS receivedAt`;
export interface AttemptRow {
  setId: string;
  key: string;
  problem: number;
  try: number;
  response: string;
  correct: number;
  longWay: number;
  mistake: string | null;
  detail: string | null;
  skills: string;
  hints: number;
  seconds: number;
  answeredAt: number;
  receivedAt: number;
}
export const attemptFrom = (r: AttemptRow): SavedAttempt => ({
  index: r.problem,
  response: JSON.parse(r.response) as unknown,
  checked: {
    correct: r.correct === 1,
    skills: JSON.parse(r.skills) as SkillId[],
    ...(r.longWay === 1 && { longWay: true as const }),
    ...(r.mistake !== null && { mistake: r.mistake }),
    ...(r.detail !== null && { detail: r.detail }),
  },
  tryNumber: r.try,
  hints: r.hints,
  seconds: r.seconds,
  answeredAt: r.answeredAt,
  receivedAt: r.receivedAt,
});
