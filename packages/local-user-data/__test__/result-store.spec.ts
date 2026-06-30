/// <reference types="node" />

import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import type { TypingResult } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import {
  openResultStore,
  openSqliteDatabase,
  personalBestKey,
  resolveTuiDataPaths,
  ResultStore,
} from "../src/index.js";

describe("local user data paths", () => {
  it("resolves platform data paths and env override", () => {
    expect(
      resolveTuiDataPaths({
        platform: "linux",
        home: "/home/tester",
        env: {},
      }).databasePath,
    ).toBe("/home/tester/.local/share/monkeytype-tui/monkeytype-tui.sqlite");
    expect(
      resolveTuiDataPaths({
        platform: "linux",
        home: "/home/tester",
        env: { XDG_DATA_HOME: "relative", MONKEYTYPE_TUI_DATA_DIR: undefined },
      }).databasePath,
    ).toBe("/home/tester/.local/share/monkeytype-tui/monkeytype-tui.sqlite");
    expect(
      resolveTuiDataPaths({
        platform: "linux",
        home: "/home/tester",
        env: { XDG_DATA_HOME: "/tmp/data" },
      }).databasePath,
    ).toBe("/tmp/data/monkeytype-tui/monkeytype-tui.sqlite");
    expect(
      resolveTuiDataPaths({
        platform: "darwin",
        home: "/Users/tester",
        env: {},
      }).databasePath,
    ).toBe(
      "/Users/tester/Library/Application Support/monkeytype-tui/monkeytype-tui.sqlite",
    );
    expect(
      resolveTuiDataPaths({
        platform: "win32",
        home: "C:\\Users\\tester",
        env: { APPDATA: "relative" },
      }).databasePath,
    ).toBe(
      "C:\\Users\\tester\\AppData\\Roaming\\monkeytype-tui\\monkeytype-tui.sqlite",
    );
    expect(
      resolveTuiDataPaths({
        platform: "win32",
        home: "C:\\Users\\tester",
        env: { APPDATA: "C:\\Users\\tester\\AppData\\Roaming" },
      }).databasePath,
    ).toBe(
      "C:\\Users\\tester\\AppData\\Roaming\\monkeytype-tui\\monkeytype-tui.sqlite",
    );
  });
});

describe("result store", () => {
  it("saves valid results, lists history, and records PBs", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    const first = store.saveResult(result({ wpm: 80, accuracy: 98 }), {
      terminal: "xterm-256color",
      terminalColumns: 100,
      terminalRows: 40,
      tags: ["daily", "practice"],
    });
    const second = store.saveResult(result({ wpm: 90, accuracy: 97 }));

    expect(first.isPb).toBe(true);
    expect(second.isPb).toBe(true);
    expect(store.listResults()).toHaveLength(2);
    expect(store.listResults({ tags: ["daily", "practice"] })).toHaveLength(1);
    expect(store.listResults({ tags: ["daily", "missing"] })).toHaveLength(0);
    expect(store.listResults({ limit: 1 })[0]).toMatchObject({
      id: "result-2",
      isPb: true,
    });
    expect(store.getLocalStats()).toMatchObject({
      totalTests: 2,
      averageWpm: 85,
      averageRawWpm: 82,
      bestWpm: 90,
    });
    expect(store.listWpmHistory()).toEqual([
      {
        resultId: "result-1",
        createdAt: "2026-06-23T00:00:00.000Z",
        wpm: 80,
        rawWpm: 82,
      },
      {
        resultId: "result-2",
        createdAt: "2026-06-23T00:00:01.000Z",
        wpm: 90,
        rawWpm: 82,
      },
    ]);
    expect(store.getResult("result-1")).toMatchObject({
      id: "result-1",
      isPb: false,
      terminal: "xterm-256color",
      terminalColumns: 100,
      terminalRows: 40,
      result: {
        wpm: 80,
        accuracy: 98,
      },
    });
    expect(store.listPersonalBests()).toEqual([
      {
        pbKey: personalBestKey(second.result),
        resultId: "result-2",
        wpm: 90,
        accuracy: 97,
        createdAt: "2026-06-23T00:00:01.000Z",
      },
    ]);

    store.close();
  });

  it("self-heals missing v1 tables when migration marker exists", async () => {
    const databasePath = await tempDb();
    const db = await openSqliteDatabase(databasePath);
    db.exec(`
      CREATE TABLE schema_migrations (
        version INTEGER PRIMARY KEY,
        applied_at TEXT NOT NULL
      );
      INSERT INTO schema_migrations(version, applied_at)
        VALUES (1, datetime('now'));
    `);
    db.close();

    const store = await openResultStore({ databasePath });

    expect(store.listResults()).toEqual([]);
    expect(store.listSessions()).toEqual([]);
    expect(store.createSession({ plannedTests: 1 })).toMatchObject({
      plannedTests: 1,
      mode: "fixed-tests",
    });

    store.close();
  });

  it("does not replace PBs with lower scores", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    const first = store.saveResult(result({ wpm: 100, accuracy: 99 }));
    const second = store.saveResult(result({ wpm: 90, accuracy: 100 }));

    expect(first.isPb).toBe(true);
    expect(second.isPb).toBe(false);
    expect(store.listPersonalBests()[0]?.resultId).toBe("result-1");

    store.close();
  });

  it("rejects invalid or bailed out results", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      id: sequenceIds(),
    });

    expect(() =>
      store.saveResult(result({ invalidReason: "tooShort" })),
    ).toThrow("Invalid or bailed out results are not saved");
    expect(() => store.saveResult(result({ bailedOut: true }))).toThrow(
      "Invalid or bailed out results are not saved",
    );

    store.close();
  });

  it("persists custom texts across store instances", async () => {
    const databasePath = await tempDb();
    const store = await openResultStore({
      databasePath,
      now: fixedDates(),
      id: sequenceIds(),
    });

    const saved = store.saveCustomText({
      name: "daily",
      text: "one two three",
    });
    store.close();

    const reopened = await openResultStore({ databasePath });

    expect(reopened.getCustomText("daily")).toMatchObject({
      id: saved.id,
      name: "daily",
      text: "one two three",
    });
    expect(reopened.listCustomTexts()[0]?.name).toBe("daily");
    expect(reopened.deleteCustomText("daily")).toBe(true);
    expect(reopened.getCustomText("daily")).toBeNull();

    reopened.close();
  });

  it("stores favorite quotes and practice words", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    store.favoriteQuote("english", 101);
    store.favoriteQuote("english", 101);
    expect(store.isFavoriteQuote("english", 101)).toBe(true);
    expect(store.listFavoriteQuotes("english")).toHaveLength(1);

    const saved = store.saveResult(result(), {
      practiceWords: ["alpha", "beta", "alpha", " "],
    });
    expect(store.getPracticeWords(saved.id)).toEqual(["alpha", "beta"]);
    expect(store.getPracticeWords()).toEqual(["alpha", "beta"]);

    store.unfavoriteQuote("english", 101);
    expect(store.isFavoriteQuote("english", 101)).toBe(false);

    store.close();
  });

  it("tracks tags, XP, activity, streaks, replay and weak words", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: dates([
        new Date(Date.UTC(2026, 5, 22, 12)),
        new Date(Date.UTC(2026, 5, 23, 12)),
      ]),
      id: sequenceIds(),
    });

    const first = store.saveResult(
      result({ durationSeconds: 30, accuracy: 100, funboxes: ["rot13"] }),
      {
        tags: ["daily", "quote", "daily"],
        practiceWords: ["alpha", "beta"],
        eventLog: [{ type: "inputAccepted", at: 100, text: "a" }],
      },
    );
    const second = store.saveResult(
      result({ durationSeconds: 20, funboxes: ["rot13"] }),
      {
        tags: ["daily"],
        practiceWords: ["alpha"],
      },
    );

    expect(first.xp).toBe(45);
    expect(store.listResults({ tag: "daily" })).toHaveLength(2);
    expect(store.listResults({ pbOnly: true })).toHaveLength(1);
    expect(store.listResults({ minWpm: 81 })).toHaveLength(0);
    expect(store.getResult(first.id)?.tags).toEqual(["daily", "quote"]);
    expect(store.listTags()).toEqual([
      { name: "daily", resultCount: 2 },
      { name: "quote", resultCount: 1 },
    ]);
    expect(store.getReplayEvents(first.id)).toEqual([
      { type: "inputAccepted", at: 100, text: "a" },
    ]);
    expect(store.getWeakWords()).toEqual([
      { word: "alpha", misses: 2 },
      { word: "beta", misses: 1 },
    ]);
    expect(store.listActivityDays()).toMatchObject([
      { day: "2026-06-23", testCount: 1, seconds: 20 },
      { day: "2026-06-22", testCount: 1, seconds: 30, xp: 45 },
    ]);
    expect(store.getLocalStats()).toMatchObject({
      totalTests: 2,
      totalSeconds: 50,
      activeDays: 2,
      currentStreak: 2,
      bestStreak: 2,
      lastActivityDay: "2026-06-23",
    });
    expect(store.listXpEvents()).toHaveLength(2);
    expect(second.xp).toBe(25);

    store.close();
  });

  it("searches results with rich filters, sorting, offsets and aggregates", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    store.saveResult(
      result({
        wpm: 60,
        rawWpm: 64,
        accuracy: 95,
        durationSeconds: 10,
        charTotal: 100,
      }),
      { tags: ["daily"] },
    );
    store.saveResult(
      result({
        mode: "quote",
        mode2: 1,
        wpm: 80,
        rawWpm: 84,
        accuracy: 97,
        punctuation: true,
        durationSeconds: 20,
        charTotal: 200,
      }),
      { tags: ["quote", "daily"] },
    );
    store.saveResult(
      result({
        mode: "time",
        mode2: 30,
        language: "spanish",
        wpm: 90,
        rawWpm: 96,
        accuracy: 99,
        numbers: true,
        difficulty: "expert",
        stopOnError: "word",
        durationSeconds: 30,
        charTotal: 300,
      }),
      { tags: ["warmup"] },
    );
    store.saveResult(
      result({
        wpm: 70,
        rawWpm: 72,
        accuracy: 91,
        durationSeconds: 40,
        charTotal: 400,
      }),
      { tags: ["daily", "warmup"] },
    );

    expect(
      store.searchResults({ mode: "quote" }).map((saved) => saved.id),
    ).toEqual(["result-2"]);
    expect(
      store
        .searchResults({ mode: "time", mode2: 30, language: "spanish" })
        .map((saved) => saved.id),
    ).toEqual(["result-3"]);
    expect(store.countResults({ tags: ["daily", "warmup"] })).toBe(1);
    expect(
      store.countResults({ tags: ["quote", "warmup"], tagMatch: "any" }),
    ).toBe(3);
    expect(
      store
        .searchResults({
          minWpm: 70,
          maxWpm: 90,
          minAccuracy: 95,
          maxAccuracy: 99,
          dateFrom: "2026-06-23",
          dateTo: "2026-06-23",
          sort: "wpmAsc",
        })
        .map((saved) => saved.result.wpm),
    ).toEqual([80, 90]);
    expect(
      store
        .searchResults({
          punctuation: true,
          sort: "oldest",
        })
        .map((saved) => saved.id),
    ).toEqual(["result-2"]);
    expect(
      store
        .searchResults({
          numbers: true,
          difficulty: "expert",
          stopOnError: "word",
        })
        .map((saved) => saved.id),
    ).toEqual(["result-3"]);
    expect(
      store
        .searchResults({ sort: "wpmDesc", limit: 2, offset: 1 })
        .map((saved) => saved.result.wpm),
    ).toEqual([80, 70]);
    expect(store.listStatsResults().map((saved) => saved.id)).toEqual([
      "result-1",
      "result-2",
      "result-3",
      "result-4",
    ]);
    expect(
      store.listStatsResults({ tag: "daily" }).map((saved) => saved.id),
    ).toEqual(["result-1", "result-2", "result-4"]);

    expect(store.getAggregateStats()).toMatchObject({
      count: 4,
      averageWpm: 75,
      medianWpm: 75,
      p95Wpm: 88.5,
      bestWpm: 90,
      averageRawWpm: 79,
      averageAccuracy: 95.5,
      medianAccuracy: 96,
      totalSeconds: 100,
      totalChars: 1000,
    });
    expect(store.getAggregateStats({ tag: "missing" })).toMatchObject({
      count: 0,
      averageWpm: 0,
      medianWpm: 0,
      p95Wpm: 0,
      bestWpm: 0,
    });
    expect(
      store.getWpmHistory({ tag: "daily" }).map((point) => point.wpm),
    ).toEqual([60, 80, 70]);
    expect(store.getWpmDistribution({}, 20)).toEqual([
      { label: "60-79", min: 60, max: 80, count: 2 },
      { label: "80-99", min: 80, max: 100, count: 2 },
    ]);
    expect(store.getTagSummaries()).toMatchObject([
      {
        name: "daily",
        resultCount: 3,
        averageWpm: 70,
        bestWpm: 80,
        averageAccuracy: 94.33333333333333,
      },
      {
        name: "warmup",
        resultCount: 2,
        averageWpm: 80,
        bestWpm: 90,
      },
      {
        name: "quote",
        resultCount: 1,
        averageWpm: 80,
      },
    ]);

    store.close();
  });

  it("lists all stats results without the history pagination cap", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    for (let index = 0; index < 505; index++) {
      store.saveResult(result({ wpm: 40 + (index % 80) }));
    }

    expect(store.searchResults({ limit: 1000 })).toHaveLength(500);
    expect(store.listStatsResults()).toHaveLength(505);
    expect(store.listStatsResults().at(0)?.id).toBe("result-1");
    expect(store.listStatsResults().at(-1)?.id).toBe("result-505");

    store.close();
  });

  it("creates sessions, attaches results transactionally and summarizes them", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    const session = store.createSession({
      name: "Daily practice",
      plannedTests: 2,
      tags: ["daily", "practice"],
    });
    expect(() => store.createSession({ name: "Second" })).toThrow(
      "Session already active",
    );
    const first = store.saveResult(
      result({ wpm: 60, accuracy: 95, durationSeconds: 10 }),
      { sessionId: session.id },
    );
    const second = store.saveResult(
      result({ wpm: 90, accuracy: 99, durationSeconds: 20 }),
      { sessionId: session.id },
    );

    expect(store.getActiveSession()).toMatchObject({
      id: session.id,
      plannedTests: 2,
      tags: ["daily", "practice"],
    });
    expect(store.listSessions()[0]?.id).toBe(session.id);
    expect(
      store.getSessionResults(session.id).map((saved) => saved.id),
    ).toEqual([first.id, second.id]);
    expect(store.getSessionSummary(session.id)).toMatchObject({
      resultCount: 2,
      totalSeconds: 30,
      averageWpm: 75,
      bestWpm: 90,
      averageAccuracy: 97,
      lastResultAt: second.createdAt,
    });
    expect(store.getSessionSummary(session.id)?.wpmHistory).toEqual([
      {
        resultId: first.id,
        createdAt: first.createdAt,
        wpm: 60,
        rawWpm: 82,
      },
      {
        resultId: second.id,
        createdAt: second.createdAt,
        wpm: 90,
        rawWpm: 82,
      },
    ]);

    expect(store.deleteResult(second.id)).toBe(true);
    expect(store.getSessionSummary(session.id)).toMatchObject({
      resultCount: 1,
      totalSeconds: 10,
      averageWpm: 60,
      bestWpm: 60,
    });

    const completed = store.completeSession(session.id);
    expect(completed?.completedAt).not.toBeNull();
    expect(store.getActiveSession()).toBeNull();
    expect(() =>
      store.saveResult(result({ wpm: 100 }), { sessionId: session.id }),
    ).toThrow("Cannot attach result to completed session");
    expect(store.countResults()).toBe(1);

    store.close();
  });

  it("renames tags, deletes tags, deletes results and rebuilds derived stats", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: dates([
        new Date(Date.UTC(2026, 5, 20, 12)),
        new Date(Date.UTC(2026, 5, 21, 12)),
        new Date(Date.UTC(2026, 5, 23, 12)),
      ]),
      id: sequenceIds(),
    });

    store.saveResult(result({ wpm: 70, durationSeconds: 10 }), {
      tags: ["daily"],
      practiceWords: ["alpha"],
      eventLog: [{ type: "inputAccepted", at: 100, text: "a" }],
    });
    store.saveResult(result({ wpm: 100, durationSeconds: 20 }), {
      tags: ["daily", "best"],
      practiceWords: ["beta"],
    });
    store.saveResult(result({ wpm: 90, durationSeconds: 30 }), {
      tags: ["best"],
      practiceWords: ["gamma"],
    });

    store.renameTag("daily", "practice");
    expect(store.listResults({ tag: "practice" })).toHaveLength(2);
    expect(store.listResults({ tag: "daily" })).toEqual([]);
    store.deleteTag("practice");
    expect(store.listResults({ tag: "practice" })).toEqual([]);
    expect(store.listResults({ tag: "best" })).toHaveLength(2);

    expect(store.deleteResult("missing")).toBe(false);
    expect(store.deleteResult("result-2")).toBe(true);
    expect(store.getResult("result-2")).toBeNull();
    expect(store.listPersonalBests()[0]).toMatchObject({
      resultId: "result-3",
      wpm: 90,
    });
    expect(store.getLocalStats()).toMatchObject({
      totalTests: 2,
      totalSeconds: 40,
      currentStreak: 1,
      bestStreak: 1,
      lastActivityDay: "2026-06-23",
    });
    expect(store.listActivityDays()).toMatchObject([
      { day: "2026-06-23", testCount: 1, seconds: 30 },
      { day: "2026-06-20", testCount: 1, seconds: 10 },
    ]);
    expect(store.getReplayEvents("result-1")).toEqual([
      { type: "inputAccepted", at: 100, text: "a" },
    ]);
    expect(store.getWeakWords()).toEqual([
      { word: "alpha", misses: 1 },
      { word: "gamma", misses: 1 },
    ]);

    store.close();
  });

  it("rebuilds derived stats when remaining legacy results omit funboxes", async () => {
    const databasePath = await tempDb();
    const db = await openSqliteDatabase(databasePath);
    const store = new ResultStore(db, {
      now: fixedDates(),
      id: sequenceIds(),
    });

    store.saveResult(result({ wpm: 70 }));
    store.saveResult(result({ wpm: 90 }));
    const legacy = result({ wpm: 80 });
    delete (legacy as Partial<TypingResult>).funboxes;
    db.prepare("UPDATE results SET result_json = ? WHERE id = ?").run(
      JSON.stringify(legacy),
      "result-1",
    );

    expect(store.deleteResult("result-2")).toBe(true);
    expect(store.listPersonalBests()[0]).toMatchObject({
      resultId: "result-1",
      wpm: 80,
    });

    store.close();
  });

  it("exports filtered results as stable JSON and escaped CSV", async () => {
    const store = await openResultStore({
      databasePath: await tempDb(),
      now: fixedDates(),
      id: sequenceIds(),
    });

    store.saveResult(
      result({
        wpm: 80,
        funboxes: ["comma,box", 'quote"box'],
      }),
      {
        terminal: 'term,"one"',
        tags: ["daily", "needs,escape"],
      },
    );
    store.saveResult(result({ wpm: 90 }), { tags: ["daily"] });
    store.saveResult(result({ wpm: 95 }), { tags: ["other"] });

    const exportedJson = JSON.parse(store.exportResults({ tag: "daily" }));
    expect(exportedJson).toEqual([
      expect.objectContaining({
        id: "result-1",
        wpm: 80,
        keyConsistency: null,
        tags: ["daily", "needs,escape"],
        terminal: 'term,"one"',
      }),
      expect.objectContaining({
        id: "result-2",
        wpm: 90,
      }),
    ]);
    expect(exportedJson[0]).not.toHaveProperty("chartData");
    expect(
      JSON.parse(store.exportResults({ tag: "daily", sort: "wpmDesc" })).map(
        (item: { id: string }) => item.id,
      ),
    ).toEqual(["result-2", "result-1"]);

    const exportedCsv = store.exportResults({ tag: "daily" }, "csv");
    expect(exportedCsv).toContain(
      "id,createdAt,mode,mode2,language,wpm,rawWpm,accuracy,consistency,keyConsistency",
    );
    expect(exportedCsv).toContain('"comma,box quote""box"');
    expect(exportedCsv).toContain('"daily needs,escape"');
    expect(exportedCsv).toContain('"term,""one"""');

    store.close();
  });
});

async function tempDb(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "monkeytype-results-"));
  return path.join(dir, "results.sqlite");
}

function sequenceIds(): () => string {
  let id = 0;
  return () => `result-${++id}`;
}

function fixedDates(): () => Date {
  let second = 0;
  return () => new Date(Date.UTC(2026, 5, 23, 0, 0, second++));
}

function dates(values: Date[]): () => Date {
  let index = 0;
  return () => values[index++] ?? (values.at(-1) as Date);
}

function result(overrides: Partial<TypingResult> = {}): TypingResult {
  return {
    wpm: 80,
    rawWpm: 82,
    accuracy: 98,
    consistency: 90,
    keyConsistency: null,
    durationSeconds: 30,
    charStats: {
      correct: 200,
      incorrect: 2,
      extra: 1,
      missed: 0,
    },
    charTotal: 203,
    chartData: {
      wpm: [80],
      raw: [82],
      errors: [2],
    },
    mode: "words",
    mode2: 50,
    language: "english",
    punctuation: false,
    numbers: false,
    difficulty: "normal",
    blindMode: false,
    lazyMode: false,
    funboxes: [],
    stopOnError: "off",
    bailedOut: false,
    invalidReason: null,
    ...overrides,
  };
}
