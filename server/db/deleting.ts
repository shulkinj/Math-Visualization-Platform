import { KEEP_REPORT_DAYS } from "../../src/core/reports";
import type { SqlDriver, Statement } from "./driver";

const DAY = 86_400_000;
/** How long after the end of the school year a class is kept. */
export const KEEP_CLASS_DAYS = 60;
/** Longer than Cloudflare can restore an old copy (30 days at most), so nothing deleted can come back unnoticed. */
const KEEP_DELETIONS_DAYS = 45;
const KEEP_AUDIT_DAYS = 400;

/**
 * A student's record goes with their last seat, and takes everything on it. Always in the same write as deleting the
 * seats. A seat and its record are made in one write too, so a record without a seat is never a new one.
 */
export const DELETE_EMPTY_RECORDS =
  "DELETE FROM students WHERE NOT EXISTS (SELECT 1 FROM enrollments e WHERE e.student_id = students.id)";

export type Deleted = "student" | "class" | "assignment";

/**
 * Deletes these and everything that hangs on them, and notes what was deleted. `ids` is a SELECT of ids that must
 * already be limited to what the caller may delete.
 */
export function deleting(kind: Deleted, ids: string, params: Statement["params"], now: number): Statement[] {
  const note = (what: Deleted, select: string): Statement => ({
    sql: `INSERT OR REPLACE INTO deletions (id, tenant_id, kind, at)
          SELECT id, tenant_id, '${what}', ? FROM ${what === "student" ? "users" : what === "class" ? "classes" : "assignments"}
           WHERE id IN (${select})`,
    params: [now, ...params],
  });
  const remove = (table: string, select: string): Statement => ({
    sql: `DELETE FROM ${table} WHERE id IN (${select})`,
    params,
  });
  const records: Statement = { sql: DELETE_EMPTY_RECORDS, params: [] };
  if (kind === "assignment") return [note(kind, ids), remove("assignments", ids)];
  if (kind === "student") {
    // Never a teacher, whatever the caller asked for.
    const students = `SELECT id FROM users WHERE role = 'student' AND id IN (${ids})`;
    return [note(kind, students), remove("users", students), records];
  }
  const students = `SELECT user_id FROM enrollments WHERE class_id IN (${ids})`;
  return [note("student", students), note("class", ids), remove("users", students), remove("classes", ids), records];
}

/** Runs once a day: classes whose year ended 60 days ago, and old notes and bug reports. Also repeats deletions, after a restore. */
export async function deleteExpired(db: SqlDriver, now: number) {
  const before = now - KEEP_CLASS_DAYS * DAY;
  const again = (kind: Deleted) => deleting(kind, "SELECT id FROM deletions WHERE kind = ?", [kind], now);
  await db.write([
    {
      sql: `INSERT INTO audit_log (tenant_id, action, about, at)
            SELECT tenant_id, 'delete-expired-class', id, ? FROM classes WHERE year_end < ?`,
      params: [now, before],
    },
    ...deleting("class", "SELECT id FROM classes WHERE year_end < ?", [before], now),
    ...(["assignment", "student", "class"] as const).flatMap(again),
    { sql: "DELETE FROM deletions WHERE at < ?", params: [now - KEEP_DELETIONS_DAYS * DAY] },
    { sql: "DELETE FROM bug_reports WHERE at < ?", params: [now - KEEP_REPORT_DAYS * DAY] },
    { sql: "DELETE FROM audit_log WHERE at < ?", params: [now - KEEP_AUDIT_DAYS * DAY] },
  ]);
}
