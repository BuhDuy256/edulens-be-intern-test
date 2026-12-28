# Database Design

> **Scope:** Defines the SQLite choice, 4-table schema (DDL + constraints), and transaction/query rules enforcing data integrity. For business rules and worked scenarios see [design.md](design.md); for HTTP/JSON contracts see [openapi.yaml](openapi.yaml).

## 1. Storage Choice

- **SQLite** (file-backed for runtime, `:memory:` for isolated tests; supported natively in Node.js 24+ via `node:sqlite`).
- Zero external DB server or Docker setup, while enforcing real relational constraints (`FOREIGN KEY`, `CHECK`, `UNIQUE`, partial unique index) and ACID transactions.
- Connection pragmas: `PRAGMA foreign_keys = ON;` on every connection; `PRAGMA journal_mode = WAL;` for file-backed runs.

## 2. Schema

```mermaid
erDiagram
    students ||--o{ notes : submits
    students ||--o{ profile_items : has_active
    students ||--o{ change_logs : records
    notes ||--o{ profile_items : sources
    notes ||--o{ change_logs : triggers

    students {
        TEXT id PK
        TEXT created_at
        TEXT updated_at
    }
    notes {
        TEXT id PK
        TEXT student_id FK
        TEXT raw_text
        TEXT normalized_text
        TEXT created_at
    }
    profile_items {
        TEXT id PK
        TEXT student_id FK
        TEXT category
        TEXT normalized_key
        TEXT display_value
        TEXT source_note_id FK
        TEXT created_at
        TEXT updated_at
    }
    change_logs {
        TEXT id PK
        TEXT student_id FK
        TEXT source_note_id FK
        TEXT action
        TEXT category
        TEXT old_value
        TEXT new_value
        TEXT created_at
    }
```

```sql
PRAGMA foreign_keys = ON;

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
```

## 3. Data Integrity, Transactions & Core Queries

- **Active snapshot vs. append-only history:** `profile_items` holds only active items (`DELETE` on drop; `UPDATE` in place on goal replacement), while `change_logs` is append-only so history is never overwritten or lost.
- **Duplicate & `A → B → A` invariants:** `UNIQUE (student_id, category, normalized_key)` blocks duplicate active items at the SQL level. `notes` intentionally has **no** `UNIQUE (student_id, normalized_text)` so legitimate reversals (`backend → design → backend`, `join → drop → rejoin`) persist cleanly.
- **Transaction boundary:** Input validation, extraction, and Zod checks run **before** opening a transaction (no write lock held during LLM calls). Effective updates (`>= 1` change) execute inside a single `BEGIN IMMEDIATE ... COMMIT` transaction across `students` (upsert) → `notes` (`INSERT`) → `profile_items` (`INSERT`/`UPDATE`/`DELETE`) → `change_logs` (`INSERT`); zero-change diffs skip all writes; any error triggers `ROLLBACK`.
- **Deterministic recent-log & consecutive-duplicate queries** (tables retain SQLite `rowid` for write-order tie-breaking within the same millisecond):
  ```sql
  -- Latest note check (consecutive duplicate fast-path)
  SELECT normalized_text FROM notes
  WHERE student_id = ?
  ORDER BY created_at DESC, rowid DESC
  LIMIT 1;

  -- Recent changes with source note text (GET /students/:id/profile)
  SELECT c.id, c.action, c.category, c.old_value, c.new_value,
         c.source_note_id, n.raw_text AS source_note_text, c.created_at
  FROM change_logs c
  INNER JOIN notes n ON n.id = c.source_note_id
  WHERE c.student_id = ?
  ORDER BY c.created_at DESC, c.rowid DESC
  LIMIT ?;
  ```
- **Limits & scale path:** Single-process SQLite fits the MVP; at 50k students, migrate to PostgreSQL, add `notes.status` (`pending | processed | failed`) for async workers, and serialize writes per `student_id` (see [AI_WORKFLOW.md](../AI_WORKFLOW.md)).
