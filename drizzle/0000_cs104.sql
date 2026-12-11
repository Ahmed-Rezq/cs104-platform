CREATE TABLE cs104_students (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  code_digest TEXT UNIQUE NOT NULL,
  joined INTEGER NOT NULL,
  last_active INTEGER NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 0,
  last_visit INTEGER
);
--> statement-breakpoint
CREATE INDEX cs104_students_by_joined ON cs104_students(joined DESC, id DESC);
--> statement-breakpoint
CREATE TABLE cs104_sessions (
  token_digest TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL REFERENCES cs104_students(id) ON DELETE CASCADE,
  expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX cs104_sessions_by_expiry ON cs104_sessions(expires);
--> statement-breakpoint
CREATE TABLE cs104_progress (
  student_id TEXT NOT NULL REFERENCES cs104_students(id) ON DELETE CASCADE,
  part_id INTEGER NOT NULL CHECK (part_id BETWEEN 1 AND 5),
  position INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0 CHECK (completed IN (0, 1)),
  note_opens INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, part_id)
);
--> statement-breakpoint
CREATE TABLE cs104_browser_visits (
  browser_digest TEXT PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE cs104_daily_visits (
  day TEXT PRIMARY KEY NOT NULL,
  visits INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);
