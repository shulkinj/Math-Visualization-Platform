-- A nickname each student may choose. Nobody but the student and their teacher sees one until the teacher approves it.
CREATE TABLE nicknames (
  user_id TEXT PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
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
CREATE INDEX nicknames_by_tenant ON nicknames (tenant_id);
