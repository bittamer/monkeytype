import { randomUUID } from "node:crypto";
import type { DatabaseSync } from "node:sqlite";
import type { TypingResult } from "@monkeytype/typing-core";
import { resolveTuiDataPaths, type DataPathOptions } from "./paths.js";
import { openSqliteDatabase } from "./sqlite.js";

export type ResultStoreOptions = DataPathOptions & {
  databasePath?: string;
  now?: () => Date;
  id?: () => string;
};

export type ResultContext = {
  terminal?: string | null;
  terminalColumns?: number | null;
  terminalRows?: number | null;
};

export type SavedResult = {
  id: string;
  createdAt: string;
  result: TypingResult;
  isPb: boolean;
  terminal: string | null;
  terminalColumns: number | null;
  terminalRows: number | null;
};

export type ResultListOptions = {
  limit?: number;
  mode?: TypingResult["mode"];
  language?: string;
};

export type PersonalBest = {
  pbKey: string;
  resultId: string;
  wpm: number;
  accuracy: number;
  createdAt: string;
};

export class ResultStore {
  private readonly db: DatabaseSync;
  private readonly now: () => Date;
  private readonly id: () => string;

  public constructor(
    db: DatabaseSync,
    options: Pick<ResultStoreOptions, "now" | "id"> = {},
  ) {
    this.db = db;
    this.now = options.now ?? (() => new Date());
    this.id = options.id ?? randomUUID;
    migrate(db);
  }

  public saveResult(
    result: TypingResult,
    context: ResultContext = {},
  ): SavedResult {
    if (!isValidForStorage(result)) {
      throw new Error("Invalid or bailed out results are not saved");
    }

    const id = this.id();
    const createdAt = this.now().toISOString();
    const pbKey = personalBestKey(result);
    let isPb = false;

    this.db.exec("BEGIN IMMEDIATE");
    try {
      const currentPb = this.getPersonalBest(pbKey);
      isPb =
        currentPb === null ||
        result.wpm > currentPb.wpm ||
        (result.wpm === currentPb.wpm && result.accuracy > currentPb.accuracy);
      insertResult(this.db, id, createdAt, result, context);
      if (isPb) {
        upsertPersonalBest(this.db, pbKey, id, result, createdAt);
      }
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }

    return {
      id,
      createdAt,
      result,
      isPb,
      terminal: context.terminal ?? null,
      terminalColumns: context.terminalColumns ?? null,
      terminalRows: context.terminalRows ?? null,
    };
  }

  public listResults(options: ResultListOptions = {}): SavedResult[] {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 500);
    const conditions: string[] = [];
    const params: (number | string)[] = [];
    if (options.mode !== undefined) {
      conditions.push("mode = ?");
      params.push(options.mode);
    }
    if (options.language !== undefined) {
      conditions.push("language = ?");
      params.push(options.language);
    }
    const where =
      conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";
    const rows = this.db
      .prepare(
        `
          SELECT results.*,
            EXISTS (
              SELECT 1 FROM personal_bests
              WHERE personal_bests.result_id = results.id
            ) AS is_pb
          FROM results
          ${where}
          ORDER BY created_at DESC, id DESC
          LIMIT ?
        `,
      )
      .all(...params, limit);
    return rows.map((row) => rowToSavedResult(row));
  }

  public getResult(id: string): SavedResult | null {
    const row = this.db
      .prepare(
        `
          SELECT results.*,
            EXISTS (
              SELECT 1 FROM personal_bests
              WHERE personal_bests.result_id = results.id
            ) AS is_pb
          FROM results
          WHERE id = ?
        `,
      )
      .get(id);
    return row === undefined ? null : rowToSavedResult(row);
  }

  public listPersonalBests(): PersonalBest[] {
    return this.db
      .prepare("SELECT * FROM personal_bests ORDER BY wpm DESC, accuracy DESC")
      .all()
      .map((row) => rowToPersonalBest(row));
  }

  public getPersonalBest(pbKey: string): PersonalBest | null {
    const row = this.db
      .prepare("SELECT * FROM personal_bests WHERE pb_key = ?")
      .get(pbKey);
    return row === undefined ? null : rowToPersonalBest(row);
  }

  public close(): void {
    this.db.close();
  }
}

export async function openResultStore(
  options: ResultStoreOptions = {},
): Promise<ResultStore> {
  const paths = resolveTuiDataPaths(options);
  const db = await openSqliteDatabase(
    options.databasePath ?? paths.databasePath,
  );
  return new ResultStore(db, options);
}

export function personalBestKey(result: TypingResult): string {
  return [
    result.mode,
    result.mode2,
    result.language,
    result.punctuation ? "p" : "no-p",
    result.numbers ? "n" : "no-n",
    result.difficulty,
    result.blindMode ? "blind" : "sighted",
    result.lazyMode ? "lazy" : "strict",
    result.stopOnError,
  ].join(":");
}

function migrate(db: DatabaseSync): void {
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

    applyV1Schema(db);
    validateV1Schema(db);
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}

function applyV1Schema(db: DatabaseSync): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS results (
      id TEXT PRIMARY KEY,
      created_at TEXT NOT NULL,
      mode TEXT NOT NULL,
      mode2 INTEGER NOT NULL,
      language TEXT NOT NULL,
      wpm REAL NOT NULL,
      raw_wpm REAL NOT NULL,
      accuracy REAL NOT NULL,
      consistency REAL NOT NULL,
      key_consistency REAL,
      duration_seconds REAL NOT NULL,
      char_correct INTEGER NOT NULL,
      char_incorrect INTEGER NOT NULL,
      char_extra INTEGER NOT NULL,
      char_missed INTEGER NOT NULL,
      char_total INTEGER NOT NULL,
      punctuation INTEGER NOT NULL,
      numbers INTEGER NOT NULL,
      difficulty TEXT NOT NULL,
      blind_mode INTEGER NOT NULL,
      lazy_mode INTEGER NOT NULL,
      stop_on_error TEXT NOT NULL,
      bailed_out INTEGER NOT NULL,
      invalid_reason TEXT,
      terminal TEXT,
      terminal_columns INTEGER,
      terminal_rows INTEGER,
      chart_data_json TEXT NOT NULL,
      result_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS results_created_at_idx
      ON results(created_at DESC);
    CREATE INDEX IF NOT EXISTS results_mode_language_idx
      ON results(mode, language, created_at DESC);

    CREATE TABLE IF NOT EXISTS personal_bests (
      pb_key TEXT PRIMARY KEY,
      result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE,
      wpm REAL NOT NULL,
      accuracy REAL NOT NULL,
      created_at TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (1, datetime('now'));
  `);
}

function validateV1Schema(db: DatabaseSync): void {
  assertTableColumns(db, "results", [
    "id",
    "created_at",
    "mode",
    "mode2",
    "language",
    "wpm",
    "raw_wpm",
    "accuracy",
    "consistency",
    "key_consistency",
    "duration_seconds",
    "char_correct",
    "char_incorrect",
    "char_extra",
    "char_missed",
    "char_total",
    "punctuation",
    "numbers",
    "difficulty",
    "blind_mode",
    "lazy_mode",
    "stop_on_error",
    "bailed_out",
    "invalid_reason",
    "terminal",
    "terminal_columns",
    "terminal_rows",
    "chart_data_json",
    "result_json",
  ]);
  assertTableColumns(db, "personal_bests", [
    "pb_key",
    "result_id",
    "wpm",
    "accuracy",
    "created_at",
  ]);
}

function assertTableColumns(
  db: DatabaseSync,
  table: "results" | "personal_bests",
  requiredColumns: string[],
): void {
  const rows = db.prepare(`PRAGMA table_info(${table})`).all();
  const columns = new Set(
    rows.map((row) => assertString((row as Record<string, unknown>)["name"])),
  );
  const missing = requiredColumns.filter((column) => !columns.has(column));
  if (missing.length > 0) {
    throw new Error(
      `Local data schema is missing ${table} columns: ${missing.join(", ")}`,
    );
  }
}

function isValidForStorage(result: TypingResult): boolean {
  return !result.bailedOut && result.invalidReason === null;
}

function insertResult(
  db: DatabaseSync,
  id: string,
  createdAt: string,
  result: TypingResult,
  context: ResultContext,
): void {
  db.prepare(`
    INSERT INTO results (
      id, created_at, mode, mode2, language, wpm, raw_wpm, accuracy,
      consistency, key_consistency, duration_seconds, char_correct,
      char_incorrect, char_extra, char_missed, char_total, punctuation,
      numbers, difficulty, blind_mode, lazy_mode, stop_on_error, bailed_out,
      invalid_reason, terminal, terminal_columns, terminal_rows,
      chart_data_json, result_json
    ) VALUES (
      ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?
    )
  `).run(
    id,
    createdAt,
    result.mode,
    result.mode2,
    result.language,
    result.wpm,
    result.rawWpm,
    result.accuracy,
    result.consistency,
    result.keyConsistency,
    result.durationSeconds,
    result.charStats.correct,
    result.charStats.incorrect,
    result.charStats.extra,
    result.charStats.missed,
    result.charTotal,
    result.punctuation ? 1 : 0,
    result.numbers ? 1 : 0,
    result.difficulty,
    result.blindMode ? 1 : 0,
    result.lazyMode ? 1 : 0,
    result.stopOnError,
    result.bailedOut ? 1 : 0,
    result.invalidReason,
    context.terminal ?? null,
    context.terminalColumns ?? null,
    context.terminalRows ?? null,
    JSON.stringify(result.chartData),
    JSON.stringify(result),
  );
}

function upsertPersonalBest(
  db: DatabaseSync,
  pbKey: string,
  resultId: string,
  result: TypingResult,
  createdAt: string,
): void {
  db.prepare(`
    INSERT INTO personal_bests(pb_key, result_id, wpm, accuracy, created_at)
    VALUES (?, ?, ?, ?, ?)
    ON CONFLICT(pb_key) DO UPDATE SET
      result_id = excluded.result_id,
      wpm = excluded.wpm,
      accuracy = excluded.accuracy,
      created_at = excluded.created_at
    WHERE excluded.wpm > personal_bests.wpm
      OR (
        excluded.wpm = personal_bests.wpm
        AND excluded.accuracy > personal_bests.accuracy
      )
  `).run(pbKey, resultId, result.wpm, result.accuracy, createdAt);
}

function rowToSavedResult(row: unknown): SavedResult {
  const data = row as Record<string, unknown>;
  const result = JSON.parse(assertString(data["result_json"])) as TypingResult;
  return {
    id: assertString(data["id"]),
    createdAt: assertString(data["created_at"]),
    result,
    isPb: Boolean(assertNumber(data["is_pb"] ?? 0)),
    terminal: nullableString(data["terminal"]),
    terminalColumns: nullableNumber(data["terminal_columns"]),
    terminalRows: nullableNumber(data["terminal_rows"]),
  };
}

function rowToPersonalBest(row: unknown): PersonalBest {
  const data = row as Record<string, unknown>;
  return {
    pbKey: assertString(data["pb_key"]),
    resultId: assertString(data["result_id"]),
    wpm: assertNumber(data["wpm"]),
    accuracy: assertNumber(data["accuracy"]),
    createdAt: assertString(data["created_at"]),
  };
}

function assertString(value: unknown): string {
  if (typeof value !== "string") throw new Error("Expected string from sqlite");
  return value;
}

function assertNumber(value: unknown): number {
  if (typeof value !== "number") throw new Error("Expected number from sqlite");
  return value;
}

function nullableString(value: unknown): string | null {
  return value === null ? null : assertString(value);
}

function nullableNumber(value: unknown): number | null {
  return value === null ? null : assertNumber(value);
}
