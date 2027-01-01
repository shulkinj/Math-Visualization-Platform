import type { BugReport } from "../../src/core/reports";
import { Refused } from "../shape";
import type { SqlDriver } from "./driver";

const DAY = 86_400_000;
/** From everyone together. Far more than a real day brings, so nobody can fill the database. */
export const MOST_A_DAY = 300;

/** Bug reports. They can only be added here: `npm run reports` reads them. */
export function reportData(db: SqlDriver, now: number) {
  return {
    async add({ section, item, comment }: BugReport) {
      const [{ lately }] = await db.all<{ lately: number }>("SELECT count(*) AS lately FROM bug_reports WHERE at > ?", [
        now - DAY,
      ]);
      if (lately >= MOST_A_DAY) throw new Refused("enough-today");
      await db.write([
        {
          sql: "INSERT INTO bug_reports (id, section, item, comment, at) VALUES (?, ?, ?, ?, ?)",
          params: [crypto.randomUUID(), section, section === "other" ? null : item, comment, now],
        },
      ]);
    },
  };
}
export type ReportData = ReturnType<typeof reportData>;
