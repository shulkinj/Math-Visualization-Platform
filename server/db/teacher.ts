import { sameName } from "../../src/core/nickname";
import type { NicknamePass } from "../../src/core/nickname";
import type {
  AssignmentDetails,
  AssignmentWork,
  ClassDetail,
  ClassInfo,
  ClassSettings,
  NewAssignment,
  NicknameAnswer,
  OverrideValues,
  Seat,
  SetWork,
  Target,
  WorkPage,
  Workspace,
} from "../../src/core/classApi";
import { paceFlag } from "../../src/core/homework";
import { Refused } from "../shape";
import { deleting } from "./deleting";
import type { SqlDriver, SqlValue, Statement } from "./driver";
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

/** A seat's card, as it's stored. */
export interface NewCard {
  subject: string;
}
const SETS_PER_PAGE = 40;

/** Classes this teacher teaches, in their own workspace. Every query about a class starts from it. */
const MINE = "SELECT class_id FROM class_teachers WHERE user_id = ? AND tenant_id = ?";

/** How long homework stays among the things to look at after it was due. */
const LATELY = 14 * 86_400_000;

const sameWork = (a: Omit<AssignmentWork, "count">, b: Omit<AssignmentWork, "count">) =>
  a.mode === b.mode && a.level === b.level;

/** What a teacher may see and change: only classes they teach. Anything else is "not found". */
export function teacherData(db: SqlDriver, who: SignedIn, now: number) {
  const me: SqlValue[] = [who.userId, who.tenantId];

  const audit = (action: string, about: string): Statement => ({
    sql: "INSERT INTO audit_log (tenant_id, user_id, action, about, at) VALUES (?, ?, ?, ?, ?)",
    params: [who.tenantId, who.userId, action, about, now],
  });

  const classes = (id?: string) =>
    db.all<Omit<ClassInfo, "fast" | "next">>(
      `SELECT c.id, c.label, c.gradebook, c.year_end AS yearEnd,
              (SELECT count(*) FROM enrollments e WHERE e.class_id = c.id) AS seats,
              (SELECT count(*) FROM nicknames n JOIN enrollments e ON e.student_id = n.student_id
                WHERE e.class_id = c.id AND n.proposed IS NOT NULL) AS waiting
         FROM classes c
        WHERE c.id IN (${MINE}) ${id ? "AND c.id = ?" : ""}
        ORDER BY c.created_at, c.label`,
      id ? [...me, id] : me,
    );
  /** What each class's card says is due next, and how many sets were done surprisingly fast. */
  const atAGlance = async (all: Awaited<ReturnType<typeof classes>>): Promise<ClassInfo[]> => {
    // The set that counts: the newest, if a student was told to start over.
    const COUNTS = `p.kind = 'required' AND p.number = coalesce(
      (SELECT o.restarts FROM overrides o WHERE o.assignment_id = p.assignment_id AND o.user_id = p.user_id), 0)`;
    const EXCUSED = "SELECT o.user_id FROM overrides o WHERE o.assignment_id = a.id AND o.excused = 1";
    const [due, sets] = await Promise.all([
      db.all<NonNullable<ClassInfo["next"]> & { classId: string }>(
        `SELECT a.class_id AS classId, a.title, a.due_at AS dueAt,
                (SELECT count(*) FROM enrollments e
                  WHERE e.class_id = a.class_id AND e.user_id NOT IN (${EXCUSED})) AS students,
                (SELECT count(*) FROM practice_sets p
                  WHERE p.assignment_id = a.id AND p.finished_at IS NOT NULL AND ${COUNTS}
                    AND p.user_id NOT IN (${EXCUSED})) AS finished
           FROM assignments a
          WHERE a.class_id IN (${MINE}) AND a.opens_at <= ? AND a.due_at >= ?
          ORDER BY a.due_at, a.created_at, a.id`,
        [...me, now, now],
      ),
      db.all<Parameters<typeof paceFlag>[0] & { classId: string }>(
        `SELECT a.class_id AS classId, p.fast, p.done, p.count, p.first_try AS firstTry, p.finished_at AS finishedAt
           FROM practice_sets p JOIN assignments a ON a.id = p.assignment_id
          WHERE a.class_id IN (${MINE}) AND a.due_at >= ? AND p.fast > 0 AND ${COUNTS}`,
        [...me, now - LATELY],
      ),
    ]);
    return all.map((c) => {
      const next = due.find((d) => d.classId === c.id);
      return {
        ...c,
        fast: sets.filter((s) => s.classId === c.id && paceFlag(s)).length,
        next: next ? { title: next.title, dueAt: next.dueAt, finished: next.finished, students: next.students } : null,
      };
    });
  };
  const classOf = async (id: string) => {
    const [found] = await classes(id);
    if (!found) throw new Refused("not-found");
    return found;
  };
  const seatsOf = (classId: string) =>
    db.all<Seat>(
      `SELECT e.user_id AS id, e.seat AS number, n.approved AS nickname, n.proposed
         FROM enrollments e LEFT JOIN nicknames n ON n.student_id = e.student_id
        WHERE e.class_id = ? ORDER BY e.position, e.seat`,
      [classId],
    );
  const assignmentOf = async (id: string) => {
    const [found] = await db.all<AssignmentRow & { classId: string }>(
      `SELECT ${ASSIGNMENT}, a.class_id AS classId FROM assignments a WHERE a.id = ? AND a.class_id IN (${MINE})`,
      [id, ...me],
    );
    if (!found) throw new Refused("not-found");
    return found;
  };
  /** All of these seats, or a refusal if any isn't in the class. */
  const mustSeat = async (classId: string, ids: string[]) => {
    const real = new Set((await seatsOf(classId)).map((s) => s.id));
    if (new Set(ids).size !== ids.length || ids.some((id) => !real.has(id))) throw new Refused("not-found");
  };
  const targetsOf = (assignment: string) =>
    db.all<Target>(
      "SELECT assignment_id AS assignment, user_id AS seat, mode, level FROM assignment_targets WHERE assignment_id = ?",
      [assignment],
    );
  const addTargets = (assignment: string, targets: NewAssignment["targets"]): Statement => ({
    sql: `INSERT INTO assignment_targets (assignment_id, user_id, tenant_id, mode, level)
          SELECT ?, json_extract(value, '$.seat'), ?, json_extract(value, '$.mode'), json_extract(value, '$.level')
            FROM json_each(?)`,
    params: [assignment, who.tenantId, JSON.stringify(targets)],
  });

  const withAttempts = async (sets: (SetRow & { mode: string | null; level: number; problems: string })[]) => {
    const rows = sets.length
      ? await db.all<AttemptRow>(
          `SELECT ${ATTEMPT} FROM attempts t WHERE t.set_id IN (SELECT value FROM json_each(?))
            ORDER BY t.set_id, t.problem, t.try`,
          [JSON.stringify(sets.map((s) => s.id))],
        )
      : [];
    const bySet = new Map<string, AttemptRow[]>();
    for (const r of rows) bySet.set(r.setId, [...(bySet.get(r.setId) ?? []), r]);
    return sets.map((s): SetWork => ({
      ...s,
      problems: JSON.parse(s.problems) as unknown[],
      attempts: (bySet.get(s.id) ?? []).map(attemptFrom),
    }));
  };

  return {
    async workspace(): Promise<Workspace> {
      const [tenant] = await db.all<{ id: string; createdAt: number }>(
        "SELECT id, created_at AS createdAt FROM tenants WHERE id = ?",
        [who.tenantId],
      );
      if (!tenant) throw new Refused("not-found");
      const nicknames = await db.all<NicknamePass>(
        `SELECT DISTINCT n.approved AS name, n.pass FROM nicknames n JOIN enrollments e ON e.student_id = n.student_id
          WHERE n.approved IS NOT NULL AND e.class_id IN (${MINE}) ORDER BY n.approved, n.pass`,
        me,
      );
      return { ...tenant, classes: await atAGlance(await classes()), nicknames };
    },

    async addClass(settings: ClassSettings): Promise<string> {
      const id = crypto.randomUUID();
      await db.write([
        {
          sql: `INSERT INTO classes (id, tenant_id, label, gradebook, year_end, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
          params: [id, who.tenantId, settings.label, settings.gradebook, settings.yearEnd, now],
        },
        {
          sql: "INSERT INTO class_teachers (class_id, user_id, tenant_id) VALUES (?, ?, ?)",
          params: [id, ...me],
        },
        audit("add-class", id),
      ]);
      return id;
    },

    async editClass(id: string, settings: ClassSettings) {
      await classOf(id);
      await db.write([
        {
          sql: "UPDATE classes SET label = ?, gradebook = ?, year_end = ? WHERE id = ?",
          params: [settings.label, settings.gradebook, settings.yearEnd, id],
        },
      ]);
    },

    /** Everything on a class's page. */
    async detail(id: string): Promise<ClassDetail> {
      const info = await classOf(id);
      const inClass = "IN (SELECT id FROM assignments WHERE class_id = ?)";
      const [seats, assignments, targets, overrides, sets] = await Promise.all([
        seatsOf(id),
        db.all<AssignmentRow>(
          `SELECT ${ASSIGNMENT} FROM assignments a WHERE a.class_id = ? ORDER BY a.due_at, a.created_at, a.id`,
          [id],
        ),
        db.all<Target>(
          `SELECT assignment_id AS assignment, user_id AS seat, mode, level FROM assignment_targets
            WHERE assignment_id ${inClass}`,
          [id],
        ),
        db.all<OverrideRow>(`SELECT ${OVERRIDE} FROM overrides o WHERE o.assignment_id ${inClass}`, [id]),
        db.all<SetRow>(`SELECT ${SET} FROM practice_sets p WHERE p.assignment_id ${inClass} ORDER BY p.number`, [id]),
        db.write([audit("view-class", id)]),
      ]);
      return {
        ...info,
        seats,
        assignments: assignments.map(assignmentFrom),
        targets,
        overrides: overrides.map(overrideFrom),
        sets,
      };
    },

    /** New seats at the end of the class. Returns their numbers, one for each card. */
    async addSeats(classId: string, cards: NewCard[], most: number): Promise<number[]> {
      const { seats } = await classOf(classId);
      const [{ lastSeat }] = await db.all<{ lastSeat: number }>(
        "SELECT last_seat AS lastSeat FROM classes WHERE id = ?",
        [classId],
      );
      if (seats + cards.length > most) throw new Refused("bad-request");
      const rows = cards.map((c, i) => ({
        user: crypto.randomUUID(),
        student: crypto.randomUUID(),
        subject: c.subject,
        seat: lastSeat + i + 1,
      }));
      const from = "FROM json_each(?)";
      const json = JSON.stringify(rows);
      await db.write([
        {
          sql: `INSERT INTO users (id, tenant_id, role, created_at)
                SELECT json_extract(value, '$.user'), ?, 'student', ? ${from}`,
          params: [who.tenantId, now, json],
        },
        {
          sql: `INSERT INTO identities (provider, subject, tenant_id, user_id, created_at)
                SELECT 'card', json_extract(value, '$.subject'), ?, json_extract(value, '$.user'), ? ${from}`,
          params: [who.tenantId, now, json],
        },
        {
          sql: `INSERT INTO students (id, tenant_id, created_at)
                SELECT json_extract(value, '$.student'), ?, ? ${from}`,
          params: [who.tenantId, now, json],
        },
        {
          sql: `INSERT INTO enrollments (user_id, student_id, class_id, tenant_id, seat, position, source, created_at)
                SELECT json_extract(value, '$.user'), json_extract(value, '$.student'), ?, ?,
                       json_extract(value, '$.seat'),
                       json_extract(value, '$.seat'), 'card', ? ${from}`,
          params: [classId, who.tenantId, now, json],
        },
        { sql: "UPDATE classes SET last_seat = ? WHERE id = ?", params: [lastSeat + cards.length, classId] },
        audit("add-seats", classId),
      ]);
      return rows.map((r) => r.seat);
    },

    /** Swaps cards for new ones. The old ones stop working at once. Returns the seats' numbers, in the same order. */
    async replaceCards(classId: string, seats: string[], cards: NewCard[]): Promise<number[]> {
      await classOf(classId);
      await mustSeat(classId, seats);
      const json = JSON.stringify(seats.map((user, i) => ({ user, subject: cards[i].subject })));
      const theirs = "user_id IN (SELECT json_extract(value, '$.user') FROM json_each(?))";
      await db.write([
        { sql: `DELETE FROM sessions WHERE ${theirs}`, params: [json] },
        { sql: `DELETE FROM identities WHERE provider = 'card' AND ${theirs}`, params: [json] },
        {
          sql: `INSERT INTO identities (provider, subject, tenant_id, user_id, created_at)
                SELECT 'card', json_extract(value, '$.subject'), ?, json_extract(value, '$.user'), ?
                  FROM json_each(?)`,
          params: [who.tenantId, now, json],
        },
        ...seats.map((s) => audit("replace-card", s)),
      ]);
      const numbers = new Map((await seatsOf(classId)).map((s) => [s.id, s.number]));
      return seats.map((s) => numbers.get(s)!);
    },

    /** Puts the seats in this order. It must list them all. */
    async reorder(classId: string, seats: string[]) {
      const { seats: count } = await classOf(classId);
      await mustSeat(classId, seats);
      if (seats.length !== count) throw new Refused("bad-request");
      await db.write([
        {
          sql: `UPDATE enrollments SET position = (SELECT key FROM json_each(?) WHERE value = user_id)
                 WHERE class_id = ?`,
          params: [JSON.stringify(seats), classId],
        },
      ]);
    },

    async assign(spec: NewAssignment, seedFor: () => number) {
      const known = new Set<string>();
      const seatsIn = new Map<string, Set<string>>();
      for (const c of new Set(spec.classes)) {
        await classOf(c);
        seatsIn.set(c, new Set((await seatsOf(c)).map((s) => s.id)));
        for (const s of seatsIn.get(c)!) known.add(s);
      }
      if (spec.targets.some((t) => !known.has(t.seat))) throw new Refused("not-found");
      const { extra } = spec;
      await db.write(
        [...seatsIn].flatMap(([classId, seats]) => {
          const id = crypto.randomUUID();
          return [
            {
              sql: `INSERT INTO assignments (id, tenant_id, class_id, activity, title, note, settings, mode, level, count,
                      points, opens_at, due_at, late, shared_seed, extra_points, extra_accuracy, extra_cap, created_at)
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
              params: [
                id,
                who.tenantId,
                classId,
                spec.activity,
                spec.title,
                spec.note,
                JSON.stringify(spec.settings),
                spec.mode,
                spec.level,
                spec.count,
                spec.points,
                spec.opensAt,
                spec.dueAt,
                spec.late,
                spec.sameForAll ? seedFor() : null,
                extra?.points ?? null,
                extra?.accuracy ?? null,
                extra?.cap ?? null,
                now,
              ],
            },
            addTargets(
              id,
              spec.targets.filter((t) => seats.has(t.seat)),
            ),
            audit("assign", id),
          ];
        }),
      );
    },

    /** Which activity an assignment is for, to check the mode and level against. */
    activityOf: async (id: string) => (await assignmentOf(id)).activity,

    /** Changes an assignment. How students work can't change for anyone who has started. */
    async editAssignment(id: string, spec: AssignmentDetails & AssignmentWork & { targets: NewAssignment["targets"] }) {
      const was = await assignmentOf(id);
      await mustSeat(
        was.classId,
        spec.targets.map((t) => t.seat),
      );
      const started = await db.all<{ seat: string }>(
        `SELECT p.user_id AS seat FROM practice_sets p
           LEFT JOIN overrides o ON o.assignment_id = p.assignment_id AND o.user_id = p.user_id
          WHERE p.assignment_id = ? AND p.kind = 'required' AND p.number = coalesce(o.restarts, 0)`,
        [id],
      );
      const oldTargets = await targetsOf(id);
      const workFor = (seat: string, all: typeof spec.targets, usual: AssignmentWork) =>
        all.find((t) => t.seat === seat) ?? usual;
      if (
        started.length > 0 &&
        (spec.count !== was.count ||
          !sameWork(spec, was) ||
          started.some((s) => !sameWork(workFor(s.seat, spec.targets, spec), workFor(s.seat, oldTargets, was))))
      )
        throw new Refused("started");
      const { extra } = spec;
      await db.write([
        {
          sql: `UPDATE assignments SET title = ?, note = ?, mode = ?, level = ?, count = ?, points = ?, opens_at = ?,
                  due_at = ?, late = ?, extra_points = ?, extra_accuracy = ?, extra_cap = ? WHERE id = ?`,
          params: [
            spec.title,
            spec.note,
            spec.mode,
            spec.level,
            spec.count,
            spec.points,
            spec.opensAt,
            spec.dueAt,
            spec.late,
            extra?.points ?? null,
            extra?.accuracy ?? null,
            extra?.cap ?? null,
            id,
          ],
        },
        { sql: "DELETE FROM assignment_targets WHERE assignment_id = ?", params: [id] },
        addTargets(id, spec.targets),
        audit("edit-assignment", id),
      ]);
    },

    /** Changes the result for one student. `restart` also gives them a fresh set, keeping the old one. */
    async override(id: string, seat: string, values: OverrideValues, restart: boolean) {
      const { classId } = await assignmentOf(id);
      await mustSeat(classId, [seat]);
      await db.write([
        {
          sql: `INSERT INTO overrides (assignment_id, user_id, tenant_id, excused, due_at, restarts, score)
                VALUES (?, ?, ?, ?, ?, 0, ?)
                ON CONFLICT (assignment_id, user_id) DO UPDATE
                  SET excused = excluded.excused, due_at = excluded.due_at, score = excluded.score`,
          params: [id, seat, who.tenantId, values.excused ? 1 : 0, values.dueAt, values.score],
        },
        // Only if they've begun the current one, so pressing twice does nothing more.
        ...(restart
          ? [
              {
                sql: `UPDATE overrides SET restarts = restarts + 1
                       WHERE assignment_id = ? AND user_id = ? AND EXISTS (
                         SELECT 1 FROM practice_sets p WHERE p.assignment_id = overrides.assignment_id
                            AND p.user_id = overrides.user_id AND p.kind = 'required' AND p.number = restarts)`,
                params: [id, seat],
              },
            ]
          : []),
        audit(restart ? "restart" : "override", `${id} ${seat}`),
      ]);
    },

    /** All of one student's work on one assignment. */
    async work(id: string, seat: string): Promise<SetWork[]> {
      const { classId } = await assignmentOf(id);
      await mustSeat(classId, [seat]);
      const sets = await db.all<SetRow & { mode: string | null; level: number; problems: string }>(
        `SELECT ${SET}, p.mode, p.level, p.problems FROM practice_sets p
          WHERE p.assignment_id = ? AND p.user_id = ? ORDER BY p.kind DESC, p.number`,
        [id, seat],
      );
      await db.write([audit("view-work", `${id} ${seat}`)]);
      return withAttempts(sets);
    },

    /** Says yes or no to nicknames. Does nothing about one the student has changed since the teacher saw it. */
    async decideNicknames(classId: string, answers: NicknameAnswer[]) {
      await classOf(classId);
      const ids = answers.map((a) => a.seat);
      await mustSeat(classId, ids);
      const yes = answers.filter((a) => a.decision === "approve");
      const taken = (await seatsOf(classId)).flatMap((s) =>
        s.nickname !== null && !ids.includes(s.id) ? [s.nickname] : [],
      );
      for (const { nickname } of yes) {
        if (taken.some((t) => sameName(t, nickname))) throw new Refused("nickname-taken");
        taken.push(nickname);
      }
      const set = {
        approve: "approved = proposed, pass = ?, proposed = NULL, refused = 0 WHERE proposed",
        refuse: "proposed = NULL, refused = 1 WHERE proposed",
        remove: "approved = NULL, pass = NULL, refused = 1 WHERE approved",
      };
      await db.write(
        answers.flatMap(({ seat, nickname, decision }) => [
          {
            sql: `UPDATE nicknames SET ${set[decision]} = ?
                   AND student_id = (SELECT student_id FROM enrollments WHERE user_id = ?)`,
            params: [...(decision === "approve" ? [crypto.randomUUID()] : []), nickname, seat],
          },
          audit(`${decision}-nickname`, seat),
        ]),
      );
    },

    /** Every answer on these assignments, a page at a time, for a spreadsheet. */
    async exportWork(classId: string, assignments: string[], after: string | null): Promise<WorkPage> {
      await classOf(classId);
      if (after === null) await db.write([audit("export", classId)]);
      const sets = await db.all<SetRow & { mode: string | null; level: number; problems: string }>(
        `SELECT ${SET}, p.mode, p.level, p.problems FROM practice_sets p JOIN assignments a ON a.id = p.assignment_id
          WHERE a.class_id = ? AND a.id IN (SELECT value FROM json_each(?)) AND p.id > ? ORDER BY p.id LIMIT ?`,
        [classId, JSON.stringify(assignments), after ?? "", SETS_PER_PAGE],
      );
      return { sets: await withAttempts(sets), next: sets.length === SETS_PER_PAGE ? sets.at(-1)!.id : null };
    },

    async deleteAssignment(id: string) {
      await assignmentOf(id);
      await db.write([...deleting("assignment", "SELECT ?", [id], now), audit("delete-assignment", id)]);
    },
    async deleteSeats(classId: string, seats: string[]) {
      await classOf(classId);
      await mustSeat(classId, seats);
      const ids = JSON.stringify(seats);
      await db.write([
        ...deleting("student", "SELECT value FROM json_each(?)", [ids], now),
        ...seats.map((s) => audit("delete-student", s)),
      ]);
    },
    async deleteClass(id: string) {
      await classOf(id);
      await db.write([...deleting("class", "SELECT ?", [id], now), audit("delete-class", id)]);
    },
    /** Every class this teacher has, and everyone in them. Their own account stays. */
    async deleteEverything() {
      await db.write([...deleting("class", MINE, me, now), audit("delete-everything", who.tenantId)]);
    },
  };
}
export type TeacherData = ReturnType<typeof teacherData>;
