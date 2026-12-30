import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import type { SqlDriver } from "../db/driver";

const MIGRATIONS = join(import.meta.dirname, "../migrations");

/** Runs these migrations, such as "0005", in order. By default, all of them. */
export function migrate(raw: DatabaseSync, wanted: (number: string) => boolean = () => true) {
  for (const file of readdirSync(MIGRATIONS).sort())
    if (wanted(file.slice(0, 4))) raw.exec(readFileSync(join(MIGRATIONS, file), "utf8"));
}

/** An empty database in memory with every migration applied, for tests. */
export function memoryDatabase(): { db: SqlDriver; raw: DatabaseSync } {
  const raw = new DatabaseSync(":memory:");
  migrate(raw);
  const db: SqlDriver = {
    all: async <Row>(sql: string, params: (string | number | null)[]) => raw.prepare(sql).all(...params) as Row[],
    write: async (statements) => {
      raw.exec("BEGIN");
      try {
        for (const s of statements) raw.prepare(s.sql).run(...s.params);
        raw.exec("COMMIT");
      } catch (e) {
        raw.exec("ROLLBACK");
        throw e;
      }
    },
  };
  return { db, raw };
}
