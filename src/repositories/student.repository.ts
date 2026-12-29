import type { DatabaseSync } from "node:sqlite";
import type {
  ActiveProfileItem,
  Category,
  ChangeAction,
  ChangeLogEntry,
  CommitProfileUpdateInput,
} from "../types/student.types.js";

const CATEGORIES: readonly Category[] = [
  "skills",
  "interests",
  "experiences",
  "goals",
];
const ACTIONS: readonly ChangeAction[] = ["added", "updated", "removed"];

function readString(row: Record<string, unknown>, key: string): string {
  const value = row[key];
  if (typeof value !== "string") {
    throw new Error(`Expected string column "${key}".`);
  }
  return value;
}

function readNullableString(
  row: Record<string, unknown>,
  key: string,
): string | null {
  const value = row[key];
  if (value === null || value === undefined) {
    return null;
  }
  if (typeof value !== "string") {
    throw new Error(`Expected nullable string column "${key}".`);
  }
  return value;
}

function readCategory(row: Record<string, unknown>, key: string): Category {
  const value = readString(row, key);
  if (!CATEGORIES.includes(value as Category)) {
    throw new Error(`Unexpected category "${value}".`);
  }
  return value as Category;
}

function readAction(row: Record<string, unknown>, key: string): ChangeAction {
  const value = readString(row, key);
  if (!ACTIONS.includes(value as ChangeAction)) {
    throw new Error(`Unexpected action "${value}".`);
  }
  return value as ChangeAction;
}

export class StudentRepository {
  constructor(private readonly db: DatabaseSync) {}

  studentExists(studentId: string): boolean {
    const row = this.db
      .prepare("SELECT 1 AS present FROM students WHERE id = ?")
      .get(studentId);
    return row !== undefined;
  }

  getLatestNormalizedNoteText(studentId: string): string | null {
    const row = this.db
      .prepare(
        `SELECT normalized_text AS normalizedText
         FROM notes
         WHERE student_id = ?
         ORDER BY created_at DESC, rowid DESC
         LIMIT 1`,
      )
      .get(studentId);
    return row === undefined ? null : readString(row, "normalizedText");
  }

  getActiveProfileItems(studentId: string): ActiveProfileItem[] {
    const rows = this.db
      .prepare(
        `SELECT id, category, normalized_key AS normalizedKey,
                display_value AS displayValue, source_note_id AS sourceNoteId,
                updated_at AS updatedAt
         FROM profile_items
         WHERE student_id = ?
         ORDER BY created_at ASC, rowid ASC`,
      )
      .all(studentId);
    return rows.map((row) => ({
      id: readString(row, "id"),
      category: readCategory(row, "category"),
      normalizedKey: readString(row, "normalizedKey"),
      displayValue: readString(row, "displayValue"),
      sourceNoteId: readString(row, "sourceNoteId"),
      updatedAt: readString(row, "updatedAt"),
    }));
  }

  getRecentChanges(studentId: string, limit: number): ChangeLogEntry[] {
    const rows = this.db
      .prepare(
        `SELECT c.id AS id, c.action AS action, c.category AS category,
                c.old_value AS oldValue, c.new_value AS newValue,
                c.source_note_id AS sourceNoteId,
                n.raw_text AS sourceNoteText, c.created_at AS createdAt
         FROM change_logs c
         INNER JOIN notes n ON n.id = c.source_note_id
         WHERE c.student_id = ?
         ORDER BY c.created_at DESC, c.rowid DESC
         LIMIT ?`,
      )
      .all(studentId, limit);
    return rows.map((row) => ({
      id: readString(row, "id"),
      action: readAction(row, "action"),
      category: readCategory(row, "category"),
      oldValue: readNullableString(row, "oldValue"),
      newValue: readNullableString(row, "newValue"),
      sourceNoteId: readString(row, "sourceNoteId"),
      sourceNoteText: readString(row, "sourceNoteText"),
      createdAt: readString(row, "createdAt"),
    }));
  }

  commitProfileUpdate(input: CommitProfileUpdateInput): void {
    this.db.exec("BEGIN IMMEDIATE;");
    try {
      this.db
        .prepare(
          `INSERT INTO students (id, created_at, updated_at)
           VALUES (?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET updated_at = excluded.updated_at`,
        )
        .run(input.studentId, input.timestamp, input.timestamp);

      this.db
        .prepare(
          `INSERT INTO notes (id, student_id, raw_text, normalized_text, created_at)
           VALUES (?, ?, ?, ?, ?)`,
        )
        .run(
          input.noteId,
          input.studentId,
          input.rawNote,
          input.normalizedNote,
          input.timestamp,
        );

      const insertItem = this.db.prepare(
        `INSERT INTO profile_items
         (id, student_id, category, normalized_key, display_value,
          source_note_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      const updateItem = this.db.prepare(
        `UPDATE profile_items
         SET normalized_key = ?, display_value = ?, source_note_id = ?, updated_at = ?
         WHERE id = ? AND student_id = ? AND category = ?`,
      );
      const deleteItem = this.db.prepare(
        `DELETE FROM profile_items WHERE id = ? AND student_id = ?`,
      );

      for (const mutation of input.mutations) {
        if (mutation.kind === "insert") {
          insertItem.run(
            mutation.itemId,
            input.studentId,
            mutation.category,
            mutation.normalizedKey,
            mutation.displayValue,
            input.noteId,
            input.timestamp,
            input.timestamp,
          );
        } else if (mutation.kind === "update") {
          updateItem.run(
            mutation.normalizedKey,
            mutation.displayValue,
            input.noteId,
            input.timestamp,
            mutation.itemId,
            input.studentId,
            mutation.category,
          );
        } else {
          deleteItem.run(mutation.itemId, input.studentId);
        }
      }

      const insertChange = this.db.prepare(
        `INSERT INTO change_logs
         (id, student_id, source_note_id, action, category, old_value, new_value, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      );
      for (const change of input.changes) {
        insertChange.run(
          change.id,
          input.studentId,
          input.noteId,
          change.action,
          change.category,
          change.oldValue,
          change.newValue,
          input.timestamp,
        );
      }

      this.db.exec("COMMIT;");
    } catch (error) {
      try {
        this.db.exec("ROLLBACK;");
      } catch {
        // Transaction is already inactive; preserve the original failure.
      }
      throw error;
    }
  }
}
