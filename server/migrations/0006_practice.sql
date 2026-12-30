-- Practice sets with no assignment behind them: practice a signed-in student chose themself, and later, work a guest
-- adds after signing in.
--
-- SQLite can't make a column optional, so the table is copied. Dropping `practice_sets` would also delete every answer,
-- because answers are deleted with their set. So both tables are copied, and the answers' old table goes first.

CREATE TABLE practice_sets_new (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  source TEXT NOT NULL CHECK (source IN ('homework', 'practice', 'guest')),
  activity TEXT NOT NULL,
  -- These three only for homework.
  assignment_id TEXT REFERENCES assignments (id) ON DELETE CASCADE,
  kind TEXT CHECK (kind IN ('required', 'extra')),
  -- Counts from 0 for each kind. A second required set means the student started over.
  number INTEGER,
  mode TEXT,
  level INTEGER NOT NULL,
  seed INTEGER NOT NULL,
  -- Kept as they were made, so old work can be read after an activity changes.
  problems TEXT NOT NULL,
  count INTEGER NOT NULL,
  tries INTEGER,
  -- Hints taken on each problem, as JSON.
  hints TEXT NOT NULL,
  -- Running totals, so a class's results don't need every answer read.
  done INTEGER NOT NULL DEFAULT 0,
  correct INTEGER NOT NULL DEFAULT 0,
  first_try INTEGER NOT NULL DEFAULT 0,
  long_way INTEGER NOT NULL DEFAULT 0,
  answers INTEGER NOT NULL DEFAULT 0,
  hints_used INTEGER NOT NULL DEFAULT 0,
  -- Problems whose first answer came surprisingly fast.
  fast INTEGER NOT NULL DEFAULT 0,
  -- The middle time to a first answer. Null until there is one.
  usual_seconds INTEGER,
  started_at INTEGER NOT NULL,
  -- The last answer. Null until there is one: a set that was only opened isn't where a student left off.
  worked_at INTEGER,
  finished_at INTEGER,
  -- Goes up with every change. NOT NULL is what makes a save based on old totals fail: see student.ts.
  version INTEGER NOT NULL DEFAULT 0,
  UNIQUE (assignment_id, user_id, kind, number),
  CHECK ((assignment_id IS NULL) = (kind IS NULL) AND (assignment_id IS NULL) = (number IS NULL)),
  CHECK (source <> 'homework' OR assignment_id IS NOT NULL)
) STRICT;
INSERT INTO practice_sets_new (id, tenant_id, user_id, source, activity, assignment_id, kind, number, mode, level, seed,
    problems, count, tries, hints, done, correct, first_try, long_way, answers, hints_used, fast, usual_seconds,
    started_at, worked_at, finished_at, version)
  SELECT p.id, p.tenant_id, p.user_id, 'homework', a.activity, p.assignment_id, p.kind, p.number, p.mode, p.level, p.seed,
      p.problems, p.count, p.tries, p.hints, p.done, p.correct, p.first_try, p.long_way, p.answers, p.hints_used, p.fast,
      p.usual_seconds, p.started_at, (SELECT max(t.answered_at) FROM attempts t WHERE t.set_id = p.id), p.finished_at,
      p.version
    FROM practice_sets p JOIN assignments a ON a.id = p.assignment_id;

-- Every answer. Counted once each: `key` stops a resend, and the primary key stops two devices.
CREATE TABLE attempts_new (
  set_id TEXT NOT NULL REFERENCES practice_sets_new (id) ON DELETE CASCADE,
  problem INTEGER NOT NULL,
  try INTEGER NOT NULL,
  key TEXT NOT NULL,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  response TEXT NOT NULL,
  correct INTEGER NOT NULL,
  long_way INTEGER NOT NULL,
  mistake TEXT,
  detail TEXT,
  skills TEXT NOT NULL,
  hints INTEGER NOT NULL,
  -- Time on the problem, only to notice someone stuck. Never graded.
  seconds INTEGER NOT NULL,
  answered_at INTEGER NOT NULL,
  -- Later than answered_at when the student had no connection.
  received_at INTEGER NOT NULL,
  PRIMARY KEY (set_id, problem, try),
  UNIQUE (set_id, key)
) STRICT, WITHOUT ROWID;
INSERT INTO attempts_new (set_id, problem, try, key, tenant_id, response, correct, long_way, mistake, detail, skills,
    hints, seconds, answered_at, received_at)
  SELECT set_id, problem, try, key, tenant_id, response, correct, long_way, mistake, detail, skills, hints, seconds,
      answered_at, received_at
    FROM attempts;

DROP TABLE attempts;
DROP TABLE practice_sets;
-- Renaming also renames what `attempts` refers to.
ALTER TABLE practice_sets_new RENAME TO practice_sets;
ALTER TABLE attempts_new RENAME TO attempts;
CREATE INDEX practice_sets_by_user ON practice_sets (user_id);
