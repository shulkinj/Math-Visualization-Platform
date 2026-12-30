-- A student record, separate from a class seat. A seat (a `users` row with its enrollment) belongs to one class, and
-- its work goes with it. What isn't about one class, such as a nickname, belongs to the record. A record could later
-- have seats in more than one class, but nothing joins two seats yet. It has no name, address or seat number, and it's
-- deleted with its last seat: see db/deleting.ts.
CREATE TABLE students (
  id TEXT PRIMARY KEY,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
) STRICT;
CREATE INDEX students_by_tenant ON students (tenant_id);

-- One new random id for each seat there is now, written the way crypto.randomUUID() does.
CREATE TABLE new_records (user_id TEXT PRIMARY KEY, id TEXT NOT NULL UNIQUE) STRICT;
INSERT INTO new_records (user_id, id)
  SELECT user_id, substr(h, 1, 8) || '-' || substr(h, 9, 4) || '-4' || substr(h, 14, 3) || '-a' || substr(h, 18, 3)
                  || '-' || substr(h, 21, 12)
    FROM (SELECT user_id, lower(hex(randomblob(16))) AS h FROM enrollments);
INSERT INTO students (id, tenant_id, created_at)
  SELECT r.id, e.tenant_id, e.created_at FROM enrollments e JOIN new_records r ON r.user_id = e.user_id;

-- Copied to a new table, because SQLite can't add a column that must have a value. Nothing refers to either of these.
CREATE TABLE enrollments_new (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
  student_id TEXT NOT NULL REFERENCES students (id) ON DELETE CASCADE,
  class_id TEXT NOT NULL REFERENCES classes (id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  seat INTEGER NOT NULL,
  -- The order of the teacher's gradebook.
  position INTEGER NOT NULL,
  -- Where the student came from. Later, perhaps a school's own list.
  source TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  UNIQUE (class_id, seat),
  UNIQUE (class_id, student_id)
) STRICT;
INSERT INTO enrollments_new (user_id, student_id, class_id, tenant_id, seat, position, source, created_at)
  SELECT e.user_id, r.id, e.class_id, e.tenant_id, e.seat, e.position, e.source, e.created_at
    FROM enrollments e JOIN new_records r ON r.user_id = e.user_id;

CREATE TABLE nicknames_new (
  student_id TEXT PRIMARY KEY REFERENCES students (id) ON DELETE CASCADE,
  tenant_id TEXT NOT NULL REFERENCES tenants (id) ON DELETE CASCADE,
  approved TEXT,
  -- Random. The student's screen shows it in a game to prove the nickname is theirs: see src/core/nicknamePass.ts.
  pass TEXT,
  -- Waiting for the teacher. The approved one, if any, stays in use meanwhile.
  proposed TEXT,
  -- The teacher said no to the last one, which isn't kept.
  refused INTEGER NOT NULL DEFAULT 0,
  CHECK ((approved IS NULL) = (pass IS NULL))
) STRICT;
INSERT INTO nicknames_new (student_id, tenant_id, approved, pass, proposed, refused)
  SELECT r.id, n.tenant_id, n.approved, n.pass, n.proposed, n.refused
    FROM nicknames n JOIN new_records r ON r.user_id = n.user_id;

DROP TABLE nicknames;
DROP TABLE enrollments;
DROP TABLE new_records;
ALTER TABLE nicknames_new RENAME TO nicknames;
ALTER TABLE enrollments_new RENAME TO enrollments;
CREATE INDEX nicknames_by_tenant ON nicknames (tenant_id);
CREATE INDEX enrollments_by_student ON enrollments (student_id);
