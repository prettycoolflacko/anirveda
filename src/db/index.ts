import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "@/db/schema";

export type AppDb = BetterSQLite3Database<typeof schema>;

export interface DbConnection {
  sqlite: Database.Database;
  db: AppDb;
}

export function createDbForPath(dbPath: string): DbConnection {
  if (dbPath !== ":memory:") {
    fs.mkdirSync(path.dirname(path.resolve(dbPath)), { recursive: true });
  }

  const sqlite = new Database(dbPath);
  // Mandatory PRAGMAs in exact order required by AGENTS.md
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");
  sqlite.pragma("synchronous = NORMAL");

  const db = drizzle(sqlite, { schema });
  return { sqlite, db };
}

declare global {
  var __kosTrackerDbConn: DbConnection | undefined;
}

function getConnection(): DbConnection {
  if (!globalThis.__kosTrackerDbConn) {
    const dbPath = process.env.DATABASE_PATH ?? "./data/kos.db";
    globalThis.__kosTrackerDbConn = createDbForPath(dbPath);
  }
  return globalThis.__kosTrackerDbConn;
}

export function getDb(): AppDb {
  return getConnection().db;
}

export function getSqlite(): Database.Database {
  return getConnection().sqlite;
}

export function closeDb(): void {
  if (globalThis.__kosTrackerDbConn) {
    globalThis.__kosTrackerDbConn.sqlite.close();
    globalThis.__kosTrackerDbConn = undefined;
  }
}
