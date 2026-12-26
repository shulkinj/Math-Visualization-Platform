-- How fast a student worked, so a teacher can notice. Never part of a grade.

-- Problems whose first answer came surprisingly fast.
ALTER TABLE practice_sets ADD COLUMN fast INTEGER NOT NULL DEFAULT 0;
-- The middle time to a first answer. Null until there is one.
ALTER TABLE practice_sets ADD COLUMN usual_seconds INTEGER;
