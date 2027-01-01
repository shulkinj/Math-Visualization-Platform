-- Bug reports from anyone. Nothing says who sent one, and nothing links to a class or a student.
CREATE TABLE bug_reports (
  id TEXT PRIMARY KEY,
  section TEXT NOT NULL CHECK (section IN ('learn', 'practice', 'play', 'other')),
  -- The activity's or game's id. Null for something else.
  item TEXT,
  comment TEXT NOT NULL,
  at INTEGER NOT NULL
) STRICT;
CREATE INDEX bug_reports_by_time ON bug_reports (at);
