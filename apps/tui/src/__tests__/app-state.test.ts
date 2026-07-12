import {
  TypingEngine,
  type TypingEngineOptions,
  type TypingResult,
} from "@monkeytype/typing-core";
import type {
  FavoriteQuote,
  SavedCustomText,
  SavedResult,
  SavedSession,
  SessionSummary,
  TagSummary,
} from "@monkeytype/local-user-data";
import { describe, expect, it } from "vitest";
import { defaultTuiConfig, type TuiConfig } from "../config.js";
import {
  commandPaletteItems,
  createAppState,
  dispatchTerminalEvent,
  moveDashboardRecentCursor,
  refreshSessions,
  tickAppState,
  type TuiHistoryStore,
  type TuiContentStore,
  type TuiFavoriteQuoteSummary,
  type TuiSessionStore,
  type TuiTagStore,
  type TuiStatsSnapshot,
} from "../state/app-state.js";
import { stripAnsi } from "../spike/ansi.js";
import { renderApp, renderSpike, renderWords } from "../spike/render.js";
import { cellWidth } from "../spike/unicode.js";
import { fitScreenLines } from "../screens/layout.js";
import { renderMenuScreen } from "../screens/menu.js";

describe("TUI app state", () => {
  it("routes completed tests to result and restarts from result", async () => {
    const state = createAppState({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    expect(state.screen).toBe("dashboard");
    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    expect(state.screen).toBe("test");

    expect(
      await dispatchTerminalEvent(state, {
        type: "insert",
        text: "abc",
        now: 1_000,
      }),
    ).toBe(false);
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, { type: "submit", now: 2_000 });

    expect(state.screen).toBe("test");
    expect(state.engine.getState().status).toBe("idle");
  });

  it("opens menu destinations and continues with different content", async () => {
    const state = createAppState({
      words: ["one", "two", "three"],
      config: { mode: "words", mode2: 3 },
    });

    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 0 });
    expect(state.screen).toBe("stats");

    await dispatchTerminalEvent(state, { type: "submit", now: 1_000 });
    expect(state.screen).toBe("dashboard");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "t",
      now: 2_000,
    });
    expect(state.screen).toBe("test");

    const firstTarget = state.engine.getState().target;
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: firstTarget,
      now: 3_000,
    });
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "c",
      now: 4_000,
    });

    expect(state.screen).toBe("test");
    expect(state.engine.getState().status).toBe("idle");
    expect(state.engine.getState().target).not.toBe(firstTarget);
  });

  it("deletes words and quits from result screen", async () => {
    const state = createAppState({
      words: ["hello", "world"],
      config: { mode: "words", mode2: 2 },
    });

    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "hello wor",
      now: 0,
    });
    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "word",
      now: 1_000,
    });

    expect(state.engine.getState().input).toBe("hello ");
    state.engine.finish(2_000);
    tickAppState(state, 2_000);

    expect(
      await dispatchTerminalEvent(state, { type: "quit", now: 3_000 }),
    ).toBe(true);
  });

  it("ticks time mode to the result screen", async () => {
    const state = createAppState({
      words: ["one", "two"],
      config: { mode: "time", mode2: 1 },
    });

    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "one",
      now: 1_000,
    });
    tickAppState(state, 2_000);

    expect(state.screen).toBe("result");
    expect(state.engine.getState().result?.durationSeconds).toBe(1);
  });

  it("opens settings and applies common toggles in-place", async () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    expect(state.screen).toBe("settings");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "p",
      now: 1_000,
    });
    expect(state.config.punctuation).toBe(true);
    expect(state.engine.getState().config.punctuation).toBe(true);

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "+",
      now: 2_000,
    });
    expect(state.config.words).toBe(8);
    expect(state.engine.getState().config.mode2).toBe(8);

    await dispatchTerminalEvent(state, { type: "cancel", now: 3_000 });
    expect(state.screen).toBe("dashboard");
  });

  it("navigates tabbed settings and applies selected rows", async () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 1 });
    await dispatchTerminalEvent(state, { type: "insert", text: "+", now: 2 });

    expect(state.settings.tab).toBe("test");
    expect(state.settings.lists.test.cursor).toBe(1);
    expect(state.config.words).toBe(8);
    expect(state.engine.getState().config.mode2).toBe(8);

    await dispatchTerminalEvent(state, { type: "insert", text: "2", now: 3 });
    await dispatchTerminalEvent(state, { type: "move", delta: 3, now: 4 });
    await dispatchTerminalEvent(state, { type: "insert", text: "+", now: 5 });

    expect(state.settings.tab).toBe("appearance");
    expect(state.settings.lists.appearance.cursor).toBe(3);
    expect(state.config.maxWordRows).toBe(6);

    await dispatchTerminalEvent(state, { type: "insert", text: "1", now: 6 });
    expect(state.settings.tab).toBe("test");
    expect(state.settings.lists.test.cursor).toBe(1);

    await dispatchTerminalEvent(state, { type: "insert", text: "3", now: 7 });
    await dispatchTerminalEvent(state, { type: "submit", now: 8 });
    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 9 });
    await dispatchTerminalEvent(state, { type: "submit", now: 10 });

    expect(state.config.resultSaving).toBe(false);
    expect(state.config.replaySaving).toBe(false);
  });

  it("cycles selected settings with enter", async () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });

    expect(state.config.mode).toBe("time");
    expect(state.engine.getState().config.mode).toBe("time");
    expect(state.settings.status).toBe("mode time");
  });

  it("cycles mode settings through zen before unavailable custom mode", async () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    await dispatchTerminalEvent(state, { type: "submit", now: 2 });
    await dispatchTerminalEvent(state, { type: "submit", now: 3 });

    expect(state.config.mode).toBe("zen");
    expect(state.settings.status).toBe("mode zen");
  });

  it("saves default result tags from the settings tag editor", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "4", now: 1 });
    await dispatchTerminalEvent(state, { type: "submit", now: 2 });
    expect(state.screen).toBe("tagEditor");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "Daily Focus",
      now: 3,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 4 });

    expect(state.screen).toBe("settings");
    expect(state.config.defaultResultTags).toEqual(["Daily", "Focus"]);
    expect(state.tags.status).toBe("default tags Daily Focus");
  });

  it("rolls back settings changes when config resolution fails", async () => {
    const state = createAppState(
      resolvedOptions("words", 0, 3),
      { ...defaultTuiConfig, words: 3 },
      {
        resolveEngineOptions: async (config) => {
          if (config.numbers) throw new Error("bad numbers");
          return resolvedOptions(config.mode, 0, config.words);
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "n", now: 1 });

    expect(state.config.numbers).toBe(false);
    expect(state.engine.getState().config.numbers).toBe(false);
    expect(state.settings.status).toBe("bad numbers");
    expect(state.contentSeed).toBe(0);
  });

  it("rolls back command palette config restarts when resolution fails", async () => {
    const state = createAppState(
      resolvedOptions("words", 0, 3),
      { ...defaultTuiConfig, words: 3 },
      {
        resolveEngineOptions: async (config) => {
          if (config.punctuation) throw new Error("bad punctuation");
          return resolvedOptions(config.mode, 0, config.words);
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "1", now: 1 });

    expect(state.config.punctuation).toBe(false);
    expect(state.engine.getState().config.punctuation).toBe(false);
    expect(state.contentSeed).toBe(0);
  });

  it("runs numbered command palette commands", async () => {
    const state = createAppState(
      {
        words: ["one", "two", "three"],
        config: { mode: "words", mode2: 3 },
      },
      { ...defaultTuiConfig, words: 3 },
    );

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "3",
      now: 1_000,
    });

    expect(state.screen).toBe("dashboard");
    expect(state.config.mode).toBe("words");
    expect(state.config.words).toBe(25);
    expect(state.engine.getState().config.mode2).toBe(25);
    expect(state.engine.getState().words).toHaveLength(25);
  });

  it("resolves fresh mode content from settings", async () => {
    const resolvedConfigs: string[] = [];
    const state = createAppState(
      resolvedOptions("words", 0, 3),
      { ...defaultTuiConfig, words: 3 },
      {
        resolveEngineOptions: async (config, context) => {
          resolvedConfigs.push(`${config.mode}:${context.reason}`);
          return resolvedOptions(config.mode, context.seed, config.words);
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "o", now: 1 });

    expect(state.config.mode).toBe("quote");
    expect(state.engine.getState().config.mode).toBe("quote");
    expect(state.engine.getState().generated.source).toBe("quote");
    expect(state.engine.getState().target).toBe("quote-1");

    await dispatchTerminalEvent(state, { type: "insert", text: "t", now: 2 });

    expect(state.config.mode).toBe("time");
    expect(state.engine.getState().config.mode).toBe("time");
    expect(state.engine.getState().target).toContain("time-2");

    await dispatchTerminalEvent(state, { type: "insert", text: "w", now: 3 });

    expect(state.config.mode).toBe("words");
    expect(state.engine.getState().config.mode).toBe("words");
    expect(state.engine.getState().target).toContain("words-3");
    expect(resolvedConfigs).toEqual([
      "quote:config",
      "time:config",
      "words:config",
    ]);
  });

  it("resolves fresh mode content from command palette", async () => {
    const state = createAppState(
      resolvedOptions("words", 0, 3),
      { ...defaultTuiConfig, words: 3 },
      {
        resolveEngineOptions: async (config, context) =>
          resolvedOptions(config.mode, context.seed, config.words),
      },
    );

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "4", now: 1 });

    expect(state.screen).toBe("dashboard");
    expect(state.config.mode).toBe("time");
    expect(state.engine.getState().config.mode).toBe("time");
    expect(state.engine.getState().target).toContain("time-1");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 2 });
    await dispatchTerminalEvent(state, { type: "insert", text: "3", now: 3 });

    expect(state.screen).toBe("dashboard");
    expect(state.config.mode).toBe("words");
    expect(state.engine.getState().config.mode).toBe("words");
    expect(state.engine.getState().target).toContain("words-2");
  });

  it("filters and runs command palette commands by typing", async () => {
    const state = createAppState(
      resolvedOptions("words", 0, 3),
      { ...defaultTuiConfig, words: 3 },
      {
        resolveEngineOptions: async (config, context) =>
          resolvedOptions(config.mode, context.seed, config.words),
      },
    );

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "quo", now: 1 });

    expect(state.commandPalette.query).toBe("quo");

    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "char",
      now: 2,
    });
    await dispatchTerminalEvent(state, { type: "insert", text: "ote", now: 3 });
    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 4 });
    await dispatchTerminalEvent(state, { type: "move", delta: -1, now: 5 });
    await dispatchTerminalEvent(state, { type: "submit", now: 6 });

    expect(state.screen).toBe("dashboard");
    expect(state.config.mode).toBe("quote");
    expect(state.engine.getState().config.mode).toBe("quote");
    expect(state.engine.getState().target).toBe("quote-1");
  });

  it("deletes one grapheme in text-entry surfaces", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { historyStore: historyStore([]), tagStore: tagStore([], []) },
    );

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "😀", now: 1 });
    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "char",
      now: 2,
    });
    expect(state.commandPalette.query).toBe("");

    await dispatchTerminalEvent(state, { type: "cancel", now: 3 });
    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 4 });
    await dispatchTerminalEvent(state, { type: "insert", text: "/", now: 5 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "e\u0301",
      now: 6,
    });
    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "char",
      now: 7,
    });
    expect(state.history.filterText).toBe("");

    await dispatchTerminalEvent(state, { type: "cancel", now: 8 });
    await dispatchTerminalEvent(state, { type: "cancel", now: 9 });
    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 10 });
    await dispatchTerminalEvent(state, { type: "insert", text: "n", now: 11 });
    await dispatchTerminalEvent(state, { type: "insert", text: "😀", now: 12 });
    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "char",
      now: 13,
    });
    expect(state.tags.draft).toBe("");
  });

  it("changes mode through the command palette and starts that test", async () => {
    const state = createAppState(
      resolvedOptions("words", 0, 3),
      { ...defaultTuiConfig, words: 3 },
      {
        resolveEngineOptions: async (config, context) =>
          resolvedOptions(config.mode, context.seed, config.words),
      },
    );

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "quote",
      now: 1,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 2 });

    expect(state.screen).toBe("dashboard");
    expect(state.config.mode).toBe("quote");
    expect(state.engine.getState().generated.source).toBe("quote");

    await dispatchTerminalEvent(state, { type: "submit", now: 3 });
    expect(state.screen).toBe("test");
    expect(state.engine.getState().config.mode).toBe("quote");
    expect(state.engine.getState().target).toBe("quote-1");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: state.engine.getState().target,
      now: 4,
    });
    expect(state.screen).toBe("result");
  });

  it("runs expanded command palette commands without stacking stats loops", async () => {
    const exports: unknown[] = [];
    let statsExports = 0;
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          ...historyStore([]),
          exportResults: async (options, format = "json") => {
            exports.push({ options, format });
            return {
              ok: true,
              path: `/tmp/history.${format}`,
              bytes: 12,
            };
          },
        },
        exportStats: async () => {
          statsExports += 1;
          return { ok: true, path: "/tmp/stats.json", bytes: 34 };
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 0 });
    expect(state.screen).toBe("stats");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 1 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "stats",
      now: 2,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 3 });
    expect(state.screen).toBe("stats");

    await dispatchTerminalEvent(state, { type: "submit", now: 4 });
    expect(state.screen).toBe("dashboard");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 5 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "export filtered history json",
      now: 6,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 7 });

    expect(state.screen).toBe("history");
    expect(state.history.status).toContain("/tmp/history.json");
    expect(exports).toEqual([{ options: { sort: "newest" }, format: "json" }]);

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "c",
      now: 8,
    });
    expect(state.history.status).toContain("/tmp/history.csv");
    expect(exports).toContainEqual({
      options: { sort: "newest" },
      format: "csv",
    });

    await dispatchTerminalEvent(state, {
      type: "openCommandPalette",
      now: 12,
    });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "export filtered history csv",
      now: 13,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 14 });
    expect(state.history.status).toContain("/tmp/history.csv");

    await dispatchTerminalEvent(state, { type: "insert", text: "m", now: 15 });
    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 16 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "e",
      now: 17,
    });
    expect(state.statsStatus).toContain("/tmp/stats.json");
    expect(statsExports).toBe(1);

    await dispatchTerminalEvent(state, {
      type: "openCommandPalette",
      now: 18,
    });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "export stats summary",
      now: 19,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 20 });
    expect(statsExports).toBe(2);
  });

  it("exposes contextual command palette actions for history details", async () => {
    const saved = savedResult("result-a", 70, ["Daily"]);
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore([saved]),
        tagStore: tagStore([saved], [tagSummary("Daily", 1)]),
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    expect(state.screen).toBe("resultDetail");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 2 });
    expect(commandPaletteItems(state).map((command) => command.id)).toContain(
      "editResultTags",
    );

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "edit result tags",
      now: 3,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 4 });

    expect(state.screen).toBe("tagEditor");
    expect(state.tags.editingResultId).toBe("result-a");
  });

  it("supports palette close, global quit and legacy numeric commands", async () => {
    const state = createAppState({
      words: ["one"],
      config: { mode: "words", mode2: 1 },
    });

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "j", now: 1 });
    expect(state.commandPalette.cursor).toBe(1);
    await dispatchTerminalEvent(state, { type: "insert", text: "k", now: 2 });
    expect(state.commandPalette.cursor).toBe(0);
    await dispatchTerminalEvent(state, { type: "insert", text: "1", now: 3 });
    expect(state.config.punctuation).toBe(true);
    expect(state.screen).toBe("dashboard");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 4 });
    await dispatchTerminalEvent(state, { type: "insert", text: "6", now: 5 });
    expect(state.screen).toBe("settings");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 6 });
    await dispatchTerminalEvent(state, { type: "cancel", now: 7 });
    expect(state.screen).toBe("settings");

    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 8 });
    expect(await dispatchTerminalEvent(state, { type: "quit", now: 9 })).toBe(
      true,
    );
  });

  it("keeps missed-word practice command failures inside app state", async () => {
    const saved = savedResult("result-a", 70, []);
    let resolutionAttempts = 0;
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore([saved]),
        resolveEngineOptions: async () => {
          resolutionAttempts += 1;
          if (resolutionAttempts === 1) {
            throw new Error("No missed words available for practice");
          }
          return {
            words: ["missed"],
            config: { mode: "custom", mode2: 1 },
          };
        },
      },
    );
    state.contentSeed = 7;

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "openCommandPalette", now: 1 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "practice missed",
      now: 2,
    });

    await expect(
      dispatchTerminalEvent(state, { type: "submit", now: 3 }),
    ).resolves.toBe(false);
    expect(state.config.practiceMissed).toBe(false);
    expect(state.contentSeed).toBe(7);
    expect(state.resultStatus).toBe("No missed words available for practice");

    await dispatchTerminalEvent(state, {
      type: "openCommandPalette",
      now: 4,
    });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "practice missed",
      now: 5,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 6 });

    expect(state.contentSeed).toBe(8);
    expect(state.screen).toBe("test");
  });

  it("runs direct result export, replay, history and delete actions", async () => {
    const saved = savedResult("result-a", 70, []);
    const deleted: string[] = [];
    const exports: string[] = [];
    const state = createAppState(
      {
        words: ["done"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          ...historyStore([saved]),
          deleteResult: (id) => {
            deleted.push(id);
            return true;
          },
          exportResult: async (id) => {
            exports.push(id);
            return { ok: true, path: `/tmp/${id}.json`, bytes: 5 };
          },
          getReplayEvents: () => [
            { type: "testStarted", at: 100 },
            {
              type: "inputAccepted",
              at: 120,
              text: "d",
              correct: true,
            },
          ],
        },
      },
    );
    state.screen = "result";
    state.savedResult = saved;

    await dispatchTerminalEvent(state, { type: "insert", text: "e", now: 0 });
    expect(exports).toEqual(["result-a"]);
    expect(state.resultStatus).toContain("/tmp/result-a.json");

    await dispatchTerminalEvent(state, { type: "insert", text: "v", now: 1 });
    expect(state.screen).toBe("replay");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("20ms  inputAccepted d ok");
    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 2 });
    expect(state.replay.cursor).toBe(1);
    await dispatchTerminalEvent(state, { type: "cancel", now: 4 });
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 5 });
    expect(state.screen).toBe("history");
    await dispatchTerminalEvent(state, { type: "cancel", now: 6 });
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 7 });
    expect(state.resultStatus).toContain("delete result-a");
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 8 });
    expect(deleted).toEqual(["result-a"]);
    expect(state.savedResult).toBeNull();
    expect(state.screen).toBe("dashboard");
  });

  it("does not clear saved result when direct result delete fails", async () => {
    const saved = savedResult("result-a", 70, []);
    const state = createAppState(
      {
        words: ["done"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          ...historyStore([saved]),
          deleteResult: () => false,
        },
      },
    );
    state.screen = "result";
    state.savedResult = saved;

    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 1 });

    expect(state.savedResult).toBe(saved);
    expect(state.resultStatus).toBe("result not found");
    expect(state.screen).toBe("result");
  });

  it("tags an already saved result and opens stats from result", async () => {
    const saved = savedResult("result-flow", 76, []);
    const results = [saved];
    const tagCalls: Array<{ id: string; tags: string[] }> = [];
    const state = createAppState(
      {
        words: ["done"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore(results),
        tagStore: {
          ...tagStore(results, []),
          setResultTags: (id, tags) => {
            tagCalls.push({ id, tags });
            const target = results.find((result) => result.id === id);
            if (target !== undefined) target.tags = tags;
            return tags;
          },
        },
        loadStats: () => ({
          ...statsSnapshot(1),
          recentResults: results,
          historyResults: results,
          tagSummaries: saved.tags.map((tag) => tagSummary(tag, 1)),
        }),
      },
    );

    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "done",
      now: 1_000,
    });
    expect(state.screen).toBe("result");

    state.savedResult = saved;
    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 2 });
    expect(state.screen).toBe("tagEditor");
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "Daily",
      now: 3,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 4 });

    expect(state.screen).toBe("result");
    expect(tagCalls).toEqual([{ id: "result-flow", tags: ["Daily"] }]);
    expect(state.savedResult?.tags).toEqual(["Daily"]);

    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 5 });
    expect(state.screen).toBe("stats");
    expect(state.stats?.tagSummaries.map((tag) => tag.name)).toEqual(["Daily"]);
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Stats");

    await dispatchTerminalEvent(state, { type: "cancel", now: 6 });
    expect(state.screen).toBe("result");
  });

  it("starts missed-word practice from a saved result", async () => {
    const saved = savedResult("result-a", 70, []);
    const practiceWordsById = new Map([["result-a", ["missed", "weak"]]]);
    const practiceLookups: string[] = [];
    const resolvedConfigs: TuiConfig[] = [];
    const state = createAppState(
      {
        words: ["done"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          ...historyStore([saved]),
          getPracticeWords: (id) => {
            practiceLookups.push(id);
            return practiceWordsById.get(id) ?? [];
          },
        },
        resolveEngineOptions: async (config) => {
          resolvedConfigs.push(config);
          const words = practiceWordsById.get(config.practiceResultId ?? "");
          if (words === undefined) throw new Error("practice words missing");
          return {
            generated: {
              source: "custom",
              words,
              targetText: words.join(" "),
            },
            config: {
              mode: "custom",
              mode2: words.length,
              language: config.language,
            },
          };
        },
      },
    );
    state.screen = "result";
    state.savedResult = saved;

    await dispatchTerminalEvent(state, { type: "insert", text: "p", now: 0 });

    expect(practiceLookups).toEqual(["result-a"]);
    expect(state.screen).toBe("test");
    expect(state.config).toMatchObject({
      mode: "custom",
      practiceMissed: true,
      practiceResultId: "result-a",
    });
    expect(resolvedConfigs[0]).toMatchObject({
      mode: "custom",
      practiceMissed: true,
      practiceResultId: "result-a",
    });
    expect(state.engine.getState().target).toBe("missed weak");
  });

  it("continues quote tests through the resolver instead of reusing words", async () => {
    const state = createAppState(
      resolvedOptions("quote", 0, 3),
      { ...defaultTuiConfig, mode: "quote", words: 3 },
      {
        resolveEngineOptions: async (config, context) =>
          resolvedOptions(config.mode, context.seed, config.words),
      },
    );

    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    const firstTarget = state.engine.getState().target;
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: firstTarget,
      now: 1_000,
    });

    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "c",
      now: 2_000,
    });

    expect(state.screen).toBe("test");
    expect(state.engine.getState().config.mode).toBe("quote");
    expect(state.engine.getState().generated.source).toBe("quote");
    expect(state.engine.getState().target).toBe("quote-1");
    expect(state.engine.getState().target).not.toBe(firstTarget);
  });

  it("quits immediately from non-typing screens but keeps q printable in tests and palette search", async () => {
    const state = createAppState({
      words: ["quick"],
      config: { mode: "words", mode2: 1 },
    });

    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 0 }),
    ).toBe(true);

    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 2 }),
    ).toBe(false);
    expect(state.engine.getState().input).toBe("q");

    state.screen = "settings";
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 3 }),
    ).toBe(true);
    state.screen = "help";
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 4 }),
    ).toBe(true);
    state.screen = "commandPalette";
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 5 }),
    ).toBe(false);
    expect(state.commandPalette.query).toBe("q");
    state.screen = "stats";
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 6 }),
    ).toBe(true);

    const resultState = createAppState({
      words: ["done"],
      config: { mode: "words", mode2: 1 },
    });
    await dispatchTerminalEvent(resultState, { type: "submit", now: 7 });
    await dispatchTerminalEvent(resultState, {
      type: "insert",
      text: "done",
      now: 8,
    });
    expect(resultState.screen).toBe("result");
    expect(
      await dispatchTerminalEvent(resultState, {
        type: "insert",
        text: "q",
        now: 9,
      }),
    ).toBe(true);
  });

  it("refreshes and renders persistent cumulative stats", async () => {
    let loads = 0;
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        loadStats: () => {
          loads += 1;
          return statsSnapshot(loads);
        },
      },
    );

    expect(state.stats?.local.totalTests).toBe(1);

    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 0 });
    const rendered = stripAnsi(renderApp(state, { columns: 80, color: false }));

    expect(loads).toBe(2);
    expect(rendered).toContain("Stats");
    expect(rendered).toContain("all time");
    expect(rendered).toContain("tests 2");
    expect(rendered).toContain("wpm 65.00  raw 67.00  best 70.00");
    expect(rendered).toContain("wpm trend");
    expect(rendered).toContain("mode both");
    expect(rendered).toContain("70.00 wpm");
    expect(rendered).toContain("weak(2)");
    expect(rendered).toContain("/tmp/monkeytype-tui.sqlite");

    await dispatchTerminalEvent(state, { type: "insert", text: "a", now: 1 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("mode data");

    await dispatchTerminalEvent(state, { type: "insert", text: "a", now: 2 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("mode average");

    await dispatchTerminalEvent(state, { type: "insert", text: "2", now: 3 });
    expect(state.statsTab).toBe("trends");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("trend summary");

    await dispatchTerminalEvent(state, { type: "insert", text: "7", now: 4 });
    expect(state.statsTab).toBe("compare");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("language");

    await dispatchTerminalEvent(state, { type: "insert", text: "l", now: 5 });
    expect(state.statsTab).toBe("overview");

    await dispatchTerminalEvent(state, { type: "move", delta: -1, now: 6 });
    expect(state.statsTab).toBe("compare");
  });

  it("renders dashboard stats, empty states and actions", () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { loadStats: () => statsSnapshot(3) },
    );
    const rendered = stripAnsi(renderApp(state, { columns: 80, color: false }));

    expect(rendered).toContain("Dashboard");
    expect(rendered).toContain("all time");
    expect(rendered).toContain("tests");
    expect(rendered).toContain("recent");
    expect(rendered).toContain("enter test");

    const unavailable = createAppState({
      words: ["one"],
      config: { mode: "words", mode2: 1 },
    });
    expect(
      stripAnsi(renderApp(unavailable, { columns: 80, color: false })),
    ).toContain("storage unavailable");

    const statsUnavailable = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore([]),
        loadStats: () => null,
      },
    );
    expect(
      stripAnsi(renderApp(statsUnavailable, { columns: 80, color: false })),
    ).toContain("local stats unavailable");

    const empty = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { loadStats: emptyStatsSnapshot },
    );
    expect(
      stripAnsi(renderApp(empty, { columns: 80, color: false })),
    ).toContain("none yet");
  });

  it("uses stack-backed back navigation for stats and nested overlays", async () => {
    const state = createAppState({
      words: ["done"],
      config: { mode: "words", mode2: 1 },
    });

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    expect(state.screen).toBe("settings");
    await dispatchTerminalEvent(state, { type: "openHelp", now: 1 });
    expect(state.screen).toBe("help");
    await dispatchTerminalEvent(state, { type: "cancel", now: 2 });
    expect(state.screen).toBe("settings");
    await dispatchTerminalEvent(state, { type: "cancel", now: 3 });
    expect(state.screen).toBe("dashboard");

    await dispatchTerminalEvent(state, { type: "submit", now: 4 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "done",
      now: 5,
    });
    expect(state.screen).toBe("result");
    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 6 });
    expect(state.screen).toBe("stats");
    await dispatchTerminalEvent(state, { type: "submit", now: 7 });
    expect(state.screen).toBe("result");
    await dispatchTerminalEvent(state, { type: "insert", text: "m", now: 8 });
    expect(state.screen).toBe("dashboard");
  });

  it("moves and renders dashboard recent selection", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { loadStats: manyResultsStatsSnapshot },
    );

    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain(">  00:00");

    await dispatchTerminalEvent(state, { type: "insert", text: "j", now: 1 });
    expect(state.lists.dashboardRecent).toEqual({ cursor: 1, offset: 0 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain(">  00:01");

    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 2 });
    expect(state.lists.dashboardRecent).toEqual({ cursor: 2, offset: 0 });
    expect(
      stripAnsi(renderApp(state, { columns: 30, color: false }))
        .split("\n")
        .every((line) => cellWidth(line) <= 30),
    ).toBe(true);

    moveDashboardRecentCursor(state, 3, 2);
    expect(state.lists.dashboardRecent).toEqual({ cursor: 5, offset: 4 });

    moveDashboardRecentCursor(state, 99, 2);
    expect(state.lists.dashboardRecent).toEqual({ cursor: 5, offset: 4 });

    moveDashboardRecentCursor(state, -99, 2);
    expect(state.lists.dashboardRecent).toEqual({ cursor: 0, offset: 0 });
  });

  it("opens sessions, starts fixed practice and ends from result", async () => {
    const store = sessionStore();
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { sessionStore: store, loadStats: () => statsSnapshot(1) },
    );

    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("p sessions");

    await dispatchTerminalEvent(state, { type: "insert", text: "p", now: 0 });
    expect(state.screen).toBe("sessions");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Sessions");

    await dispatchTerminalEvent(state, { type: "insert", text: "n", now: 1 });
    expect(state.screen).toBe("test");
    expect(state.session.active).toMatchObject({
      name: "10 test session",
      plannedTests: 10,
    });

    await dispatchTerminalEvent(state, { type: "insert", text: "one", now: 2 });
    expect(state.screen).toBe("result");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("x end session");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("s summary");

    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 3 });
    expect(state.screen).toBe("sessions");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Sessions");
    await dispatchTerminalEvent(state, { type: "submit", now: 4 });
    expect(state.screen).toBe("test");
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: state.engine.getState().target,
      now: 5,
    });
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, { type: "insert", text: "x", now: 6 });
    expect(state.screen).toBe("sessions");
    expect(state.session.active).toBeNull();
    expect(state.session.status).toContain("ended");
    expect(store.completed).toEqual(["session-1"]);
    expect(
      stripAnsi(renderApp(state, { columns: 30, color: false }))
        .split("\n")
        .every((line) => cellWidth(line) <= 30),
    ).toBe(true);
  });

  it("recomputes ended session summary on session refresh", () => {
    const completed: SavedSession = {
      id: "session-ended",
      name: "Ended",
      createdAt: "2026-06-23T00:00:00.000Z",
      completedAt: "2026-06-23T00:01:00.000Z",
      plannedTests: 2,
      plannedSeconds: null,
      mode: "fixed-tests",
      tags: [],
    };
    let resultCount = 2;
    const store: TuiSessionStore = {
      getActive: () => null,
      list: () => [completed],
      create: () => completed,
      complete: () => completed,
      getSummary: () => ({
        ...sessionSummary(completed),
        resultCount,
      }),
    };
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { sessionStore: store },
    );
    state.session.summary = store.getSummary(completed.id);

    resultCount = 1;
    refreshSessions(state);

    expect(state.session.summary?.resultCount).toBe(1);
  });

  it("browses, filters, opens, exports and deletes history results", async () => {
    const first = savedResult("result-a", 70, ["Daily"]);
    const second = savedResult("result-b", 82, ["Warmup"]);
    const deleted: string[] = [];
    const exports: string[] = [];
    let rows = [first, second];
    let lastSearch: unknown = null;
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          search: (options) => {
            lastSearch = options;
            const tag = options.tags?.[0];
            const filtered =
              tag === undefined
                ? rows
                : rows.filter((saved) => saved.tags.includes(tag));
            return { results: filtered, totalCount: filtered.length };
          },
          getResult: (id) => rows.find((saved) => saved.id === id) ?? null,
          deleteResult: (id) => {
            deleted.push(id);
            rows = rows.filter((saved) => saved.id !== id);
            return true;
          },
          exportResult: async (id) => {
            exports.push(id);
            return { ok: true, path: `/tmp/${id}.json`, bytes: 42 };
          },
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    expect(state.screen).toBe("history");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("History  2 results");

    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 1 });
    expect(state.history.list.cursor).toBe(1);
    await dispatchTerminalEvent(state, { type: "insert", text: "e", now: 2 });
    expect(exports).toEqual(["result-b"]);
    expect(state.history.status).toContain("/tmp/result-b.json");

    await dispatchTerminalEvent(state, { type: "insert", text: "/", now: 3 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "tag:Daily min:70 sort:wpmDesc",
      now: 4,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 5 });
    expect(lastSearch).toMatchObject({
      tags: ["Daily"],
      minWpm: 70,
      sort: "wpmDesc",
    });
    expect(state.history.results.map((saved) => saved.id)).toEqual([
      "result-a",
    ]);

    await dispatchTerminalEvent(state, { type: "submit", now: 6 });
    expect(state.screen).toBe("resultDetail");
    expect(state.history.detail?.id).toBe("result-a");
    expect(
      stripAnsi(renderApp(state, { columns: 30, color: false }))
        .split("\n")
        .every((line) => cellWidth(line) <= 30),
    ).toBe(true);

    await dispatchTerminalEvent(state, { type: "cancel", now: 7 });
    expect(state.screen).toBe("history");
    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 8 });
    expect(state.history.pendingDeleteId).toBe("result-a");
    await dispatchTerminalEvent(state, { type: "move", delta: 1, now: 8 });
    expect(state.history.list.cursor).toBe(0);
    await dispatchTerminalEvent(state, { type: "submit", now: 8 });
    expect(state.screen).toBe("history");
    await dispatchTerminalEvent(state, { type: "cancel", now: 9 });
    expect(state.history.pendingDeleteId).toBeNull();
    expect(state.history.status).toBe("delete cancelled");

    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 10 });
    state.savedResult = first;
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 11 });
    expect(deleted).toEqual(["result-a"]);
    expect(state.savedResult).toBeNull();
    expect(state.history.results).toEqual([]);
  });

  it("deletes directly from history detail and returns to history", async () => {
    const first = savedResult("result-a", 70, ["Daily"]);
    const second = savedResult("result-b", 82, ["Warmup"]);
    const deleted: string[] = [];
    let rows = [first, second];
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          search: () => ({ results: rows, totalCount: rows.length }),
          getResult: (id) => rows.find((saved) => saved.id === id) ?? null,
          deleteResult: (id) => {
            deleted.push(id);
            rows = rows.filter((saved) => saved.id !== id);
            return true;
          },
          exportResult: async (id) => ({
            ok: true,
            path: `/tmp/${id}.json`,
            bytes: 42,
          }),
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    expect(state.screen).toBe("resultDetail");
    expect(state.history.detail?.id).toBe("result-a");

    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 2 });
    expect(state.history.pendingDeleteId).toBe("result-a");
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 3 });

    expect(state.screen).toBe("history");
    expect(deleted).toEqual(["result-a"]);
    expect(state.history.detail).toBeNull();
    expect(state.history.status).toBe("deleted result-a");
    expect(state.history.results.map((saved) => saved.id)).toEqual([
      "result-b",
    ]);
  });

  it("does not show stale result details for deleted rows", async () => {
    const selected = savedResult("gone", 70, []);
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: {
          search: () => ({ results: [selected], totalCount: 1 }),
          getResult: () => null,
          deleteResult: () => false,
          exportResult: async () => ({ ok: false, error: "missing" }),
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });

    expect(state.screen).toBe("resultDetail");
    expect(state.history.detail).toBeNull();
    expect(state.history.status).toBe("result not found");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("No result selected.");
  });

  it("keeps q printable in history filter mode but quits history otherwise", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { historyStore: historyStore([savedResult("result-a", 70, [])]) },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "/", now: 1 });
    expect(state.history.inputMode).toBe("filter");
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 2 }),
    ).toBe(false);
    expect(state.history.filterText).toBe("q");

    await dispatchTerminalEvent(state, { type: "cancel", now: 3 });
    expect(state.history.inputMode).toBe("none");
    expect(state.history.filterText).toBe("");
    expect(state.history.appliedFilterText).toBe("");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("filter all");
    expect(
      await dispatchTerminalEvent(state, { type: "insert", text: "q", now: 4 }),
    ).toBe(true);
  });

  it("opens tags, moves to history filtered by selected tag and edits defaults", async () => {
    const summaries = [tagSummary("Daily", 2), tagSummary("Warmup", 1)];
    let lastSearch: unknown = null;
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      { ...defaultTuiConfig, defaultResultTags: ["Daily"] },
      {
        historyStore: {
          ...historyStore([]),
          search: (options) => {
            lastSearch = options;
            return { results: [], totalCount: 0 };
          },
        },
        tagStore: tagStore([], summaries),
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 0 });
    expect(state.screen).toBe("tags");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("#Daily");

    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    expect(state.screen).toBe("history");
    expect(lastSearch).toMatchObject({ tags: ["Daily"] });

    await dispatchTerminalEvent(state, { type: "cancel", now: 2 });
    await dispatchTerminalEvent(state, { type: "insert", text: "n", now: 3 });
    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "word",
      now: 4,
    });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "Daily Focus",
      now: 5,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 6 });
    expect(state.config.defaultResultTags).toEqual(["Daily", "Focus"]);
  });

  it("opens history for selected tags with quoted editable filter text", async () => {
    const summaries = [tagSummary("Space Tag", 1)];
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore([]),
        tagStore: tagStore([], summaries),
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });

    expect(state.screen).toBe("history");
    expect(state.history.appliedFilterText).toBe('tag:"Space Tag"');
    expect(state.history.filter).toMatchObject({ tags: ["Space Tag"] });

    await dispatchTerminalEvent(state, { type: "insert", text: "/", now: 2 });
    await dispatchTerminalEvent(state, { type: "submit", now: 3 });
    expect(state.history.filter).toMatchObject({ tags: ["Space Tag"] });
  });

  it("renames, deletes and edits result tags", async () => {
    const saved = savedResult("result-a", 70, ["Daily"]);
    const calls: string[] = [];
    const results = [saved];
    const summaries = [tagSummary("Daily", 1)];
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore(results),
        tagStore: {
          ...tagStore(results, summaries),
          setResultTags: (id, tags) => {
            calls.push(`set:${id}:${tags.join(",")}`);
            const target = results.find((result) => result.id === id);
            if (target !== undefined) target.tags = tags;
            return tags;
          },
          renameTag: (oldName, newName) => {
            calls.push(`rename:${oldName}:${newName}`);
            summaries[0] = tagSummary(newName, 1);
          },
          deleteTag: (name) => {
            calls.push(`delete:${name}`);
            summaries.length = 0;
          },
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 2 });
    expect(state.screen).toBe("tagEditor");
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: " Focus q",
      now: 3,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 4 });
    expect(calls).toContain("set:result-a:Daily,Focus,q");
    expect(results[0]?.tags).toEqual(["Daily", "Focus", "q"]);

    await dispatchTerminalEvent(state, { type: "insert", text: "m", now: 5 });
    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 6 });
    expect(state.screen).toBe("tags");
    await dispatchTerminalEvent(state, { type: "insert", text: "r", now: 7 });
    await dispatchTerminalEvent(state, {
      type: "deleteBackward",
      granularity: "word",
      now: 8,
    });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "Renamed",
      now: 9,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 10 });
    expect(calls).toContain("rename:Daily:Renamed");

    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 11 });
    await dispatchTerminalEvent(state, { type: "cancel", now: 12 });
    expect(state.tags.pendingDeleteTag).toBeNull();
    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 13 });
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 14 });
    expect(calls).toContain("delete:Renamed");
  });

  it("keeps delimiter tags lossless when opening and saving the tag editor", async () => {
    const saved = savedResult("result-a", 70, ["needs,escape"]);
    const calls: string[] = [];
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      {
        historyStore: historyStore([saved]),
        tagStore: {
          ...tagStore([saved], [tagSummary("needs,escape", 1)]),
          setResultTags: (id, tags) => {
            calls.push(`set:${id}:${tags.join("|")}`);
            return tags;
          },
        },
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "h", now: 0 });
    await dispatchTerminalEvent(state, { type: "submit", now: 1 });
    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 2 });

    expect(state.screen).toBe("tagEditor");
    expect(state.tags.draft).toBe('["needs,escape"]');
    await dispatchTerminalEvent(state, { type: "submit", now: 3 });

    expect(calls).toEqual(["set:result-a:needs,escape"]);
  });

  it("exits globally with ctrl+c while escape only cancels tag input", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { tagStore: tagStore([], [tagSummary("Daily", 1)]) },
    );
    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 0 });
    await dispatchTerminalEvent(state, { type: "insert", text: "n", now: 1 });
    expect(state.tags.inputMode).toBe("defaultTags");
    expect(await dispatchTerminalEvent(state, { type: "quit", now: 2 })).toBe(
      true,
    );

    const cancelState = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
      { tagStore: tagStore([], [tagSummary("Daily", 1)]) },
    );
    await dispatchTerminalEvent(cancelState, {
      type: "insert",
      text: "#",
      now: 3,
    });
    await dispatchTerminalEvent(cancelState, {
      type: "insert",
      text: "n",
      now: 4,
    });
    expect(
      await dispatchTerminalEvent(cancelState, { type: "cancel", now: 5 }),
    ).toBe(false);
    expect(cancelState.tags.inputMode).toBe("none");
    expect(cancelState.screen).toBe("tags");
  });

  it("keeps tag-screen status off result screen except direct result status", async () => {
    const state = createAppState({
      words: ["done"],
      config: { mode: "words", mode2: 1 },
    });

    state.tags = { ...state.tags, status: "stale tag message" };
    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "done",
      now: 1,
    });

    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).not.toContain("stale tag message");

    await dispatchTerminalEvent(state, { type: "insert", text: "#", now: 2 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("no saved result to tag");
  });

  it("creates, starts and deletes custom texts from the library", async () => {
    const content = contentStore();
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1, language: "english" },
      },
      defaultTuiConfig,
      {
        contentStore: content,
        resolveEngineOptions: async (config) =>
          libraryResolvedOptions(config, content),
      },
    );

    await dispatchTerminalEvent(state, { type: "insert", text: "l", now: 0 });
    expect(state.screen).toBe("library");

    await dispatchTerminalEvent(state, { type: "insert", text: "n", now: 1 });
    expect(state.library.inputMode).toBe("customName");
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "daily",
      now: 2,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 3 });
    expect(state.library.inputMode).toBe("customText");
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "alpha beta",
      now: 4,
    });
    await dispatchTerminalEvent(state, { type: "submit", now: 5 });

    expect(state.library.customTexts[0]?.name).toBe("daily");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("daily");

    await dispatchTerminalEvent(state, { type: "submit", now: 6 });
    expect(state.screen).toBe("test");
    expect(state.config.mode).toBe("custom");
    expect(state.engine.getState().target).toBe("alpha beta");

    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "alpha beta",
      now: 7,
    });
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, { type: "insert", text: "l", now: 8 });
    expect(state.screen).toBe("library");
    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 9 });
    expect(state.library.pendingDelete).toMatchObject({ type: "custom" });
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 10 });

    expect(state.library.customTexts).toHaveLength(0);
    expect(state.library.status).toContain("deleted daily");
    expect(state.config.mode).toBe("words");

    await dispatchTerminalEvent(state, { type: "cancel", now: 11 });
    expect(state.screen).toBe("result");
    await dispatchTerminalEvent(state, { type: "insert", text: "c", now: 12 });
    expect(state.screen).toBe("test");
    expect(state.engine.getState().target).not.toBe("alpha beta");
  });

  it("toggles quote favorites and starts favorite quote tests", async () => {
    const content = contentStore();
    const state = createAppState(
      {
        generated: {
          source: "quote",
          quoteId: 42,
          words: ["quoted"],
          targetText: "quoted",
        },
        config: { mode: "quote", mode2: 42, language: "english" },
      },
      defaultTuiConfig,
      {
        contentStore: content,
        resolveEngineOptions: async (config, context) =>
          libraryResolvedOptions(config, content, context.seed),
      },
    );

    await dispatchTerminalEvent(state, { type: "submit", now: 0 });
    await dispatchTerminalEvent(state, {
      type: "insert",
      text: "quoted",
      now: 1,
    });
    expect(state.screen).toBe("result");

    await dispatchTerminalEvent(state, { type: "insert", text: "f", now: 2 });
    expect(content.isFavoriteQuote("english", 42)).toBe(true);
    content.favoriteQuote("german", 7);
    expect(state.resultStatus).toContain("saved favorite english 42");
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("f unfavorite");

    await dispatchTerminalEvent(state, { type: "insert", text: "l", now: 3 });
    expect(state.screen).toBe("library");
    expect(state.library.favoriteQuotes[0]?.quoteId).toBe(7);
    await dispatchTerminalEvent(state, { type: "insert", text: "2", now: 4 });
    await dispatchTerminalEvent(state, { type: "insert", text: "j", now: 5 });
    await dispatchTerminalEvent(state, { type: "submit", now: 6 });

    expect(state.screen).toBe("test");
    expect(state.config.mode).toBe("quote");
    expect(state.config.quoteId).toBe(42);
    expect(state.engine.getState().target).toBe("quote-42");

    state.screen = "library";
    await dispatchTerminalEvent(state, { type: "insert", text: "k", now: 7 });
    await dispatchTerminalEvent(state, { type: "insert", text: "t", now: 8 });
    expect(state.screen).toBe("test");
    expect(state.config.favoriteQuotesOnly).toBe(true);
    expect(state.config.language).toBe("german");
    expect(state.engine.getState().target).toBe("quote-7");

    state.screen = "library";
    await dispatchTerminalEvent(state, { type: "insert", text: "d", now: 9 });
    await dispatchTerminalEvent(state, { type: "insert", text: "y", now: 10 });
    expect(content.isFavoriteQuote("german", 7)).toBe(false);
    expect(state.config.favoriteQuotesOnly).toBe(false);
  });
});

describe("TUI time rendering", () => {
  it("renders remaining time while running", () => {
    const engine = new TypingEngine({
      words: ["one", "two"],
      config: { mode: "time", mode2: 5 },
    });

    engine.insertText("one", 1_000);
    const snapshot = engine.getState();
    const rendered = renderSpike(snapshot, {
      columns: 40,
      color: false,
      now: 3_000,
    });

    expect(snapshot.status).toBe("running");
    expect(stripAnsi(rendered)).toContain("time 3s");
  });

  it("wraps words within narrow terminal columns", () => {
    const engine = new TypingEngine({
      words: ["alpha", "beta", "superlongword"],
      config: { mode: "words", mode2: 3 },
    });

    const rendered = stripAnsi(
      renderWords(engine.getState(), {
        columns: 8,
        color: false,
        maxWordRows: 6,
      }),
    );

    for (const line of rendered.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(8);
    }
  });

  it("keeps fullwidth text within tiny terminal columns", () => {
    const engine = new TypingEngine({
      words: ["界"],
      config: { mode: "words", mode2: 1 },
    });

    const rendered = stripAnsi(
      renderWords(engine.getState(), {
        columns: 1,
        color: false,
        maxWordRows: 1,
      }),
    );
    const fitted = fitScreenLines(["界界"], { columns: 3, color: false });

    for (const line of rendered.split("\n")) {
      expect(cellWidth(line)).toBeLessThanOrEqual(1);
    }
    for (const line of fitted) {
      expect(cellWidth(line)).toBeLessThanOrEqual(3);
    }
  });

  it("supports compact and terminal color modes", () => {
    const engine = new TypingEngine({
      words: ["one", "two"],
      config: { mode: "words", mode2: 2 },
    });
    const snapshot = engine.getState();

    expect(
      stripAnsi(
        renderSpike(snapshot, {
          columns: 40,
          rows: 8,
          color: false,
        }),
      ),
    ).not.toContain("Monkeytype TUI");
    expect(
      renderSpike(snapshot, {
        columns: 40,
        color: true,
        colorMode: "truecolor",
      }),
    ).toContain("[38;2;");
    expect(
      renderSpike(snapshot, {
        columns: 40,
        color: true,
        colorMode: "256",
      }),
    ).toContain("[38;5;");
    expect(
      renderSpike(snapshot, {
        columns: 40,
        color: true,
        colorMode: "none",
      }),
    ).not.toContain("[38;");
  });

  it("keeps typing errors visible without color or inverse SGR", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });
    engine.insertText("ax", 1_000);

    const rendered = renderSpike(engine.getState(), {
      columns: 40,
      color: false,
      colorMode: "none",
    });
    const plain = stripAnsi(rendered);

    expect(plain).toContain("a!b^c");
    expect(plain).toContain("errors 1");
    expect(rendered).not.toContain("\u001b[7m");
    expect(rendered).not.toContain("[38;");
    expect(rendered).not.toContain("[48;");
  });

  it("shows the next target glyph with a caret in idle no-color mode", () => {
    const engine = new TypingEngine({
      words: ["abc"],
      config: { mode: "words", mode2: 1 },
    });

    const rendered = renderSpike(engine.getState(), {
      columns: 40,
      color: false,
      colorMode: "none",
    });

    expect(stripAnsi(rendered)).toContain("^abc");
    expect(rendered).not.toContain("\u001b[7m");
  });

  it("wraps result summaries within narrow terminal columns", () => {
    const engine = new TypingEngine({
      words: ["one", "two", "three"],
      config: { mode: "words", mode2: 3, language: "chinese_simplified" },
    });
    engine.insertText("one two three", 30_000);

    const rendered = stripAnsi(
      renderSpike(engine.getState(), {
        columns: 20,
        color: false,
      }),
    );

    for (const line of rendered.split("\n")) {
      expect(line.length).toBeLessThanOrEqual(20);
    }
  });

  it("renders settings, help and command palette screens", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
    );

    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Dashboard");
    expect(
      stripAnsi(
        renderMenuScreen(
          { ...defaultTuiConfig, mode: "custom", customText: "abc def" },
          { columns: 80, color: false },
        ),
      ),
    ).toContain("current  custom 2  english");
    expect(
      stripAnsi(
        renderApp(
          createAppState(resolvedOptions("quote", 12, 3), {
            ...defaultTuiConfig,
            mode: "quote",
            quoteId: 12,
          }),
          { columns: 80, rows: 24, color: false },
        ),
      ),
    ).toContain("current  quote 12  english");

    await dispatchTerminalEvent(state, { type: "insert", text: "s", now: 0 });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Stats");
    await dispatchTerminalEvent(state, { type: "submit", now: 500 });

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    const settings = stripAnsi(renderApp(state, { columns: 80, color: false }));
    expect(settings).toContain("Settings");
    expect(settings).toContain("[1 test]");

    await dispatchTerminalEvent(state, { type: "openHelp", now: 1_000 });
    const help = stripAnsi(
      renderApp(state, { columns: 80, rows: 24, color: false }),
    );
    expect(help).toContain("terminal notes");
    expect(help).toContain(
      "history: / filter, o or c          export filtered history",
    );
    expect(help).toContain("sessions: n/f/x           new/free/end session");
    expect(help).toContain("a               stats chart mode");
    expect(help).not.toContain("... more");

    await dispatchTerminalEvent(state, {
      type: "openCommandPalette",
      now: 2_000,
    });
    expect(
      stripAnsi(renderApp(state, { columns: 80, color: false })),
    ).toContain("Command Palette");
  });

  it("clips overlay screens to small terminal height", async () => {
    const state = createAppState(
      {
        words: ["one"],
        config: { mode: "words", mode2: 1 },
      },
      defaultTuiConfig,
    );

    await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
    const rendered = stripAnsi(
      renderApp(state, { columns: 30, rows: 8, color: false }),
    );

    expect(rendered.split("\n")).toHaveLength(8);
    expect(rendered).toContain("esc back");
  });

  it("keeps primary screens readable at 40, 80 and 120 columns", async () => {
    const makeState = (): ReturnType<typeof createAppState> => {
      const saved = [
        savedResult("result-a", 70, ["Daily"]),
        savedResult("result-b", 82, ["Focus"]),
      ];
      const store: TuiHistoryStore = {
        ...historyStore(saved),
        getReplayEvents: () => [
          { type: "inputAccepted", at: 0, text: "a", correct: true },
        ],
      };
      const content = contentStore();
      content.saveCustomText({ name: "daily", text: "alpha beta" });
      content.favoriteQuote("english", 42);
      return createAppState(
        {
          words: ["abc"],
          config: { mode: "words", mode2: 1 },
        },
        defaultTuiConfig,
        {
          loadStats: () => manyResultsStatsSnapshot(),
          historyStore: store,
          tagStore: tagStore(saved, [
            tagSummary("Daily", 2),
            tagSummary("Focus", 1),
          ]),
          contentStore: content,
          sessionStore: sessionStore(),
        },
      );
    };

    const screens: {
      name: string;
      visible: string;
      setup: (state: ReturnType<typeof createAppState>) => Promise<void>;
    }[] = [
      { name: "dashboard", visible: "q quit", setup: async () => undefined },
      {
        name: "stats",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "s",
            now: 0,
          });
        },
      },
      {
        name: "history",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "h",
            now: 0,
          });
        },
      },
      {
        name: "result",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, { type: "submit", now: 0 });
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "abc",
            now: 1,
          });
        },
      },
      {
        name: "settings",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, { type: "openSettings", now: 0 });
        },
      },
      {
        name: "library",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "l",
            now: 0,
          });
        },
      },
      {
        name: "tags",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "#",
            now: 0,
          });
        },
      },
      {
        name: "sessions",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "p",
            now: 0,
          });
        },
      },
      {
        name: "replay",
        visible: "q quit",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "h",
            now: 0,
          });
          await dispatchTerminalEvent(state, { type: "submit", now: 1 });
          await dispatchTerminalEvent(state, {
            type: "insert",
            text: "v",
            now: 2,
          });
        },
      },
      {
        name: "command palette",
        visible: "j/k move",
        setup: async (state) => {
          await dispatchTerminalEvent(state, {
            type: "openCommandPalette",
            now: 0,
          });
        },
      },
    ];

    for (const columns of [40, 80, 120]) {
      const rows = columns === 120 ? 40 : 24;
      for (const screen of screens) {
        const state = makeState();
        await screen.setup(state);
        const rendered = renderApp(state, {
          columns,
          rows,
          color: false,
          colorMode: "none",
        });
        assertTerminalFrame(rendered, columns, rows, screen.name);
        expect(stripAnsi(rendered), screen.name).toContain(screen.visible);
      }
    }
  });
});

function resolvedOptions(
  mode: TuiConfig["mode"],
  seed: number,
  words: number,
): TypingEngineOptions {
  if (mode === "quote") {
    return {
      generated: {
        source: "quote",
        quoteId: seed,
        words: [`quote-${seed}`],
        targetText: `quote-${seed}`,
      },
      config: { mode: "quote", mode2: seed, language: "english" },
    };
  }
  if (mode === "time") {
    return {
      words: [`time-${seed}`, "alpha", "beta", "gamma"],
      config: { mode: "time", mode2: 30, language: "english" },
    };
  }
  return {
    words: [`words-${seed}`, "alpha", "beta"].slice(0, words),
    config: { mode: "words", mode2: words, language: "english" },
  };
}

async function libraryResolvedOptions(
  config: TuiConfig,
  content: TuiContentStore,
  seed = 1,
): Promise<TypingEngineOptions> {
  if (config.mode === "custom") {
    const text =
      config.customTextName === null
        ? config.customText
        : content.getCustomText(config.customTextName)?.text;
    if (text === null || text === undefined || text.trim().length === 0) {
      throw new Error("Custom text not found");
    }
    return {
      generated: {
        source: "custom",
        words: wordsFromText(text),
        targetText: text,
      },
      config: {
        mode: "custom",
        mode2: wordsFromText(text).length,
        language: config.language,
      },
    };
  }
  if (config.mode === "quote") {
    const favoriteQuotes =
      config.favoriteQuotesOnly && config.quoteId === null
        ? await content.listFavoriteQuotes(config.language)
        : [];
    const quoteId =
      config.quoteId ??
      favoriteQuotes[Math.abs(seed) % favoriteQuotes.length]?.quoteId;
    if (quoteId === undefined) throw new Error("No favorite quotes");
    return {
      generated: {
        source: "quote",
        quoteId,
        words: [`quote-${quoteId}`],
        targetText: `quote-${quoteId}`,
      },
      config: { mode: "quote", mode2: quoteId, language: config.language },
    };
  }
  return resolvedOptions(config.mode, seed, config.words);
}

function contentStore(): TuiContentStore {
  const customTexts: SavedCustomText[] = [];
  const favoriteQuotes: FavoriteQuote[] = [];
  let nextId = 1;
  let tick = 1;
  const now = (): string =>
    `2026-06-23T00:00:${String(tick++).padStart(2, "0")}.000Z`;
  return {
    listCustomTexts: () => customTexts,
    saveCustomText: (input) => {
      const name = input.name.trim();
      const text = input.text.trim();
      if (name.length === 0) throw new Error("custom text name is required");
      if (text.length === 0) throw new Error("custom text is required");
      const existing = customTexts.find((item) => item.name === name);
      if (existing !== undefined) {
        existing.text = text;
        existing.updatedAt = now();
        return existing;
      }
      const saved: SavedCustomText = {
        id: `custom-${nextId++}`,
        name,
        text,
        createdAt: now(),
        updatedAt: now(),
      };
      customTexts.unshift(saved);
      return saved;
    },
    getCustomText: (idOrName) =>
      customTexts.find(
        (item) => item.id === idOrName || item.name === idOrName,
      ) ?? null,
    deleteCustomText: (idOrName) => {
      const index = customTexts.findIndex(
        (item) => item.id === idOrName || item.name === idOrName,
      );
      if (index === -1) return false;
      customTexts.splice(index, 1);
      return true;
    },
    listFavoriteQuotes: async (language) =>
      favoriteQuotes
        .filter((favorite) =>
          language === undefined ? true : favorite.language === language,
        )
        .map(
          (favorite): TuiFavoriteQuoteSummary => ({
            ...favorite,
            source: "test",
            length: `quote-${favorite.quoteId}`.length,
            preview: `quote-${favorite.quoteId}`,
            missing: false,
          }),
        ),
    favoriteQuote: (language, quoteId) => {
      const existing = favoriteQuotes.find(
        (favorite) =>
          favorite.language === language && favorite.quoteId === quoteId,
      );
      if (existing !== undefined) return existing;
      const favorite = { language, quoteId, createdAt: now() };
      favoriteQuotes.unshift(favorite);
      return favorite;
    },
    unfavoriteQuote: (language, quoteId) => {
      const index = favoriteQuotes.findIndex(
        (favorite) =>
          favorite.language === language && favorite.quoteId === quoteId,
      );
      if (index !== -1) favoriteQuotes.splice(index, 1);
    },
    isFavoriteQuote: (language, quoteId) =>
      favoriteQuotes.some(
        (favorite) =>
          favorite.language === language && favorite.quoteId === quoteId,
      ),
  };
}

function wordsFromText(text: string): string[] {
  return text.trim().split(/\s+/u).filter(Boolean);
}

function assertTerminalFrame(
  rendered: string,
  columns: number,
  rows: number,
  name: string,
): void {
  const plainLines = stripAnsi(rendered).split("\n");
  expect(plainLines.length, name).toBeLessThanOrEqual(rows);
  for (const line of plainLines) {
    expect(cellWidth(line), `${name}: ${line}`).toBeLessThanOrEqual(columns);
  }
  expect(rendered, name).not.toContain("\u001b[7m");
  expect(rendered, name).not.toContain("[38;");
  expect(rendered, name).not.toContain("[48;");
}

function statsSnapshot(totalTests: number): TuiStatsSnapshot {
  return {
    local: {
      totalTests,
      totalSeconds: 90,
      averageWpm: 65,
      averageRawWpm: 67,
      bestWpm: 70,
      totalXp: 120,
      activeDays: 2,
      currentStreak: 1,
      bestStreak: 2,
      lastActivityDay: "2026-06-23",
    },
    aggregate: {
      count: totalTests,
      averageWpm: 65,
      medianWpm: 65,
      p95Wpm: 70,
      bestWpm: 70,
      averageRawWpm: 67,
      averageAccuracy: 98,
      medianAccuracy: 98,
      averageConsistency: 90,
      totalSeconds: 90,
      totalChars: 406,
    },
    recentResults: [
      {
        id: "recent-1",
        createdAt: "2026-06-23T00:00:00.000Z",
        result: result(),
        isPb: true,
        terminal: null,
        terminalColumns: null,
        terminalRows: null,
        tags: [],
        xp: 40,
      },
    ],
    historyResults: [
      {
        id: "recent-1",
        createdAt: "2026-06-23T00:00:00.000Z",
        result: result(),
        isPb: true,
        terminal: null,
        terminalColumns: null,
        terminalRows: null,
        tags: ["daily"],
        xp: 40,
      },
    ],
    personalBests: [
      {
        pbKey: "words:50:english:no-p:no-n:normal:sighted:strict:off:no-funbox",
        resultId: "recent-1",
        wpm: 70,
        accuracy: 98,
        createdAt: "2026-06-23T00:00:00.000Z",
      },
    ],
    activityDays: [
      {
        day: "2026-06-23",
        testCount: 2,
        seconds: 90,
        xp: 120,
      },
    ],
    weakWords: [{ word: "weak", misses: 2 }],
    wpmHistory: [
      {
        resultId: "recent-2",
        createdAt: "2026-06-22T00:00:00.000Z",
        wpm: 60,
        rawWpm: 62,
      },
      {
        resultId: "recent-1",
        createdAt: "2026-06-23T00:00:00.000Z",
        wpm: 70,
        rawWpm: 72,
      },
    ],
    wpmDistribution: [
      { label: "60-69", min: 60, max: 70, count: 1 },
      { label: "70-79", min: 70, max: 80, count: 1 },
    ],
    tagSummaries: [tagSummary("daily", 1)],
    storagePath: "/tmp/monkeytype-tui.sqlite",
  };
}

function emptyStatsSnapshot(): TuiStatsSnapshot {
  const snapshot = statsSnapshot(0);
  return {
    ...snapshot,
    local: {
      ...snapshot.local,
      totalTests: 0,
      totalSeconds: 0,
      averageWpm: 0,
      averageRawWpm: 0,
      bestWpm: 0,
      totalXp: 0,
      activeDays: 0,
      currentStreak: 0,
      bestStreak: 0,
      lastActivityDay: null,
    },
    recentResults: [],
    historyResults: [],
    personalBests: [],
    activityDays: [],
    weakWords: [],
    wpmHistory: [],
    wpmDistribution: [],
    tagSummaries: [],
  };
}

function manyResultsStatsSnapshot(): TuiStatsSnapshot {
  const snapshot = statsSnapshot(6);
  const first = snapshot
    .recentResults[0] as TuiStatsSnapshot["recentResults"][0];
  const recentResults = Array.from({ length: 6 }, (_, index) => ({
    ...first,
    id: `recent-${index}`,
    createdAt: `2026-06-23T00:0${index}:00.000Z`,
    result: {
      ...result(),
      wpm: 60 + index,
      rawWpm: 62 + index,
    },
    tags: index % 2 === 0 ? ["daily"] : [],
  }));
  return {
    ...snapshot,
    recentResults,
    historyResults: recentResults,
  };
}

function historyStore(results: SavedResult[]): TuiHistoryStore {
  return {
    search: () => ({ results, totalCount: results.length }),
    getResult: (id) => results.find((saved) => saved.id === id) ?? null,
    deleteResult: (id) => {
      const index = results.findIndex((saved) => saved.id === id);
      if (index === -1) return false;
      results.splice(index, 1);
      return true;
    },
    exportResult: async (id) => ({
      ok: true,
      path: `/tmp/${id}.json`,
      bytes: 1,
    }),
  };
}

function tagStore(
  results: SavedResult[],
  summaries: TagSummary[],
): TuiTagStore {
  return {
    listSummaries: () => summaries,
    getResult: (id) => results.find((saved) => saved.id === id) ?? null,
    setResultTags: (id, tags) => {
      const target = results.find((saved) => saved.id === id);
      if (target !== undefined) target.tags = tags;
      return tags;
    },
    renameTag: (oldName, newName) => {
      for (const summary of summaries) {
        if (summary.name === oldName) summary.name = newName;
      }
    },
    deleteTag: (name) => {
      const index = summaries.findIndex((summary) => summary.name === name);
      if (index !== -1) summaries.splice(index, 1);
    },
  };
}

function sessionStore(): TuiSessionStore & { completed: string[] } {
  const sessions: SavedSession[] = [];
  const completed: string[] = [];
  return {
    completed,
    getActive: () =>
      sessions.find((session) => session.completedAt === null) ?? null,
    list: () => sessions,
    create: (input) => {
      const session: SavedSession = {
        id: `session-${sessions.length + 1}`,
        name: input.name ?? null,
        createdAt: "2026-06-23T00:00:00.000Z",
        completedAt: null,
        plannedTests: input.plannedTests ?? null,
        plannedSeconds: input.plannedSeconds ?? null,
        mode: input.mode ?? "free",
        tags: input.tags ?? [],
      };
      sessions.unshift(session);
      return session;
    },
    complete: (id) => {
      const session = sessions.find((item) => item.id === id);
      if (session === undefined) return null;
      session.completedAt = "2026-06-23T00:01:00.000Z";
      completed.push(id);
      return session;
    },
    getSummary: (id) => {
      const session = sessions.find((item) => item.id === id);
      if (session === undefined) return null;
      return sessionSummary(session);
    },
  };
}

function sessionSummary(session: SavedSession): SessionSummary {
  return {
    session,
    resultCount: session.completedAt === null ? 0 : 1,
    totalSeconds: session.completedAt === null ? 0 : 30,
    averageWpm: session.completedAt === null ? 0 : 70,
    bestWpm: session.completedAt === null ? 0 : 70,
    averageAccuracy: session.completedAt === null ? 0 : 98,
    lastResultAt:
      session.completedAt === null ? null : "2026-06-23T00:00:30.000Z",
    wpmHistory:
      session.completedAt === null
        ? []
        : [
            {
              resultId: "result-1",
              createdAt: "2026-06-23T00:00:30.000Z",
              wpm: 70,
              rawWpm: 72,
            },
          ],
  };
}

function tagSummary(name: string, resultCount: number): TagSummary {
  return {
    name,
    resultCount,
    averageWpm: 70,
    bestWpm: 80,
    averageAccuracy: 98,
    lastUsedAt: "2026-06-23T00:00:00.000Z",
  };
}

function savedResult(id: string, wpm: number, tags: string[]): SavedResult {
  return {
    id,
    createdAt: "2026-06-23T00:00:00.000Z",
    result: {
      ...result(),
      wpm,
      rawWpm: wpm + 2,
    },
    isPb: wpm >= 80,
    terminal: "xterm",
    terminalColumns: 80,
    terminalRows: 24,
    tags,
    xp: Math.round(wpm),
  };
}

function result(): TypingResult {
  return {
    wpm: 70,
    rawWpm: 72,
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
      wpm: [70],
      raw: [72],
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
  };
}
