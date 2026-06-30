import type { SavedResult } from "@monkeytype/local-user-data";
import type { TypingResult } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import { defaultTuiConfig } from "../config.js";
import { renderStatsScreen } from "../screens/stats.js";
import { stripAnsi } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import type { TuiStatsSnapshot, TuiStatsTab } from "../state/app-state.js";

const TABS: readonly TuiStatsTab[] = [
  "overview",
  "trends",
  "distribution",
  "accuracy",
  "weak",
  "calendar",
  "compare",
];

describe("TUI stats screen", () => {
  it("renders all rich stats tabs with data", () => {
    for (const tab of TABS) {
      const rendered = stripAnsi(
        renderStatsScreen(
          snapshot(),
          null,
          "both",
          tab,
          defaultTuiConfig,
          null,
          {
            columns: 96,
            color: false,
          },
        ),
      );

      expect(rendered).toContain("Stats");
      expect(rendered).toContain(`[${tabLabel(tab)}]`);
    }

    expect(renderedTab("overview")).toContain("all time");
    expect(renderedTab("trends")).toContain("trend summary");
    expect(renderedTab("distribution")).toContain("wpm histogram");
    expect(renderedTab("accuracy")).toContain("error rate");
    expect(renderedTab("accuracy")).toContain("by options");
    expect(renderedTab("weak")).toContain("weak words");
    expect(renderedTab("calendar")).toContain("recent days");
    expect(renderedTab("compare")).toContain("#daily");
  });

  it("renders empty rich stats tabs without crashing", () => {
    for (const tab of TABS) {
      const rendered = stripAnsi(
        renderStatsScreen(
          emptySnapshot(),
          null,
          "both",
          tab,
          defaultTuiConfig,
          null,
          {
            columns: 72,
            color: false,
          },
        ),
      );

      expect(rendered).toContain("Stats");
      expect(rendered).toContain("none yet");
    }
  });

  it("fits narrow stats output", () => {
    for (const tab of TABS) {
      const lines = stripAnsi(
        renderStatsScreen(
          snapshot(),
          null,
          "both",
          tab,
          defaultTuiConfig,
          null,
          {
            columns: 30,
            rows: 60,
            color: false,
          },
        ),
      ).split("\n");

      expect(lines.every((line) => cellWidth(line) <= 30)).toBe(true);
    }
  });

  it("keeps the active late tab visible when the tab strip narrows", () => {
    for (const columns of [80, 30]) {
      const rendered = stripAnsi(
        renderStatsScreen(
          snapshot(),
          null,
          "both",
          "compare",
          defaultTuiConfig,
          "exported stats /tmp/stats.json 10 bytes",
          {
            columns,
            color: false,
          },
        ),
      );

      expect(rendered).toContain("[7 compare]");
      expect(rendered).toContain("exported stats");
      if (columns >= 80) expect(rendered).toContain("e export");
    }
  });

  it("keeps export status visible in a normal terminal height", () => {
    const rendered = stripAnsi(
      renderStatsScreen(
        snapshot(),
        null,
        "both",
        "overview",
        defaultTuiConfig,
        "exported stats /tmp/stats.json 10 bytes",
        {
          columns: 80,
          rows: 24,
          color: false,
        },
      ),
    );

    expect(rendered).toContain("exported stats /tmp/stats.json");
  });
});

function renderedTab(tab: TuiStatsTab): string {
  return stripAnsi(
    renderStatsScreen(snapshot(), null, "both", tab, defaultTuiConfig, null, {
      columns: 96,
      color: false,
    }),
  );
}

function snapshot(): TuiStatsSnapshot {
  const results = [
    savedResult("a", 70, 98, ["daily"]),
    savedResult("b", 80, 96, ["speed"]),
    savedResult("c", 60, 92, []),
  ];
  return {
    local: {
      totalTests: 3,
      totalSeconds: 90,
      averageWpm: 70,
      averageRawWpm: 72,
      bestWpm: 80,
      totalXp: 90,
      activeDays: 2,
      currentStreak: 2,
      bestStreak: 3,
      lastActivityDay: "2026-06-30",
    },
    aggregate: {
      count: 3,
      averageWpm: 70,
      medianWpm: 70,
      p95Wpm: 79,
      bestWpm: 80,
      averageRawWpm: 72,
      averageAccuracy: 95.33,
      medianAccuracy: 96,
      averageConsistency: 90,
      totalSeconds: 90,
      totalChars: 300,
    },
    recentResults: results,
    historyResults: results,
    personalBests: [
      {
        pbKey: "words:50:english:no-p:no-n:normal:sighted:strict:off:no-funbox",
        resultId: "b",
        wpm: 80,
        accuracy: 96,
        createdAt: "2026-06-30T00:00:00.000Z",
      },
    ],
    activityDays: [
      { day: "2026-06-30", testCount: 2, seconds: 60, xp: 60 },
      { day: "2026-06-29", testCount: 1, seconds: 30, xp: 30 },
    ],
    weakWords: [{ word: "alpha", misses: 3 }],
    wpmHistory: [
      {
        resultId: "a",
        createdAt: "2026-06-28T00:00:00.000Z",
        wpm: 70,
        rawWpm: 72,
      },
      {
        resultId: "b",
        createdAt: "2026-06-29T00:00:00.000Z",
        wpm: 80,
        rawWpm: 82,
      },
      {
        resultId: "c",
        createdAt: "2026-06-30T00:00:00.000Z",
        wpm: 60,
        rawWpm: 62,
      },
    ],
    wpmDistribution: [
      { label: "60-69", min: 60, max: 70, count: 1 },
      { label: "70-79", min: 70, max: 80, count: 1 },
      { label: "80-89", min: 80, max: 90, count: 1 },
    ],
    tagSummaries: [
      {
        name: "daily",
        resultCount: 1,
        averageWpm: 70,
        bestWpm: 70,
        averageAccuracy: 98,
        lastUsedAt: "2026-06-28T00:00:00.000Z",
      },
    ],
    storagePath: "/tmp/monkeytype-tui.sqlite",
  };
}

function emptySnapshot(): TuiStatsSnapshot {
  return {
    ...snapshot(),
    local: {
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
    aggregate: {
      count: 0,
      averageWpm: 0,
      medianWpm: 0,
      p95Wpm: 0,
      bestWpm: 0,
      averageRawWpm: 0,
      averageAccuracy: 0,
      medianAccuracy: 0,
      averageConsistency: 0,
      totalSeconds: 0,
      totalChars: 0,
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

function savedResult(
  id: string,
  wpm: number,
  accuracy: number,
  tags: string[],
): SavedResult {
  return {
    id,
    createdAt: `2026-06-2${id.charCodeAt(0) - 96}T00:00:00.000Z`,
    result: {
      ...typingResult(),
      wpm,
      rawWpm: wpm + 2,
      accuracy,
    },
    isPb: id === "b",
    terminal: null,
    terminalColumns: null,
    terminalRows: null,
    tags,
    xp: 30,
  };
}

function typingResult(): TypingResult {
  return {
    wpm: 70,
    rawWpm: 72,
    accuracy: 98,
    consistency: 90,
    keyConsistency: null,
    durationSeconds: 30,
    charStats: {
      correct: 100,
      incorrect: 2,
      extra: 1,
      missed: 0,
    },
    charTotal: 103,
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

function tabLabel(tab: TuiStatsTab): string {
  const index = TABS.indexOf(tab) + 1;
  if (tab === "weak") return `${index} weak spots`;
  return `${index} ${tab}`;
}
