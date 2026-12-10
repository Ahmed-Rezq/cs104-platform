// Schema shared by the Node driver and (later) a Cloudflare D1 driver.
// SQL is plain SQLite so it ports to D1 unchanged.

const DDL = `
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS students (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  code         TEXT NOT NULL UNIQUE,
  created_at   TEXT NOT NULL,
  last_seen_at TEXT
);

CREATE TABLE IF NOT EXISTS parts (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  number     INTEGER NOT NULL,
  title      TEXT NOT NULL,
  subtitle   TEXT,
  youtube_id TEXT,
  video_file TEXT,
  note_file  TEXT,
  note_name  TEXT,
  published  INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS progress (
  student_id  TEXT NOT NULL,
  part_id     INTEGER NOT NULL,
  position_s  REAL NOT NULL DEFAULT 0,
  watched_s   REAL NOT NULL DEFAULT 0,
  duration_s  REAL NOT NULL DEFAULT 0,
  percent     REAL NOT NULL DEFAULT 0,
  completed   INTEGER NOT NULL DEFAULT 0,
  updated_at  TEXT NOT NULL,
  PRIMARY KEY (student_id, part_id)
);

CREATE TABLE IF NOT EXISTS note_opens (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id  TEXT NOT NULL,
  part_id     INTEGER NOT NULL,
  opened_at   TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS events (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT,
  part_id    INTEGER,
  kind       TEXT NOT NULL,
  at         TEXT NOT NULL,
  meta       TEXT
);

CREATE INDEX IF NOT EXISTS idx_progress_part ON progress (part_id);
CREATE INDEX IF NOT EXISTS idx_events_at ON events (at);
CREATE INDEX IF NOT EXISTS idx_note_opens_student ON note_opens (student_id, part_id);
`;

const SEED_PARTS = [
  {
    number: 1,
    title: 'لغة الآلة',
    subtitle: 'الجيل الأول من لغات البرمجة: أصفار وآحاد وأوامر المعالج',
  },
  {
    number: 2,
    title: 'لغة التجميع (Assembly)',
    subtitle: 'الجيل الثاني: أسماء بدل الأرقام، ومعالج لسه قريب',
  },
  {
    number: 3,
    title: 'اللغات الإجرائية (Procedural)',
    subtitle: 'الجيل الثالث: خطوات مرتبة، وكود يشبه الكلام',
  },
  {
    number: 4,
    title: 'البرمجة الكائنية (OOP)',
    subtitle: 'الجيل الرابع: قوالب وكائنات بدل أوامر متفرقة',
  },
  {
    number: 5,
    title: 'منخفضة المستوى مقابل عالية المستوى',
    subtitle: 'قريب من الجهاز ولا بعيد عنه، ومين في النص',
  },
];

module.exports = { DDL, SEED_PARTS };
