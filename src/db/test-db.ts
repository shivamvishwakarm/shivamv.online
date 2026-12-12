import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";
import type { AppDatabase } from "./client";

/**
 * Creates an in-memory SQLite database with all Drizzle SQL migrations applied.
 * Intended for unit and integration tests.
 */
export function createTestDb(): {
  db: AppDatabase;
  sqlite: Database.Database;
  close: () => void;
} {
  const sqlite = new Database(":memory:");
  sqlite.pragma("foreign_keys = ON");

  const migrationsDir = path.resolve(process.cwd(), "drizzle");
  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((file) => file.endsWith(".sql"))
    .sort();

  for (const file of sqlFiles) {
    const sql = fs.readFileSync(path.join(migrationsDir, file), "utf8");
    // Drizzle-kit separates statements with `--> statement-breakpoint`
    const statements = sql.split("--> statement-breakpoint");
    for (const stmt of statements) {
      const trimmed = stmt.trim();
      if (trimmed) {
        sqlite.exec(trimmed);
      }
    }
  }

  const db = drizzle(sqlite, { schema }) as unknown as AppDatabase;
  return {
    db,
    sqlite,
    close: () => sqlite.close(),
  };
}
