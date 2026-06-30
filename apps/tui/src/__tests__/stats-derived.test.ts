import type { ActivityDay, SavedResult } from "@monkeytype/local-user-data";
import type { TypingResult } from "@monkeytype/typing-core";
import { describe, expect, it } from "vitest";
import {
  buildAccuracySummary,
  buildCalendarPoints,
  buildDistributionSummary,
  buildTrendSummary,
  groupResults,
  histogram,
  languageGroups,
  linearRegressionSlope,
  median,
  movingAverage,
  percentile,
  rollingWindowSummary,
  tagGroups,
  volatility,
} from "../stats/derived.js";

describe("TUI derived stats", () => {
  it("calculates medians, percentiles and moving averages", () => {
    expect(median([90, 10, 50])).toBe(50);
    expect(median([10, 20, 30, 40])).toBe(25);
    expect(percentile([10, 20, 30, 40], 0.75)).toBe(32.5);
    expect(percentile([], 0.95)).toBe(0);
    expect(movingAverage([10, 20, 40, 80], 2)).toEqual([10, 15, 30, 60]);
  });

  it("calculates trend slope, volatility and rolling windows", () => {
    expect(linearRegressionSlope([10, 20, 30])).toBe(10);
    expect(linearRegressionSlope([30])).toBe(0);
    expect(volatility([10, 20, 30])).toBeCloseTo(8.165, 3);
    expect(rollingWindowSummary([10, 20, 30, 40], 2)).toEqual({
      windowSize: 2,
      currentAverage: 35,
      previousAverage: 15,
      change: 20,
    });

    expect(
      buildTrendSummary([
        {
          resultId: "1",
          createdAt: "2026-06-01T00:00:00.000Z",
          wpm: 10,
          rawWpm: 12,
        },
        {
          resultId: "2",
          createdAt: "2026-06-02T00:00:00.000Z",
          wpm: 20,
          rawWpm: 22,
        },
        {
          resultId: "3",
          createdAt: "2026-06-03T00:00:00.000Z",
          wpm: 30,
          rawWpm: 32,
        },
      ]).slope,
    ).toBe(10);
  });

  it("builds histograms and distribution summaries", () => {
    expect(histogram([5, 10, 14, 22], 10)).toEqual([
      { label: "0-9", min: 0, max: 10, count: 1 },
      { label: "10-19", min: 10, max: 20, count: 2 },
      { label: "20-29", min: 20, max: 30, count: 1 },
    ]);

    const summary = buildDistributionSummary([
      savedResult("a", 70, 98, []),
      savedResult("b", 50, 95, []),
      savedResult("c", 90, 99, []),
    ]);

    expect(summary.wpm.median).toBe(70);
    expect(summary.best.map((saved) => saved.id)).toEqual(["c", "a", "b"]);
    expect(summary.worst.map((saved) => saved.id)).toEqual(["b", "a", "c"]);
  });

  it("summarizes accuracy and comparison groups", () => {
    const results = [
      savedResult("a", 70, 98, ["daily"], { language: "english" }),
      savedResult("b", 50, 90, [], { language: "english_1k" }),
      savedResult("c", 90, 99, ["daily"], { language: "english" }),
    ];

    const accuracy = buildAccuracySummary(results);
    expect(accuracy.averageAccuracy).toBeCloseTo(95.667, 3);
    expect(accuracy.rawSpread).toBe(2);
    expect(accuracy.errorRate).toBeGreaterThan(0);
    expect(languageGroups(results).map((group) => group.label)).toEqual([
      "english",
      "english_1k",
    ]);
    expect(tagGroups(results).map((group) => group.label)).toEqual([
      "daily",
      "untagged",
    ]);
    expect(
      groupResults(
        results,
        (saved) => `${saved.result.mode} ${saved.result.mode2}`,
      )[0],
    ).toMatchObject({ label: "words 50", count: 3, bestWpm: 90 });
  });

  it("builds calendar points from sparse activity", () => {
    const activity: ActivityDay[] = [
      { day: "2026-06-30", testCount: 4, seconds: 120, xp: 40 },
      { day: "2026-06-28", testCount: 1, seconds: 30, xp: 10 },
    ];

    expect(buildCalendarPoints(activity, 4)).toEqual([
      { day: "2026-06-27", value: 0 },
      { day: "2026-06-28", value: 1 },
      { day: "2026-06-29", value: 0 },
      { day: "2026-06-30", value: 4 },
    ]);
    expect(buildCalendarPoints(activity, 4, "2026-07-02")).toEqual([
      { day: "2026-06-29", value: 0 },
      { day: "2026-06-30", value: 4 },
      { day: "2026-07-01", value: 0 },
      { day: "2026-07-02", value: 0 },
    ]);
  });
});

function savedResult(
  id: string,
  wpm: number,
  accuracy: number,
  tags: string[],
  overrides: Partial<TypingResult> = {},
): SavedResult {
  return {
    id,
    createdAt: `2026-06-2${id.length}T00:00:00.000Z`,
    result: {
      ...typingResult(),
      ...overrides,
      wpm,
      rawWpm: wpm + 2,
      accuracy,
      charStats: {
        correct: 100,
        incorrect: Math.round(100 - accuracy),
        extra: 1,
        missed: 1,
      },
    },
    isPb: false,
    terminal: null,
    terminalColumns: null,
    terminalRows: null,
    tags,
    xp: 10,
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
      incorrect: 1,
      extra: 0,
      missed: 0,
    },
    charTotal: 101,
    chartData: {
      wpm: [70],
      raw: [72],
      errors: [1],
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
