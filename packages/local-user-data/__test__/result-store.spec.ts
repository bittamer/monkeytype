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
