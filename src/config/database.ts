import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS students (
  id TEXT PRIMARY KEY,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS notes (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  raw_text TEXT NOT NULL,
  normalized_text TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS profile_items (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('skills', 'interests', 'experiences', 'goals')),
  normalized_key TEXT NOT NULL,
  display_value TEXT NOT NULL,
  source_note_id TEXT NOT NULL REFERENCES notes(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (student_id, category, normalized_key)
);

-- SQL-enforced invariant: at most one active primary goal per student
CREATE UNIQUE INDEX IF NOT EXISTS idx_profile_items_single_goal
  ON profile_items (student_id)
  WHERE category = 'goals';

CREATE TABLE IF NOT EXISTS change_logs (
  id TEXT PRIMARY KEY,
  student_id TEXT NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  source_note_id TEXT NOT NULL REFERENCES notes(id),
  action TEXT NOT NULL CHECK (action IN ('added', 'updated', 'removed')),
  category TEXT NOT NULL CHECK (category IN ('skills', 'interests', 'experiences', 'goals')),
  old_value TEXT,
  new_value TEXT,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_notes_student_recent
  ON notes (student_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_profile_items_student
  ON profile_items (student_id, category);

CREATE INDEX IF NOT EXISTS idx_change_logs_student_recent
  ON change_logs (student_id, created_at DESC);
`;

export function createDatabase(dbPath = ":memory:"): DatabaseSync {
  if (dbPath !== ":memory:") {
    mkdirSync(dirname(dbPath), { recursive: true });
  }

  const db = new DatabaseSync(dbPath);
  db.exec("PRAGMA foreign_keys = ON;");
  if (dbPath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL;");
  }
  db.exec(SCHEMA_SQL);
  return db;
}
