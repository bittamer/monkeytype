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
  practiceWords?: string[];
  tags?: string[];
  eventLog?: unknown[];
};

export type SavedResult = {
  id: string;
  createdAt: string;
  result: TypingResult;
  isPb: boolean;
  terminal: string | null;
  terminalColumns: number | null;
  terminalRows: number | null;
  tags: string[];
  xp: number;
};

export type ResultListOptions = {
  limit?: number;
  mode?: TypingResult["mode"];
  language?: string;
  tag?: string;
  tags?: string[];
  pbOnly?: boolean;
  minWpm?: number;
};

export type PersonalBest = {
  pbKey: string;
  resultId: string;
  wpm: number;
  accuracy: number;
  createdAt: string;
};

export type SavedCustomText = {
  id: string;
  name: string;
  text: string;
  createdAt: string;
  updatedAt: string;
};

export type FavoriteQuote = {
  language: string;
  quoteId: number;
  createdAt: string;
};

export type SavedTag = {
  name: string;
  resultCount: number;
};

export type ActivityDay = {
  day: string;
  testCount: number;
  seconds: number;
  xp: number;
};

export type LocalStats = {
  totalTests: number;
  totalSeconds: number;
  averageWpm: number;
  averageRawWpm: number;
  bestWpm: number;
  totalXp: number;
  activeDays: number;
  currentStreak: number;
  bestStreak: number;
  lastActivityDay: string | null;
};

export type WpmHistoryPoint = {
  resultId: string;
  createdAt: string;
  wpm: number;
  rawWpm: number;
};

export type XpEvent = {
  resultId: string;
  xp: number;
  reason: string;
  createdAt: string;
};

export type WeakWord = {
  word: string;
  misses: number;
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
    let xp = 0;
    const tags = normalizeTags(context.tags ?? []);

    this.db.exec("BEGIN IMMEDIATE");
    try {
      const currentPb = this.getPersonalBest(pbKey);
      isPb =
        currentPb === null ||
        result.wpm > currentPb.wpm ||
        (result.wpm === currentPb.wpm && result.accuracy > currentPb.accuracy);
      insertResult(this.db, id, createdAt, result, context);
      replacePracticeWords(this.db, id, context.practiceWords ?? []);
      replaceResultTags(this.db, id, tags);
      replaceReplayEvents(this.db, id, context.eventLog ?? []);
      xp = recordActivityAndXp(this.db, id, result, createdAt);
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
      tags,
      xp,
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
    const tags = normalizeTags([
      ...(options.tag === undefined ? [] : [options.tag]),
      ...(options.tags ?? []),
    ]);
    for (const tag of tags) {
      conditions.push(`
        EXISTS (
          SELECT 1 FROM result_tags
          WHERE result_tags.result_id = results.id
            AND result_tags.tag = ?
        )
      `);
      params.push(tag);
    }
    if (options.pbOnly === true) {
      conditions.push(`
        EXISTS (
          SELECT 1 FROM personal_bests
          WHERE personal_bests.result_id = results.id
        )
      `);
    }
    if (options.minWpm !== undefined) {
      conditions.push("wpm >= ?");
      params.push(options.minWpm);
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
            ) AS is_pb,
            (
              SELECT group_concat(tag, char(31))
              FROM result_tags
              WHERE result_tags.result_id = results.id
            ) AS tags_joined,
            (
              SELECT xp
              FROM xp_events
              WHERE xp_events.result_id = results.id
              LIMIT 1
            ) AS xp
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
            ) AS is_pb,
            (
              SELECT group_concat(tag, char(31))
              FROM result_tags
              WHERE result_tags.result_id = results.id
            ) AS tags_joined,
            (
              SELECT xp
              FROM xp_events
              WHERE xp_events.result_id = results.id
              LIMIT 1
            ) AS xp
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

  public saveCustomText(input: {
    name: string;
    text: string;
  }): SavedCustomText {
    const name = normalizeName(input.name, "custom text name");
    const text = normalizeText(input.text, "custom text");
    const existing = this.getCustomText(name);
    const id = existing?.id ?? this.id();
    const createdAt = existing?.createdAt ?? this.now().toISOString();
    const updatedAt = this.now().toISOString();

    this.db
      .prepare(
        `
          INSERT INTO custom_texts(id, name, text, created_at, updated_at)
          VALUES (?, ?, ?, ?, ?)
          ON CONFLICT(name) DO UPDATE SET
            text = excluded.text,
            updated_at = excluded.updated_at
        `,
      )
      .run(id, name, text, createdAt, updatedAt);

    return { id, name, text, createdAt, updatedAt };
  }

  public listCustomTexts(limit = 20): SavedCustomText[] {
    const normalizedLimit = Math.min(Math.max(limit, 1), 500);
    return this.db
      .prepare(
        `
          SELECT * FROM custom_texts
          ORDER BY updated_at DESC, name ASC
          LIMIT ?
        `,
      )
      .all(normalizedLimit)
      .map((row) => rowToCustomText(row));
  }

  public getCustomText(idOrName: string): SavedCustomText | null {
    const row = this.db
      .prepare("SELECT * FROM custom_texts WHERE id = ? OR name = ?")
      .get(idOrName, idOrName);
    return row === undefined ? null : rowToCustomText(row);
  }

  public deleteCustomText(idOrName: string): boolean {
    const deleted = this.db
      .prepare("DELETE FROM custom_texts WHERE id = ? OR name = ?")
      .run(idOrName, idOrName);
    return deleted.changes > 0;
  }

  public favoriteQuote(language: string, quoteId: number): FavoriteQuote {
    const normalizedLanguage = normalizeName(language, "quote language");
    const createdAt = this.now().toISOString();
    this.db
      .prepare(
        `
          INSERT INTO favorite_quotes(language, quote_id, created_at)
          VALUES (?, ?, ?)
          ON CONFLICT(language, quote_id) DO NOTHING
        `,
      )
      .run(normalizedLanguage, quoteId, createdAt);
    return {
      language: normalizedLanguage,
      quoteId,
      createdAt,
    };
  }

  public unfavoriteQuote(language: string, quoteId: number): void {
    this.db
      .prepare(
        "DELETE FROM favorite_quotes WHERE language = ? AND quote_id = ?",
      )
      .run(normalizeName(language, "quote language"), quoteId);
  }

  public isFavoriteQuote(language: string, quoteId: number): boolean {
    return (
      this.db
        .prepare(
          "SELECT 1 FROM favorite_quotes WHERE language = ? AND quote_id = ?",
        )
        .get(normalizeName(language, "quote language"), quoteId) !== undefined
    );
  }

  public listFavoriteQuotes(language?: string): FavoriteQuote[] {
    const rows =
      language === undefined
        ? this.db
            .prepare(
              `
                SELECT * FROM favorite_quotes
                ORDER BY created_at DESC, language ASC, quote_id ASC
              `,
            )
            .all()
        : this.db
            .prepare(
              `
                SELECT * FROM favorite_quotes
                WHERE language = ?
                ORDER BY created_at DESC, quote_id ASC
              `,
            )
            .all(normalizeName(language, "quote language"));
    return rows.map((row) => rowToFavoriteQuote(row));
  }

  public getPracticeWords(resultId?: string): string[] {
    const id = resultId ?? this.latestPracticeResultId();
    if (id === null) return [];
    return this.db
      .prepare(
        `
          SELECT word FROM result_practice_words
          WHERE result_id = ?
          ORDER BY position ASC
        `,
      )
      .all(id)
      .map((row) => assertString((row as Record<string, unknown>)["word"]));
  }

  public listTags(): SavedTag[] {
    return this.db
      .prepare(
        `
          SELECT tag, count(*) AS result_count
          FROM result_tags
          GROUP BY tag
          ORDER BY result_count DESC, tag ASC
        `,
      )
      .all()
      .map((row) => {
        const data = row as Record<string, unknown>;
        return {
          name: assertString(data["tag"]),
          resultCount: assertNumber(data["result_count"]),
        };
      });
  }

  public setResultTags(resultId: string, tags: string[]): string[] {
    const normalized = normalizeTags(tags);
    replaceResultTags(this.db, resultId, normalized);
    return normalized;
  }

  public listActivityDays(limit = 30): ActivityDay[] {
    return this.db
      .prepare(
        `
          SELECT *
          FROM activity_days
          ORDER BY day DESC
          LIMIT ?
        `,
      )
      .all(Math.min(Math.max(limit, 1), 500))
      .map((row) => rowToActivityDay(row));
  }

  public listXpEvents(limit = 20): XpEvent[] {
    return this.db
      .prepare(
        `
          SELECT *
          FROM xp_events
          ORDER BY created_at DESC, result_id DESC
          LIMIT ?
        `,
      )
      .all(Math.min(Math.max(limit, 1), 500))
      .map((row) => rowToXpEvent(row));
  }

  public getLocalStats(): LocalStats {
    const totals = this.db
      .prepare(
        `
          SELECT
            count(*) AS total_tests,
            coalesce(sum(duration_seconds), 0) AS total_seconds,
            coalesce(avg(wpm), 0) AS average_wpm,
            coalesce(avg(raw_wpm), 0) AS average_raw_wpm,
            coalesce(max(wpm), 0) AS best_wpm
          FROM results
        `,
      )
      .get() as Record<string, unknown>;
    const activity = this.db
      .prepare(
        `
          SELECT
            coalesce(sum(xp), 0) AS total_xp,
            count(*) AS active_days
          FROM activity_days
        `,
      )
      .get() as Record<string, unknown>;
    const streak = this.db
      .prepare("SELECT * FROM streak_state WHERE id = 1")
      .get() as Record<string, unknown> | undefined;
    return {
      totalTests: assertNumber(totals["total_tests"]),
      totalSeconds: assertNumber(totals["total_seconds"]),
      averageWpm: assertNumber(totals["average_wpm"]),
      averageRawWpm: assertNumber(totals["average_raw_wpm"]),
      bestWpm: assertNumber(totals["best_wpm"]),
      totalXp: assertNumber(activity["total_xp"]),
      activeDays: assertNumber(activity["active_days"]),
      currentStreak:
        streak === undefined ? 0 : assertNumber(streak["current_streak"]),
      bestStreak:
        streak === undefined ? 0 : assertNumber(streak["best_streak"]),
      lastActivityDay:
        streak === undefined ? null : nullableString(streak["last_day"]),
    };
  }

  public listWpmHistory(): WpmHistoryPoint[] {
    return this.db
      .prepare(
        `
          SELECT id, created_at, wpm, raw_wpm
          FROM results
          ORDER BY created_at ASC, id ASC
        `,
      )
      .all()
      .map((row) => rowToWpmHistoryPoint(row));
  }

  public getReplayEvents(resultId: string): unknown[] {
    const row = this.db
      .prepare("SELECT event_log_json FROM result_replays WHERE result_id = ?")
      .get(resultId) as Record<string, unknown> | undefined;
    if (row === undefined) return [];
    return JSON.parse(assertString(row["event_log_json"])) as unknown[];
  }

  public getWeakWords(limit = 20): WeakWord[] {
    return this.db
      .prepare(
        `
          SELECT word, count(*) AS misses
          FROM result_practice_words
          GROUP BY word
          ORDER BY misses DESC, word ASC
          LIMIT ?
        `,
      )
      .all(Math.min(Math.max(limit, 1), 500))
      .map((row) => {
        const data = row as Record<string, unknown>;
        return {
          word: assertString(data["word"]),
          misses: assertNumber(data["misses"]),
        };
      });
  }

  private latestPracticeResultId(): string | null {
    const row = this.db
      .prepare(
        `
          SELECT result_practice_words.result_id
          FROM result_practice_words
          JOIN results ON results.id = result_practice_words.result_id
          GROUP BY result_practice_words.result_id
          ORDER BY results.created_at DESC, results.id DESC
          LIMIT 1
        `,
      )
      .get();
    if (row === undefined) return null;
    return assertString((row as Record<string, unknown>)["result_id"]);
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
    result.funboxes.length > 0
      ? [...result.funboxes].sort().join("+")
      : "no-funbox",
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

  db.exec(`
    CREATE TABLE IF NOT EXISTS custom_texts (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL UNIQUE,
      text TEXT NOT NULL,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS custom_texts_updated_at_idx
      ON custom_texts(updated_at DESC);

    CREATE TABLE IF NOT EXISTS favorite_quotes (
      language TEXT NOT NULL,
      quote_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      PRIMARY KEY(language, quote_id)
    );

    CREATE INDEX IF NOT EXISTS favorite_quotes_created_at_idx
      ON favorite_quotes(created_at DESC);

    CREATE TABLE IF NOT EXISTS result_practice_words (
      result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      word TEXT NOT NULL,
      PRIMARY KEY(result_id, position)
    );

    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (2, datetime('now'));
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS result_tags (
      result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE,
      tag TEXT NOT NULL,
      PRIMARY KEY(result_id, tag)
    );

    CREATE INDEX IF NOT EXISTS result_tags_tag_idx
      ON result_tags(tag);

    CREATE TABLE IF NOT EXISTS activity_days (
      day TEXT PRIMARY KEY,
      test_count INTEGER NOT NULL,
      seconds REAL NOT NULL,
      xp INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS xp_events (
      result_id TEXT PRIMARY KEY REFERENCES results(id) ON DELETE CASCADE,
      xp INTEGER NOT NULL,
      reason TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS streak_state (
      id INTEGER PRIMARY KEY CHECK(id = 1),
      current_streak INTEGER NOT NULL,
      best_streak INTEGER NOT NULL,
      last_day TEXT
    );

    CREATE TABLE IF NOT EXISTS result_replays (
      result_id TEXT PRIMARY KEY REFERENCES results(id) ON DELETE CASCADE,
      event_log_json TEXT NOT NULL
    );

    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (3, datetime('now'));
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
  assertTableColumns(db, "custom_texts", [
    "id",
    "name",
    "text",
    "created_at",
    "updated_at",
  ]);
  assertTableColumns(db, "favorite_quotes", [
    "language",
    "quote_id",
    "created_at",
  ]);
  assertTableColumns(db, "result_practice_words", [
    "result_id",
    "position",
    "word",
  ]);
  assertTableColumns(db, "result_tags", ["result_id", "tag"]);
  assertTableColumns(db, "activity_days", [
    "day",
    "test_count",
    "seconds",
    "xp",
  ]);
  assertTableColumns(db, "xp_events", [
    "result_id",
    "xp",
    "reason",
    "created_at",
  ]);
  assertTableColumns(db, "streak_state", [
    "id",
    "current_streak",
    "best_streak",
    "last_day",
  ]);
  assertTableColumns(db, "result_replays", ["result_id", "event_log_json"]);
}

function assertTableColumns(
  db: DatabaseSync,
  table:
    | "results"
    | "personal_bests"
    | "custom_texts"
    | "favorite_quotes"
    | "result_practice_words"
    | "result_tags"
    | "activity_days"
    | "xp_events"
    | "streak_state"
    | "result_replays",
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

function replacePracticeWords(
  db: DatabaseSync,
  resultId: string,
  words: string[],
): void {
  db.prepare("DELETE FROM result_practice_words WHERE result_id = ?").run(
    resultId,
  );
  const insert = db.prepare(
    "INSERT INTO result_practice_words(result_id, position, word) VALUES (?, ?, ?)",
  );
  [...new Set(words.map((word) => word.trim()).filter(Boolean))]
    .slice(0, 200)
    .forEach((word, position) => insert.run(resultId, position, word));
}

function replaceResultTags(
  db: DatabaseSync,
  resultId: string,
  tags: string[],
): void {
  db.prepare("DELETE FROM result_tags WHERE result_id = ?").run(resultId);
  const insert = db.prepare(
    "INSERT INTO result_tags(result_id, tag) VALUES (?, ?)",
  );
  normalizeTags(tags).forEach((tag) => insert.run(resultId, tag));
}

function replaceReplayEvents(
  db: DatabaseSync,
  resultId: string,
  eventLog: unknown[],
): void {
  db.prepare("DELETE FROM result_replays WHERE result_id = ?").run(resultId);
  if (eventLog.length === 0) return;
  db.prepare(
    "INSERT INTO result_replays(result_id, event_log_json) VALUES (?, ?)",
  ).run(resultId, JSON.stringify(eventLog.slice(0, 5_000)));
}

function recordActivityAndXp(
  db: DatabaseSync,
  resultId: string,
  result: TypingResult,
  createdAt: string,
): number {
  const xp = xpForResult(result);
  const day = createdAt.slice(0, 10);
  db.prepare(
    `
      INSERT INTO activity_days(day, test_count, seconds, xp)
      VALUES (?, 1, ?, ?)
      ON CONFLICT(day) DO UPDATE SET
        test_count = test_count + 1,
        seconds = seconds + excluded.seconds,
        xp = xp + excluded.xp
    `,
  ).run(day, result.durationSeconds, xp);
  db.prepare(
    `
      INSERT INTO xp_events(result_id, xp, reason, created_at)
      VALUES (?, ?, ?, ?)
    `,
  ).run(resultId, xp, xpReason(result), createdAt);
  updateStreak(db, day);
  return xp;
}

function xpForResult(result: TypingResult): number {
  const optionBonus =
    (result.punctuation ? 3 : 0) +
    (result.numbers ? 3 : 0) +
    (result.funboxes.length > 0 ? 5 : 0);
  return Math.max(
    Math.floor(result.durationSeconds) +
      (result.accuracy >= 100 ? 10 : 0) +
      (result.mode === "quote" ? 5 : 0) +
      optionBonus,
    0,
  );
}

function xpReason(result: TypingResult): string {
  const reasons = ["duration"];
  if (result.accuracy >= 100) reasons.push("accuracy");
  if (result.mode === "quote") reasons.push("quote");
  if (result.punctuation) reasons.push("punctuation");
  if (result.numbers) reasons.push("numbers");
  if (result.funboxes.length > 0) reasons.push("funbox");
  return reasons.join(",");
}

function updateStreak(db: DatabaseSync, day: string): void {
  const row = db.prepare("SELECT * FROM streak_state WHERE id = 1").get() as
    | Record<string, unknown>
    | undefined;
  const lastDay = row === undefined ? null : nullableString(row["last_day"]);
  const current = row === undefined ? 0 : assertNumber(row["current_streak"]);
  const best = row === undefined ? 0 : assertNumber(row["best_streak"]);
  const nextCurrent =
    lastDay === day
      ? current
      : previousUtcDay(day) === lastDay
        ? current + 1
        : 1;
  db.prepare(
    `
      INSERT INTO streak_state(id, current_streak, best_streak, last_day)
      VALUES (1, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        current_streak = excluded.current_streak,
        best_streak = excluded.best_streak,
        last_day = excluded.last_day
    `,
  ).run(nextCurrent, Math.max(best, nextCurrent), day);
}

function previousUtcDay(day: string): string {
  const date = new Date(`${day}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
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
  result.funboxes ??= [];
  return {
    id: assertString(data["id"]),
    createdAt: assertString(data["created_at"]),
    result,
    isPb: Boolean(assertNumber(data["is_pb"] ?? 0)),
    terminal: nullableString(data["terminal"]),
    terminalColumns: nullableNumber(data["terminal_columns"]),
    terminalRows: nullableNumber(data["terminal_rows"]),
    tags: tagsFromJoined(data["tags_joined"]),
    xp: nullableNumber(data["xp"]) ?? 0,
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

function rowToCustomText(row: unknown): SavedCustomText {
  const data = row as Record<string, unknown>;
  return {
    id: assertString(data["id"]),
    name: assertString(data["name"]),
    text: assertString(data["text"]),
    createdAt: assertString(data["created_at"]),
    updatedAt: assertString(data["updated_at"]),
  };
}

function rowToFavoriteQuote(row: unknown): FavoriteQuote {
  const data = row as Record<string, unknown>;
  return {
    language: assertString(data["language"]),
    quoteId: assertNumber(data["quote_id"]),
    createdAt: assertString(data["created_at"]),
  };
}

function rowToActivityDay(row: unknown): ActivityDay {
  const data = row as Record<string, unknown>;
  return {
    day: assertString(data["day"]),
    testCount: assertNumber(data["test_count"]),
    seconds: assertNumber(data["seconds"]),
    xp: assertNumber(data["xp"]),
  };
}

function rowToWpmHistoryPoint(row: unknown): WpmHistoryPoint {
  const data = row as Record<string, unknown>;
  return {
    resultId: assertString(data["id"]),
    createdAt: assertString(data["created_at"]),
    wpm: assertNumber(data["wpm"]),
    rawWpm: assertNumber(data["raw_wpm"]),
  };
}

function rowToXpEvent(row: unknown): XpEvent {
  const data = row as Record<string, unknown>;
  return {
    resultId: assertString(data["result_id"]),
    xp: assertNumber(data["xp"]),
    reason: assertString(data["reason"]),
    createdAt: assertString(data["created_at"]),
  };
}

function tagsFromJoined(value: unknown): string[] {
  if (value === null || value === undefined) return [];
  return assertString(value).split("\u001f").filter(Boolean);
}

function normalizeTags(tags: string[]): string[] {
  return [
    ...new Set(
      tags
        .map((tag) => tag.trim())
        .filter(Boolean)
        .map((tag) => tag.slice(0, 40)),
    ),
  ].slice(0, 20);
}

function normalizeName(value: string, label: string): string {
  const normalized = value.trim();
  if (normalized.length === 0) throw new Error(`${label} cannot be empty`);
  return normalized;
}

function normalizeText(value: string, label: string): string {
  const normalized = value.trim();
  if (normalized.length === 0) throw new Error(`${label} cannot be empty`);
  return normalized;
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
