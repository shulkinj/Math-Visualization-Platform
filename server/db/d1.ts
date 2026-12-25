import type { SqlDriver, SqlValue } from "./driver";

/** The parts of Cloudflare's D1 used here, described so that this folder needs none of Cloudflare's types. */
interface D1Statement {
  bind(...values: SqlValue[]): D1Statement;
  all<Row>(): Promise<{ results: Row[] }>;
}
export interface D1Like {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<unknown>;
}

export const d1Driver = (db: D1Like): SqlDriver => ({
  all: async <Row>(sql: string, params: SqlValue[]) =>
    (
      await db
        .prepare(sql)
        .bind(...params)
        .all<Row>()
    ).results,
  // D1 runs a batch as one transaction.
  write: async (statements) => void (await db.batch(statements.map((s) => db.prepare(s.sql).bind(...s.params)))),
});
