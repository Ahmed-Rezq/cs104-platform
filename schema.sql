CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  code TEXT NOT NULL,
  code_digest TEXT UNIQUE NOT NULL,
  joined INTEGER NOT NULL,
  last_active INTEGER NOT NULL,
  visit_count INTEGER NOT NULL DEFAULT 0,
  last_visit INTEGER,
  suggestions_done INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS students_by_joined ON students(joined DESC, id DESC);

CREATE TABLE IF NOT EXISTS sessions (
  token_digest TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  expires INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS sessions_by_expiry ON sessions(expires);
CREATE INDEX IF NOT EXISTS sessions_by_student ON sessions(student_id);

CREATE TABLE IF NOT EXISTS progress (
  student_id TEXT NOT NULL,
  part_id INTEGER NOT NULL,
  position INTEGER NOT NULL DEFAULT 0,
  duration INTEGER NOT NULL DEFAULT 0,
  completed INTEGER NOT NULL DEFAULT 0,
  note_opens INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (student_id, part_id)
);

CREATE TABLE IF NOT EXISTS browser_visits (
  browser_digest TEXT PRIMARY KEY NOT NULL
);

CREATE TABLE IF NOT EXISTS daily_visits (
  day TEXT PRIMARY KEY NOT NULL,
  visits INTEGER NOT NULL,
  first_at INTEGER NOT NULL,
  last_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS student_browsers (
  student_id TEXT NOT NULL,
  browser_digest TEXT NOT NULL,
  seen_at INTEGER NOT NULL,
  PRIMARY KEY (student_id, browser_digest)
);
CREATE INDEX IF NOT EXISTS student_browsers_by_browser ON student_browsers(browser_digest);

CREATE TABLE IF NOT EXISTS suggestions (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  additions TEXT NOT NULL,
  subject TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS suggestions_by_time ON suggestions(created_at DESC);

CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER
);
CREATE INDEX IF NOT EXISTS messages_by_student ON messages(student_id, created_at DESC);

CREATE TABLE IF NOT EXISTS recoveries (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  browser_digest TEXT NOT NULL,
  note TEXT,
  created_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  decided_at INTEGER
);
CREATE INDEX IF NOT EXISTS recoveries_by_status ON recoveries(status, created_at DESC);

CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  stage INTEGER NOT NULL,
  sent_at INTEGER NOT NULL,
  pressed_at INTEGER
);
CREATE INDEX IF NOT EXISTS reminders_by_student ON reminders(student_id, sent_at);

CREATE TABLE IF NOT EXISTS admin (
  pass_digest TEXT PRIMARY KEY NOT NULL,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_digest TEXT PRIMARY KEY NOT NULL,
  expires INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS level_messages (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  trigger_key TEXT NOT NULL,
  band TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  button_label TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'draft',
  created_at INTEGER NOT NULL,
  approved_at INTEGER,
  seen_at INTEGER,
  pressed_at INTEGER,
  UNIQUE (student_id, trigger_key)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alerts (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT,
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  button_label TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  mode TEXT NOT NULL DEFAULT 'gate'
);
CREATE INDEX IF NOT EXISTS alerts_by_time ON alerts(created_at DESC);

CREATE TABLE IF NOT EXISTS alert_states (
  alert_id TEXT NOT NULL,
  student_id TEXT NOT NULL,
  seen_at INTEGER,
  pressed_at INTEGER,
  PRIMARY KEY (alert_id, student_id)
);

CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY NOT NULL,
  student_id TEXT NOT NULL,
  from_role TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  read_at INTEGER,
  status TEXT NOT NULL DEFAULT 'draft',
  sent_at INTEGER
);
CREATE INDEX IF NOT EXISTS chat_by_student ON chat_messages(student_id, created_at);

CREATE TABLE IF NOT EXISTS account_matches (
  id TEXT PRIMARY KEY NOT NULL,
  typed_name TEXT NOT NULL,
  student_id TEXT,
  candidate_count INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL,
  claimed_at INTEGER
);
