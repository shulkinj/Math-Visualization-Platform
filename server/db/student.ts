import { sameName } from "../../src/core/nickname";
import type {
  GradebookForm,
  MyNickname,
  Override,
  SavedAttempt,
  SetSummary,
  SetTotals,
  StudentProgress,
} from "../../src/core/classApi";
import { Refused } from "../shape";
import type { SqlDriver } from "./driver";
import {
  ASSIGNMENT,
  ATTEMPT,
  assignmentFrom,
  attemptFrom,
  OVERRIDE,
  overrideFrom,
  SET,
  type AssignmentRow,
  type AttemptRow,
  type OverrideRow,
  type SetRow,
} from "./rows";
import type { SignedIn } from "./signIn";

export interface StoredSet extends Omit<SetSummary, "assignment" | "kind" | "number"> {
  /** Null for practice the student chose. */
  assignment: string | null;
  kind: SetSummary["kind"] | null;
  activity: string;
  mode: string | null;
  level: number;
  problems: unknown[];
  tries: number | null;
  /** Hints taken on each problem. */
  hints: number[];
  version: number;
  attempts: (SavedAttempt & { key: string })[];
}
export interface NewSet {
  activity: string;
  mode: string | null;
  level: number;
  seed: number;
  problems: unknown[];
  tries: number | null;
}

/** Which of an assignment's sets this is. */
export interface HomeworkPlace {
  assignment: string;
  kind: SetSummary["kind"];
  number: number;
}
const DAY = 86_400_000;
/** More than enough to choose a next step from. */
const MOST_UNDERWAY = 20;

/** What a student may see and change: their own seat, and nobody else's. */
export function studentData(db: SqlDriver, who: SignedIn, now: number) {
  const mine = [who.userId, who.tenantId];
  /** The student's record, which outlives any one seat. Goes with `mine`. */
  const RECORD = "(SELECT student_id FROM enrollments WHERE user_id = ? AND tenant_id = ?)";

  /** Homework for this student's class that has opened. */
  const assignments = (id?: string) =>
    db.all<AssignmentRow>(
      `SELECT ${ASSIGNMENT} FROM assignments a JOIN enrollments e ON e.class_id = a.class_id
        WHERE e.user_id = ? AND e.tenant_id = ? AND a.opens_at <= ? ${id ? "AND a.id = ?" : ""}
        ORDER BY a.due_at, a.created_at, a.id`,
      id ? [...mine, now, id] : [...mine, now],
    );
  const overrides = async (): Promise<Override[]> =>
    (
      await db.all<OverrideRow>(`SELECT ${OVERRIDE} FROM overrides o WHERE o.user_id = ? AND o.tenant_id = ?`, mine)
    ).map(overrideFrom);
  const sets = () =>
    db.all<SetRow>(
      `SELECT ${SET} FROM practice_sets p
        WHERE p.user_id = ? AND p.tenant_id = ? AND p.assignment_id IS NOT NULL ORDER BY p.number`,
      mine,
    );
  const progress = async (): Promise<StudentProgress> => {
    const [underway, finished, last] = await Promise.all([
      db.all<StudentProgress["underway"][number]>(
        `SELECT activity, mode, level, done, count FROM practice_sets
          WHERE user_id = ? AND tenant_id = ? AND assignment_id IS NULL AND finished_at IS NULL AND worked_at IS NOT NULL
          ORDER BY worked_at DESC, id LIMIT ${MOST_UNDERWAY}`,
        mine,
      ),
      db.all<{ activity: string }>(
        `SELECT DISTINCT activity FROM practice_sets
          WHERE user_id = ? AND tenant_id = ? AND finished_at IS NOT NULL ORDER BY activity`,
        mine,
      ),
      db.all<{ activity: string }>(
        `SELECT activity FROM practice_sets
          WHERE user_id = ? AND tenant_id = ? AND worked_at IS NOT NULL ORDER BY worked_at DESC, id LIMIT 1`,
        mine,
      ),
    ]);
    return { underway, finished: finished.map((f) => f.activity), last: last[0]?.activity ?? null };
  };

  const fullSet = async (where: string, params: (string | number)[]): Promise<StoredSet> => {
    const [row] = await db.all<
      Omit<SetRow, "assignment" | "kind" | "number"> & {
        assignment: string | null;
        kind: SetSummary["kind"] | null;
        activity: string;
        mode: string | null;
        level: number;
        problems: string;
        tries: number | null;
        hints: string;
        version: number;
      }
    >(
      `SELECT ${SET}, p.activity, p.mode, p.level, p.problems, p.tries, p.hints, p.version FROM practice_sets p
        WHERE p.user_id = ? AND p.tenant_id = ? AND ${where}`,
      [...mine, ...params],
    );
    if (!row) throw new Refused("not-found");
    const attempts = await db.all<AttemptRow>(
      `SELECT ${ATTEMPT} FROM attempts t WHERE t.set_id = ? ORDER BY t.problem, t.try`,
      [row.id],
    );
    return {
      ...row,
      problems: JSON.parse(row.problems) as unknown[],
      hints: JSON.parse(row.hints) as number[],
      attempts: attempts.map((a) => ({ ...attemptFrom(a), key: a.key })),
    };
  };

  const nickname = async (): Promise<MyNickname> => {
    const [row] = await db.all<{
      approved: string | null;
      pass: string | null;
      proposed: string | null;
      refused: number;
    }>(`SELECT approved, pass, proposed, refused FROM nicknames WHERE student_id = ${RECORD}`, mine);
    if (!row) return { approved: null, proposed: null, refused: false };
    const { approved, pass } = row;
    return {
      approved: approved !== null && pass !== null ? { name: approved, pass } : null,
      proposed: row.proposed,
      refused: row.refused === 1,
    };
  };

  const UNDERWAY = `p.user_id = ? AND p.tenant_id = ? AND p.assignment_id IS NULL AND p.finished_at IS NULL
    AND p.activity = ? AND p.mode IS ? AND p.level = ?`;
  const NEW_SET = "id, tenant_id, user_id, activity, mode, level, seed, problems, count, tries, hints, started_at";
  const NEW_SET_VALUES = "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?";
  const newSet = (set: NewSet) => [
    crypto.randomUUID(),
    who.tenantId,
    who.userId,
    set.activity,
    set.mode,
    set.level,
    set.seed,
    JSON.stringify(set.problems),
    set.problems.length,
    set.tries,
    JSON.stringify(set.problems.map(() => 0)),
    now,
  ];

  return {
    id: who.userId,

    async home() {
      const [[seat], work, changes, done, called, soFar] = await Promise.all([
        db.all<{ seat: number; classLabel: string; gradebook: GradebookForm }>(
          `SELECT e.seat, c.label AS classLabel, c.gradebook FROM enrollments e JOIN classes c ON c.id = e.class_id
            WHERE e.user_id = ? AND e.tenant_id = ?`,
          mine,
        ),
        assignments(),
        overrides(),
        sets(),
        nickname(),
        progress(),
      ]);
      if (!seat) throw new Refused("not-found");
      return {
        ...seat,
        nickname: called,
        assignments: work.map(assignmentFrom),
        overrides: changes,
        sets: done,
        progress: soFar,
      };
    },

    /** Waits for the teacher. Until then, any nickname they approved before stays. */
    async proposeNickname(name: string) {
      const others = await db.all<{ approved: string }>(
        `SELECT n.approved FROM nicknames n JOIN enrollments e ON e.student_id = n.student_id
          WHERE n.approved IS NOT NULL AND n.student_id <> ${RECORD}
            AND e.class_id IN (SELECT class_id FROM enrollments WHERE student_id = ${RECORD})`,
        [...mine, ...mine],
      );
      if (others.some((o) => sameName(o.approved, name))) throw new Refused("nickname-taken");
      await db.write([
        {
          sql: `INSERT INTO nicknames (student_id, tenant_id, proposed)
                SELECT student_id, tenant_id, ? FROM enrollments WHERE user_id = ? AND tenant_id = ?
                ON CONFLICT (student_id) DO UPDATE SET refused = 0,
                  proposed = CASE WHEN approved IS excluded.proposed THEN NULL ELSE excluded.proposed END`,
          params: [name, ...mine],
        },
      ]);
    },
    async withdrawNickname() {
      await db.write([{ sql: `UPDATE nicknames SET proposed = NULL WHERE student_id = ${RECORD}`, params: mine }]);
    },

    /** One assignment, with how this student in particular should work on it. */
    async assignment(id: string) {
      const [row] = await assignments(id);
      if (!row) throw new Refused("not-found");
      const [[target], changes, all] = await Promise.all([
        db.all<{ mode: string | null; level: number }>(
          "SELECT mode, level FROM assignment_targets WHERE assignment_id = ? AND user_id = ?",
          [id, who.userId],
        ),
        overrides(),
        sets(),
      ]);
      return {
        assignment: assignmentFrom(row),
        settings: JSON.parse(row.settings) as Record<string, unknown>,
        sharedSeed: row.sharedSeed,
        work: target ?? { mode: row.mode, level: row.level },
        override: changes.find((o) => o.assignment === id) ?? null,
        sets: all.filter((s) => s.assignment === id),
      };
    },

    set: (id: string) => fullSet("p.id = ?", [id]),

    /** Adds the set unless there's one already, perhaps from another device a moment ago. Returns whichever is there. */
    async addSet(at: HomeworkPlace, set: NewSet): Promise<StoredSet> {
      await db.write([
        {
          sql: `INSERT INTO practice_sets (source, assignment_id, kind, number, ${NEW_SET})
                VALUES ('homework', ?, ?, ?, ${NEW_SET_VALUES})
                ON CONFLICT (assignment_id, user_id, kind, number) DO NOTHING`,
          params: [at.assignment, at.kind, at.number, ...newSet(set)],
        },
      ]);
      return fullSet("p.assignment_id = ? AND p.kind = ? AND p.number = ?", [at.assignment, at.kind, at.number]);
    },

    /** The unfinished practice set for this way of working, if there is one. */
    async practice({ activity, mode, level }: Pick<NewSet, "activity" | "mode" | "level">): Promise<StoredSet | null> {
      const [found] = await db.all<{ id: string }>(`SELECT p.id FROM practice_sets p WHERE ${UNDERWAY}`, [
        ...mine,
        activity,
        mode,
        level,
      ]);
      return found ? fullSet("p.id = ?", [found.id]) : null;
    },

    /** How many practice sets were begun in the last day. */
    async practiceToday(): Promise<number> {
      const [{ n }] = await db.all<{ n: number }>(
        `SELECT count(*) AS n FROM practice_sets
          WHERE user_id = ? AND tenant_id = ? AND assignment_id IS NULL AND started_at > ?`,
        [...mine, now - DAY],
      );
      return n;
    },

    /** Adds a practice set, unless one like it is already underway on another device. */
    async addPractice(set: NewSet) {
      await db.write([
        {
          sql: `INSERT INTO practice_sets (source, ${NEW_SET})
                SELECT 'practice', ${NEW_SET_VALUES} WHERE NOT EXISTS (SELECT 1 FROM practice_sets p WHERE ${UNDERWAY})`,
          params: [...newSet(set), ...mine, set.activity, set.mode, set.level],
        },
      ]);
    },

    /**
     * Saves answers with the new totals, all or nothing. If anything was saved since `set` was read, the version
     * won't match, NULL isn't allowed there, and the whole write fails: read the set again and retry.
     */
    async save(
      set: StoredSet,
      answers: (SavedAttempt & { key: string })[],
      hints: number[],
      totals: SetTotals,
      finishedAt: number | null,
      pace: Pick<SetSummary, "fast" | "usualSeconds">,
    ) {
      // Taking a hint alone doesn't count as working on it.
      const last = answers.length ? Math.max(...answers.map((a) => a.answeredAt)) : null;
      const worked = [last, last];
      await db.write([
        {
          sql: `UPDATE practice_sets SET version = CASE WHEN version = ? THEN version + 1 END, hints = ?, done = ?,
                  correct = ?, first_try = ?, long_way = ?, answers = ?, hints_used = ?, finished_at = ?,
                  fast = ?, usual_seconds = ?, worked_at = coalesce(max(worked_at, ?), worked_at, ?)
                 WHERE id = ? AND user_id = ?`,
          params: [
            set.version,
            JSON.stringify(hints),
            totals.done,
            totals.correct,
            totals.firstTry,
            totals.longWay,
            totals.answers,
            totals.hintsUsed,
            finishedAt,
            pace.fast,
            pace.usualSeconds,
            ...worked,
            set.id,
            who.userId,
          ],
        },
        ...answers.map(({ checked, ...a }) => ({
          sql: `INSERT INTO attempts (set_id, problem, try, key, tenant_id, response, correct, long_way, mistake, detail,
                  skills, hints, seconds, answered_at, received_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          params: [
            set.id,
            a.index,
            a.tryNumber,
            a.key,
            who.tenantId,
            JSON.stringify(a.response),
            checked.correct ? 1 : 0,
            checked.longWay ? 1 : 0,
            checked.mistake ?? null,
            checked.detail ?? null,
            JSON.stringify(checked.skills),
            a.hints,
            a.seconds,
            a.answeredAt,
            a.receivedAt,
          ],
        })),
      ]);
    },
  };
}
export type StudentData = ReturnType<typeof studentData>;
