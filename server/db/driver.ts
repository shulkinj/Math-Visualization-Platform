/** The little that the data layer needs from a database, so Cloudflare D1 and Node's SQLite can both provide it. */
export type SqlValue = string | number | null;

export interface Statement {
  sql: string;
  params: SqlValue[];
}

export interface SqlDriver {
  all<Row>(sql: string, params: SqlValue[]): Promise<Row[]>;
  /** Runs every statement, or none of them if one fails. */
  write(statements: Statement[]): Promise<void>;
}
