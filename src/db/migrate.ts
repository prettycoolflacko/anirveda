import path from "node:path";
import { migrate } from "drizzle-orm/better-sqlite3/migrator";
import { closeDb, getDb, type AppDb } from "./index";

export function runMigrations(
  dbInstance?: AppDb,
  migrationsFolder: string = path.resolve(process.cwd(), "drizzle")
): void {
  const db = dbInstance ?? getDb();
  migrate(db, { migrationsFolder });
}

const isDirectExecution =
  typeof require !== "undefined" && require.main === module;

const isTsxCliExecution =
  typeof process !== "undefined" &&
  typeof process.argv[1] === "string" &&
  /migrate\.(ts|js|cjs)$/.test(process.argv[1]);

if (isDirectExecution || isTsxCliExecution) {
  try {
    runMigrations();
    console.log("[migrate] Database migrations applied successfully.");
  } finally {
    closeDb();
  }
}
