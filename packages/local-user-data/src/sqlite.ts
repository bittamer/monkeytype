import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { DatabaseSync } from "node:sqlite";

let sqliteModule: Promise<typeof import("node:sqlite")> | undefined;

export async function openSqliteDatabase(
  filePath: string,
): Promise<DatabaseSync> {
  if (filePath !== ":memory:") {
    await mkdir(path.dirname(filePath), { recursive: true });
  }
  const { DatabaseSync } = await loadSqlite();
  const db = new DatabaseSync(filePath);
  db.exec("PRAGMA foreign_keys = ON");
  if (filePath !== ":memory:") {
    db.exec("PRAGMA journal_mode = WAL");
    db.exec("PRAGMA synchronous = NORMAL");
  }
  return db;
}

async function loadSqlite(): Promise<typeof import("node:sqlite")> {
  sqliteModule ??= importSqliteWithoutExperimentalWarning();
  return sqliteModule;
}

async function importSqliteWithoutExperimentalWarning(): Promise<
  typeof import("node:sqlite")
> {
  const emitWarning = process.emitWarning.bind(
    process,
  ) as typeof process.emitWarning;
  process.emitWarning = (() => undefined) as typeof process.emitWarning;
  try {
    return await import("node:sqlite");
  } finally {
    process.emitWarning = emitWarning;
  }
}
