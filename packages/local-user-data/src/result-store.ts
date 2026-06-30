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
  sessionId?: string | null;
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
  offset?: number;
  mode?: TypingResult["mode"];
  mode2?: number;
  language?: string;
  tag?: string;
  tags?: string[];
  tagMatch?: "all" | "any";
  pbOnly?: boolean;
  minWpm?: number;
  maxWpm?: number;
  minAccuracy?: number;
  maxAccuracy?: number;
  dateFrom?: string;
  dateTo?: string;
  punctuation?: boolean;
  numbers?: boolean;
  difficulty?: TypingResult["difficulty"];
  stopOnError?: TypingResult["stopOnError"];
  sort?: ResultSort;
};

export type ResultFilter = Omit<ResultListOptions, "limit" | "offset" | "sort">;

export type ResultSearchOptions = ResultFilter & {
  limit?: number;
  offset?: number;
  sort?: ResultSort;
};

export type ResultSort =
  | "newest"
  | "oldest"
  | "wpmDesc"
  | "wpmAsc"
  | "accuracyDesc"
  | "durationDesc";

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

export type SessionMode = "fixed-tests" | "fixed-time" | "free" | "tag";

export type SavedSession = {
  id: string;
  name: string | null;
  createdAt: string;
  completedAt: string | null;
  plannedTests: number | null;
  plannedSeconds: number | null;
  mode: SessionMode;
  tags: string[];
};

export type SessionSummary = {
  session: SavedSession;
  resultCount: number;
  totalSeconds: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  lastResultAt: string | null;
  wpmHistory: WpmHistoryPoint[];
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

export type AggregateStats = {
  count: number;
  averageWpm: number;
  medianWpm: number;
  p95Wpm: number;
  bestWpm: number;
  averageRawWpm: number;
  averageAccuracy: number;
  medianAccuracy: number;
  averageConsistency: number;
  totalSeconds: number;
  totalChars: number;
};

export type WpmDistributionBucket = {
  label: string;
  min: number;
  max: number;
  count: number;
};

export type TagSummary = {
  name: string;
  resultCount: number;
  averageWpm: number;
  bestWpm: number;
  averageAccuracy: number;
  lastUsedAt: string | null;
};

export type ResultExportFormat = "csv" | "json";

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
    this.db.exec("PRAGMA foreign_keys = ON");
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
      if (context.sessionId !== undefined && context.sessionId !== null) {
        this.attachResultToSession(context.sessionId, id);
      }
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
    return this.searchResults(options);
  }

  public searchResults(options: ResultSearchOptions = {}): SavedResult[] {
    const limit = Math.min(Math.max(options.limit ?? 20, 1), 500);
    const offset = Math.max(Math.floor(options.offset ?? 0), 0);
    const filter = resultFilterSql(options);
    const rows = this.db
      .prepare(
        `
          ${savedResultSelectSql()}
          FROM results
          ${filter.where}
          ORDER BY ${resultSortSql(options.sort ?? "newest")}
          LIMIT ? OFFSET ?
        `,
      )
      .all(...filter.params, limit, offset);
    return rows.map((row) => rowToSavedResult(row));
  }

  public countResults(filter: ResultFilter = {}): number {
    const sql = resultFilterSql(filter);
    const row = this.db
      .prepare(
        `
          SELECT count(*) AS result_count
          FROM results
          ${sql.where}
        `,
      )
      .get(...sql.params) as Record<string, unknown>;
    return assertNumber(row["result_count"]);
  }

  public listStatsResults(filter: ResultFilter = {}): SavedResult[] {
    return selectSavedResults(this.db, filter, "oldest");
  }

  public createSession(
    input: {
      name?: string | null;
      plannedTests?: number | null;
      plannedSeconds?: number | null;
      mode?: SessionMode;
      tags?: string[];
    } = {},
  ): SavedSession {
    if (this.getActiveSession() !== null) {
      throw new Error("Session already active");
    }
    const id = this.id();
    const createdAt = this.now().toISOString();
    const name =
      input.name === undefined || input.name === null
        ? null
        : normalizeName(input.name, "session name");
    const plannedTests = normalizeOptionalInteger(input.plannedTests ?? null);
    const plannedSeconds = normalizeOptionalInteger(
      input.plannedSeconds ?? null,
    );
    const mode = input.mode ?? (plannedTests === null ? "free" : "fixed-tests");
    const tags = normalizeTags(input.tags ?? []);
    this.db
      .prepare(
        `
          INSERT INTO sessions(
            id, name, created_at, completed_at, planned_tests,
            planned_seconds, mode, tags_json
          ) VALUES (?, ?, ?, NULL, ?, ?, ?, ?)
        `,
      )
      .run(
        id,
        name,
        createdAt,
        plannedTests,
        plannedSeconds,
        mode,
        JSON.stringify(tags),
      );
    return this.getSession(id) as SavedSession;
  }

  public listSessions(limit = 20): SavedSession[] {
    return this.db
      .prepare(
        `
          SELECT *
          FROM sessions
          ORDER BY created_at DESC, id DESC
          LIMIT ?
        `,
      )
      .all(Math.min(Math.max(limit, 1), 500))
      .map((row) => rowToSavedSession(row));
  }

  public getSession(id: string): SavedSession | null {
    const row = this.db.prepare("SELECT * FROM sessions WHERE id = ?").get(id);
    return row === undefined ? null : rowToSavedSession(row);
  }

  public getActiveSession(): SavedSession | null {
    const row = this.db
      .prepare(
        `
          SELECT *
          FROM sessions
          WHERE completed_at IS NULL
          ORDER BY created_at DESC, id DESC
          LIMIT 1
        `,
      )
      .get();
    return row === undefined ? null : rowToSavedSession(row);
  }

  public completeSession(id: string): SavedSession | null {
    const completedAt = this.now().toISOString();
    const updated = this.db
      .prepare(
        `
          UPDATE sessions
          SET completed_at = coalesce(completed_at, ?)
          WHERE id = ?
        `,
      )
      .run(completedAt, id);
    if (updated.changes === 0) return null;
    return this.getSession(id);
  }

  public attachResultToSession(sessionId: string, resultId: string): number {
    const session = this.getSession(sessionId);
    if (session === null) throw new Error("Session not found");
    if (session.completedAt !== null) {
      throw new Error("Cannot attach result to completed session");
    }
    const existing = this.db
      .prepare(
        `
          SELECT position
          FROM session_results
          WHERE session_id = ? AND result_id = ?
        `,
      )
      .get(sessionId, resultId) as Record<string, unknown> | undefined;
    if (existing !== undefined) return assertNumber(existing["position"]);

    const row = this.db
      .prepare(
        `
          SELECT coalesce(max(position), 0) + 1 AS next_position
          FROM session_results
          WHERE session_id = ?
        `,
      )
      .get(sessionId) as Record<string, unknown>;
    const position = assertNumber(row["next_position"]);
    this.db
      .prepare(
        `
          INSERT INTO session_results(session_id, result_id, position)
          VALUES (?, ?, ?)
        `,
      )
      .run(sessionId, resultId, position);
    return position;
  }

  public getSessionResults(sessionId: string): SavedResult[] {
    return this.db
      .prepare(
        `
          ${savedResultSelectSql()}
          FROM session_results
          JOIN results ON results.id = session_results.result_id
          WHERE session_results.session_id = ?
          ORDER BY session_results.position ASC
        `,
      )
      .all(sessionId)
      .map((row) => rowToSavedResult(row));
  }

  public getSessionSummary(sessionId: string): SessionSummary | null {
    const session = this.getSession(sessionId);
    if (session === null) return null;
    const results = this.getSessionResults(sessionId);
    const wpms = results.map((saved) => saved.result.wpm);
    return {
      session,
      resultCount: results.length,
      totalSeconds: results.reduce(
        (total, saved) => total + saved.result.durationSeconds,
        0,
      ),
      averageWpm: average(wpms),
      bestWpm: wpms.length === 0 ? 0 : Math.max(...wpms),
      averageAccuracy: average(results.map((saved) => saved.result.accuracy)),
      lastResultAt: results.at(-1)?.createdAt ?? null,
      wpmHistory: results.map((saved) => ({
        resultId: saved.id,
        createdAt: saved.createdAt,
        wpm: saved.result.wpm,
        rawWpm: saved.result.rawWpm,
      })),
    };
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
    return this.getWpmHistory();
  }

  public getWpmHistory(filter: ResultFilter = {}): WpmHistoryPoint[] {
    const sql = resultFilterSql(filter);
    return this.db
      .prepare(
        `
          SELECT id, created_at, wpm, raw_wpm
          FROM results
          ${sql.where}
          ORDER BY created_at ASC, id ASC
        `,
      )
      .all(...sql.params)
      .map((row) => rowToWpmHistoryPoint(row));
  }

  public getAggregateStats(filter: ResultFilter = {}): AggregateStats {
    const sql = resultFilterSql(filter);
    const rows = this.db
      .prepare(
        `
          SELECT
            wpm,
            raw_wpm,
            accuracy,
            consistency,
            duration_seconds,
            char_total
          FROM results
          ${sql.where}
          ORDER BY created_at ASC, id ASC
        `,
      )
      .all(...sql.params)
      .map((row) => row as Record<string, unknown>);
    const wpms = rows.map((row) => assertNumber(row["wpm"]));
    const accuracies = rows.map((row) => assertNumber(row["accuracy"]));
    return {
      count: rows.length,
      averageWpm: average(wpms),
      medianWpm: percentile(wpms, 0.5),
      p95Wpm: percentile(wpms, 0.95),
      bestWpm: wpms.length === 0 ? 0 : Math.max(...wpms),
      averageRawWpm: average(rows.map((row) => assertNumber(row["raw_wpm"]))),
      averageAccuracy: average(accuracies),
      medianAccuracy: percentile(accuracies, 0.5),
      averageConsistency: average(
        rows.map((row) => assertNumber(row["consistency"])),
      ),
      totalSeconds: rows.reduce(
        (total, row) => total + assertNumber(row["duration_seconds"]),
        0,
      ),
      totalChars: rows.reduce(
        (total, row) => total + assertNumber(row["char_total"]),
        0,
      ),
    };
  }

  public getWpmDistribution(
    filter: ResultFilter = {},
    bucketSize = 10,
  ): WpmDistributionBucket[] {
    const normalizedBucketSize = Math.max(Math.floor(bucketSize), 1);
    const values = this.getWpmHistory(filter).map((point) => point.wpm);
    if (values.length === 0) return [];
    const minBucket =
      Math.floor(Math.min(...values) / normalizedBucketSize) *
      normalizedBucketSize;
    const maxBucket =
      Math.floor(Math.max(...values) / normalizedBucketSize) *
      normalizedBucketSize;
    const buckets: WpmDistributionBucket[] = [];
    for (
      let start = minBucket;
      start <= maxBucket;
      start += normalizedBucketSize
    ) {
      const end = start + normalizedBucketSize;
      buckets.push({
        label: `${start}-${end - 1}`,
        min: start,
        max: end,
        count: values.filter((value) => value >= start && value < end).length,
      });
    }
    return buckets;
  }

  public getTagSummaries(): TagSummary[] {
    return this.db
      .prepare(
        `
          SELECT
            result_tags.tag AS tag,
            count(*) AS result_count,
            avg(results.wpm) AS average_wpm,
            max(results.wpm) AS best_wpm,
            avg(results.accuracy) AS average_accuracy,
            max(results.created_at) AS last_used_at
          FROM result_tags
          JOIN results ON results.id = result_tags.result_id
          GROUP BY result_tags.tag
          ORDER BY result_count DESC, tag ASC
        `,
      )
      .all()
      .map((row) => rowToTagSummary(row));
  }

  public renameTag(oldName: string, newName: string): void {
    const [oldTag] = normalizeTags([oldName]);
    const [newTag] = normalizeTags([newName]);
    if (oldTag === undefined || newTag === undefined) return;
    if (oldTag === newTag) return;
    this.db.exec("BEGIN IMMEDIATE");
    try {
      this.db
        .prepare(
          `
            INSERT OR IGNORE INTO result_tags(result_id, tag)
            SELECT result_id, ? FROM result_tags WHERE tag = ?
          `,
        )
        .run(newTag, oldTag);
      this.db.prepare("DELETE FROM result_tags WHERE tag = ?").run(oldTag);
      this.db.exec("COMMIT");
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  public deleteTag(name: string): void {
    const [tag] = normalizeTags([name]);
    if (tag === undefined) return;
    this.db.prepare("DELETE FROM result_tags WHERE tag = ?").run(tag);
  }

  public deleteResult(resultId: string): boolean {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const deleted = this.db
        .prepare("DELETE FROM results WHERE id = ?")
        .run(resultId);
      if (deleted.changes > 0) {
        rebuildDerivedResultState(this.db);
      }
      this.db.exec("COMMIT");
      return deleted.changes > 0;
    } catch (error) {
      this.db.exec("ROLLBACK");
      throw error;
    }
  }

  public exportResults(
    filter: ResultSearchOptions = {},
    format: ResultExportFormat = "json",
  ): string {
    const { sort = "oldest", ...exportFilter } = filter;
    const results = selectSavedResults(this.db, exportFilter, sort);
    if (format === "csv") return exportResultsCsv(results);
    return `${JSON.stringify(results.map(savedResultToExport), null, 2)}\n`;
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

type QueryParam = number | string;

function savedResultSelectSql(): string {
  return `
    SELECT results.*,
      EXISTS (
        SELECT 1 FROM personal_bests
        WHERE personal_bests.result_id = results.id
      ) AS is_pb,
      (
        SELECT group_concat(ordered_tags.tag, char(31))
        FROM (
          SELECT tag
          FROM result_tags
          WHERE result_tags.result_id = results.id
          ORDER BY tag ASC
        ) AS ordered_tags
      ) AS tags_joined,
      (
        SELECT xp
        FROM xp_events
        WHERE xp_events.result_id = results.id
        LIMIT 1
      ) AS xp
  `;
}

function selectSavedResults(
  db: DatabaseSync,
  filter: ResultFilter,
  sort: ResultSort,
): SavedResult[] {
  const sql = resultFilterSql(filter);
  return db
    .prepare(
      `
        ${savedResultSelectSql()}
        FROM results
        ${sql.where}
        ORDER BY ${resultSortSql(sort)}
      `,
    )
    .all(...sql.params)
    .map((row) => rowToSavedResult(row));
}

function resultFilterSql(filter: ResultFilter): {
  where: string;
  params: QueryParam[];
} {
  const conditions: string[] = [];
  const params: QueryParam[] = [];
  if (filter.mode !== undefined) {
    conditions.push("mode = ?");
    params.push(filter.mode);
  }
  if (filter.mode2 !== undefined) {
    conditions.push("mode2 = ?");
    params.push(filter.mode2);
  }
  if (filter.language !== undefined) {
    conditions.push("language = ?");
    params.push(filter.language);
  }
  const tags = normalizeTags([
    ...(filter.tag === undefined ? [] : [filter.tag]),
    ...(filter.tags ?? []),
  ]);
  if (tags.length > 0) {
    if (filter.tagMatch === "any") {
      conditions.push(`
        EXISTS (
          SELECT 1 FROM result_tags
          WHERE result_tags.result_id = results.id
            AND result_tags.tag IN (${placeholders(tags.length)})
        )
      `);
      params.push(...tags);
    } else {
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
    }
  }
  if (filter.pbOnly === true) {
    conditions.push(`
      EXISTS (
        SELECT 1 FROM personal_bests
        WHERE personal_bests.result_id = results.id
      )
    `);
  }
  if (filter.minWpm !== undefined) {
    conditions.push("wpm >= ?");
    params.push(filter.minWpm);
  }
  if (filter.maxWpm !== undefined) {
    conditions.push("wpm <= ?");
    params.push(filter.maxWpm);
  }
  if (filter.minAccuracy !== undefined) {
    conditions.push("accuracy >= ?");
    params.push(filter.minAccuracy);
  }
  if (filter.maxAccuracy !== undefined) {
    conditions.push("accuracy <= ?");
    params.push(filter.maxAccuracy);
  }
  if (filter.dateFrom !== undefined) {
    conditions.push("created_at >= ?");
    params.push(startDateFilter(filter.dateFrom));
  }
  if (filter.dateTo !== undefined) {
    conditions.push("created_at <= ?");
    params.push(endDateFilter(filter.dateTo));
  }
  if (filter.punctuation !== undefined) {
    conditions.push("punctuation = ?");
    params.push(filter.punctuation ? 1 : 0);
  }
  if (filter.numbers !== undefined) {
    conditions.push("numbers = ?");
    params.push(filter.numbers ? 1 : 0);
  }
  if (filter.difficulty !== undefined) {
    conditions.push("difficulty = ?");
    params.push(filter.difficulty);
  }
  if (filter.stopOnError !== undefined) {
    conditions.push("stop_on_error = ?");
    params.push(filter.stopOnError);
  }
  return {
    where: conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "",
    params,
  };
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => "?").join(", ");
}

function resultSortSql(sort: ResultSort): string {
  switch (sort) {
    case "oldest":
      return "created_at ASC, id ASC";
    case "wpmDesc":
      return "wpm DESC, accuracy DESC, created_at DESC, id DESC";
    case "wpmAsc":
      return "wpm ASC, accuracy DESC, created_at DESC, id DESC";
    case "accuracyDesc":
      return "accuracy DESC, wpm DESC, created_at DESC, id DESC";
    case "durationDesc":
      return "duration_seconds DESC, created_at DESC, id DESC";
    case "newest":
      return "created_at DESC, id DESC";
    default:
      return "created_at DESC, id DESC";
  }
}

function startDateFilter(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/u.test(value) ? `${value}T00:00:00.000Z` : value;
}

function endDateFilter(value: string): string {
  return /^\d{4}-\d{2}-\d{2}$/u.test(value) ? `${value}T23:59:59.999Z` : value;
}

function average(values: readonly number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

function percentile(
  values: readonly number[],
  percentileValue: number,
): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((left, right) => left - right);
  const clamped = Math.min(Math.max(percentileValue, 0), 1);
  const index = (sorted.length - 1) * clamped;
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower] as number;
  const lowerValue = sorted[lower] as number;
  const upperValue = sorted[upper] as number;
  return lowerValue + (upperValue - lowerValue) * (index - lower);
}

function rebuildDerivedResultState(db: DatabaseSync): void {
  db.prepare("DELETE FROM personal_bests").run();
  db.prepare("DELETE FROM xp_events").run();
  db.prepare("DELETE FROM activity_days").run();
  db.prepare("DELETE FROM streak_state").run();
  const rows = db
    .prepare(
      `
        SELECT id, created_at, result_json
        FROM results
        ORDER BY created_at ASC, id ASC
      `,
    )
    .all()
    .map((row) => row as Record<string, unknown>);
  for (const row of rows) {
    const resultId = assertString(row["id"]);
    const createdAt = assertString(row["created_at"]);
    const result = JSON.parse(assertString(row["result_json"])) as TypingResult;
    result.funboxes ??= [];
    recordActivityAndXp(db, resultId, result, createdAt);
    upsertPersonalBest(
      db,
      personalBestKey(result),
      resultId,
      result,
      createdAt,
    );
  }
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

    CREATE INDEX IF NOT EXISTS results_wpm_idx
      ON results(wpm DESC);
    CREATE INDEX IF NOT EXISTS results_accuracy_idx
      ON results(accuracy DESC);
    CREATE INDEX IF NOT EXISTS results_language_mode_wpm_idx
      ON results(language, mode, wpm DESC);
    CREATE INDEX IF NOT EXISTS result_tags_tag_result_idx
      ON result_tags(tag, result_id);

    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (3, datetime('now'));
  `);

  db.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      name TEXT,
      created_at TEXT NOT NULL,
      completed_at TEXT,
      planned_tests INTEGER,
      planned_seconds INTEGER,
      mode TEXT NOT NULL,
      tags_json TEXT NOT NULL
    );

    CREATE INDEX IF NOT EXISTS sessions_created_at_idx
      ON sessions(created_at DESC);
    CREATE INDEX IF NOT EXISTS sessions_completed_at_idx
      ON sessions(completed_at);

    CREATE TABLE IF NOT EXISTS session_results (
      session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
      result_id TEXT NOT NULL REFERENCES results(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      PRIMARY KEY(session_id, result_id),
      UNIQUE(session_id, position)
    );

    CREATE INDEX IF NOT EXISTS session_results_session_position_idx
      ON session_results(session_id, position);

    INSERT OR IGNORE INTO schema_migrations(version, applied_at)
      VALUES (4, datetime('now'));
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
  assertTableColumns(db, "sessions", [
    "id",
    "name",
    "created_at",
    "completed_at",
    "planned_tests",
    "planned_seconds",
    "mode",
    "tags_json",
  ]);
  assertTableColumns(db, "session_results", [
    "session_id",
    "result_id",
    "position",
  ]);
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
    | "result_replays"
    | "sessions"
    | "session_results",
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

function rowToTagSummary(row: unknown): TagSummary {
  const data = row as Record<string, unknown>;
  return {
    name: assertString(data["tag"]),
    resultCount: assertNumber(data["result_count"]),
    averageWpm: assertNumber(data["average_wpm"]),
    bestWpm: assertNumber(data["best_wpm"]),
    averageAccuracy: assertNumber(data["average_accuracy"]),
    lastUsedAt: nullableString(data["last_used_at"]),
  };
}

function rowToSavedSession(row: unknown): SavedSession {
  const data = row as Record<string, unknown>;
  const tags = JSON.parse(assertString(data["tags_json"])) as unknown;
  return {
    id: assertString(data["id"]),
    name: nullableString(data["name"]),
    createdAt: assertString(data["created_at"]),
    completedAt: nullableString(data["completed_at"]),
    plannedTests: nullableNumber(data["planned_tests"]),
    plannedSeconds: nullableNumber(data["planned_seconds"]),
    mode: normalizeSessionMode(assertString(data["mode"])),
    tags: Array.isArray(tags)
      ? normalizeTags(
          tags.filter((tag): tag is string => typeof tag === "string"),
        )
      : [],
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

function savedResultToExport(saved: SavedResult): Record<string, unknown> {
  const result = saved.result;
  return {
    id: saved.id,
    createdAt: saved.createdAt,
    mode: result.mode,
    mode2: result.mode2,
    language: result.language,
    wpm: result.wpm,
    rawWpm: result.rawWpm,
    accuracy: result.accuracy,
    consistency: result.consistency,
    keyConsistency: result.keyConsistency,
    durationSeconds: result.durationSeconds,
    charsCorrect: result.charStats.correct,
    charsIncorrect: result.charStats.incorrect,
    charsExtra: result.charStats.extra,
    charsMissed: result.charStats.missed,
    charTotal: result.charTotal,
    punctuation: result.punctuation,
    numbers: result.numbers,
    difficulty: result.difficulty,
    blindMode: result.blindMode,
    lazyMode: result.lazyMode,
    stopOnError: result.stopOnError,
    funboxes: result.funboxes,
    tags: saved.tags,
    isPb: saved.isPb,
    xp: saved.xp,
    terminal: saved.terminal,
    terminalColumns: saved.terminalColumns,
    terminalRows: saved.terminalRows,
  };
}

function exportResultsCsv(results: SavedResult[]): string {
  const headers = [
    "id",
    "createdAt",
    "mode",
    "mode2",
    "language",
    "wpm",
    "rawWpm",
    "accuracy",
    "consistency",
    "keyConsistency",
    "durationSeconds",
    "charsCorrect",
    "charsIncorrect",
    "charsExtra",
    "charsMissed",
    "charTotal",
    "punctuation",
    "numbers",
    "difficulty",
    "blindMode",
    "lazyMode",
    "stopOnError",
    "funboxes",
    "tags",
    "isPb",
    "xp",
    "terminal",
    "terminalColumns",
    "terminalRows",
  ];
  const rows = results.map((saved) => {
    const exported = savedResultToExport(saved);
    return headers
      .map((header) => csvCell(exportValue(exported[header])))
      .join(",");
  });
  return `${[headers.join(","), ...rows].join("\n")}\n`;
}

function exportValue(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.join(" ");
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return String(value);
  }
  return JSON.stringify(value);
}

function csvCell(value: string): string {
  return /[",\n\r]/u.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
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

function normalizeSessionMode(value: string): SessionMode {
  if (
    value === "fixed-tests" ||
    value === "fixed-time" ||
    value === "free" ||
    value === "tag"
  ) {
    return value;
  }
  return "free";
}

function normalizeOptionalInteger(value: number | null): number | null {
  if (value === null) return null;
  if (!Number.isFinite(value)) return null;
  const normalized = Math.floor(value);
  return normalized > 0 ? normalized : null;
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
