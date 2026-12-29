import { DatabaseSync } from "node:sqlite";

export function createDatabase(dbPath = ":memory:"): DatabaseSync {
  return new DatabaseSync(dbPath);
}
