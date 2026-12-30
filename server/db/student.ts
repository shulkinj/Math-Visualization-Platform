import { sameName } from "../../src/core/nickname";
import type { MyNickname, Override, SavedAttempt, SetSummary, SetTotals } from "../../src/core/classApi";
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

export interface StoredSet extends SetSummary {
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
  kind: SetSummary["kind"];
  number: number;
  mode: string | null;
  level: number;
  seed: number;
  problems: unknown[];
  tries: number | null;
}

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
      `SELECT ${SET} FROM practice_sets p WHERE p.user_id = ? AND p.tenant_id = ? ORDER BY p.number`,
      mine,
    );

  const fullSet = async (where: string, params: (string | number)[]): Promise<StoredSet> => {
    const [row] = await db.all<
      SetRow & {
        mode: string | null;
        level: number;
        problems: string;
        tries: number | null;
        hints: string;
        version: number;
      }
    >(
      `SELECT ${SET}, p.mode, p.level, p.problems, p.tries, p.hints, p.version FROM practice_sets p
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

  return {
    id: who.userId,

    async home() {
      const [[seat], work, changes, done, called] = await Promise.all([
        db.all<{ seat: number; classLabel: string }>(
          `SELECT e.seat, c.label AS classLabel FROM enrollments e JOIN classes c ON c.id = e.class_id
            WHERE e.user_id = ? AND e.tenant_id = ?`,
          mine,
        ),
        assignments(),
        overrides(),
        sets(),
        nickname(),
      ]);
      if (!seat) throw new Refused("not-found");
      return { ...seat, nickname: called, assignments: work.map(assignmentFrom), overrides: changes, sets: done };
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
    async addSet(assignment: string, set: NewSet): Promise<StoredSet> {
      await db.write([
        {
          sql: `INSERT INTO practice_sets (id, tenant_id, assignment_id, user_id, kind, number, mode, level, seed,
                  problems, count, tries, hints, started_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                ON CONFLICT (assignment_id, user_id, kind, number) DO NOTHING`,
          params: [
            crypto.randomUUID(),
            who.tenantId,
            assignment,
            who.userId,
            set.kind,
            set.number,
            set.mode,
            set.level,
            set.seed,
            JSON.stringify(set.problems),
            set.problems.length,
            set.tries,
            JSON.stringify(set.problems.map(() => 0)),
            now,
          ],
        },
      ]);
      return fullSet("p.assignment_id = ? AND p.kind = ? AND p.number = ?", [assignment, set.kind, set.number]);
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
      await db.write([
        {
          sql: `UPDATE practice_sets SET version = CASE WHEN version = ? THEN version + 1 END, hints = ?, done = ?,
                  correct = ?, first_try = ?, long_way = ?, answers = ?, hints_used = ?, finished_at = ?,
                  fast = ?, usual_seconds = ?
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
