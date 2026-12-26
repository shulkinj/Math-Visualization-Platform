-- Classes, homework and results. Students are seat numbers: there is nowhere here to put a student's name.
-- Times are milliseconds since 1970. Ids are random. Deleting a user, class or assignment deletes all that hangs on it.

CREATE TABLE classes (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  label TEXT NOT NULL,
  gradebook TEXT NOT NULL CHECK (gradebook IN ('done', 'points', 'percent')),
  -- Everything about the class is deleted 60 days after this.
  year_end INTEGER NOT NULL,
  -- The highest seat ever given out. Numbers aren't reused, so an old name can't land on a new student.
  last_seat INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX classes_by_tenant ON classes (tenant_id);

CREATE TABLE class_teachers (
  class_id TEXT NOT NULL REFERENCES classes (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  PRIMARY KEY (class_id, user_id)
) STRICT;
CREATE INDEX class_teachers_by_user ON class_teachers (user_id);

CREATE TABLE enrollments (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes (id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  seat INTEGER NOT NULL,
  -- The order of the teacher's gradebook.
  position INTEGER NOT NULL,
  -- Where the student came from. Later, perhaps a school's own list.
  source TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (class_id, seat)
) STRICT;

CREATE TABLE assignments (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes (id) ON DELETE CASCADE,
  activity TEXT NOT NULL,
  title TEXT NOT NULL,
  note TEXT NOT NULL,
  -- The same p, lock and hide a share link holds, as JSON.
  settings TEXT NOT NULL,
  mode TEXT,
  level INTEGER NOT NULL,
  count INTEGER NOT NULL,
  points REAL NOT NULL,
  opens_at INTEGER NOT NULL,
  due_at INTEGER NOT NULL,
  late TEXT NOT NULL CHECK (late IN ('accept', 'close')),
  -- Set when the whole class gets the same problems.
  shared_seed INTEGER,
  extra_points REAL,
  extra_accuracy INTEGER,
  extra_cap INTEGER,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX assignments_by_class ON assignments (class_id);

-- A different way to work, for one student.
CREATE TABLE assignment_targets (
  assignment_id TEXT NOT NULL REFERENCES assignments (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  mode TEXT,
  level INTEGER NOT NULL,
  PRIMARY KEY (assignment_id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX assignment_targets_by_user ON assignment_targets (user_id);

-- What the teacher changed for one student. The work itself is never altered.
CREATE TABLE overrides (
  assignment_id TEXT NOT NULL REFERENCES assignments (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  excused INTEGER NOT NULL,
  due_at INTEGER,
  -- How many times the student was given a fresh set to start over.
  restarts INTEGER NOT NULL,
  score REAL,
  PRIMARY KEY (assignment_id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX overrides_by_user ON overrides (user_id);

CREATE TABLE practice_sets (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  assignment_id TEXT NOT NULL REFERENCES assignments (id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('required', 'extra')),
  -- Counts from 0 for each kind. A second required set means the student started over.
  number INTEGER NOT NULL,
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
  started_at INTEGER NOT NULL,
  finished_at INTEGER,
  -- Goes up with every change. NOT NULL is what makes a save based on old totals fail: see student.ts.
  version INTEGER NOT NULL DEFAULT 0,
  UNIQUE (assignment_id, user_id, kind, number)
) STRICT;
CREATE INDEX practice_sets_by_user ON practice_sets (user_id);

-- Every answer. Counted once each: `key` stops a resend, and the primary key stops two devices.
CREATE TABLE attempts (
  set_id TEXT NOT NULL REFERENCES practice_sets (id) ON DELETE CASCADE,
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

-- Who looked at, exported, changed or deleted student records. Ids only.
CREATE TABLE audit_log (
  id INTEGER PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  -- Null when the daily clean-up did it.
  user_id TEXT,
  action TEXT NOT NULL,
  about TEXT NOT NULL,
  at INTEGER NOT NULL
) STRICT;
CREATE INDEX audit_log_by_time ON audit_log (at);

-- What was deleted, so it can be deleted again if an old copy of the database is ever restored.
CREATE TABLE deletions (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('student', 'class', 'assignment')),
  at INTEGER NOT NULL
) STRICT;
