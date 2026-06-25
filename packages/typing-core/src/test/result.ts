import type { TypingResult } from "./result-types.js";
import {
  buildChartData,
  calculateAccuracy,
  calculateCharBreakdown,
  calculateWpm,
  roundTo2,
} from "../events/stats.js";
import type { CharStats } from "../events/stat-types.js";
import type { EventLog } from "../events/types.js";

export function buildResult(input: {
  config: TypingResultConfig;
  targetText: string;
  inputText: string;
  eventLog: EventLog;
  startedAt: number;
  endedAt: number;
  bailedOut?: boolean;
  invalidReason?: string | null;
}): TypingResult {
  const durationSeconds = Math.max((input.endedAt - input.startedAt) / 1000, 0);
  const charBreakdown = calculateCharBreakdown(
    input.targetText,
    input.inputText,
    input.config.mode === "time",
  );
  const charStats: CharStats = {
    correct: charBreakdown.correct,
    incorrect: charBreakdown.incorrect,
    extra: charBreakdown.extra,
    missed: charBreakdown.missed,
  };
  const rawCount =
    charBreakdown.allCorrect + charBreakdown.incorrect + charBreakdown.extra;
  const invalidReason =
    input.invalidReason ??
    (rawCount > 0 && durationSeconds < 1 ? "tooShort" : null);
  const chartData = buildChartData({
    log: input.eventLog,
    startedAt: input.startedAt,
    endedAt: input.endedAt,
    targetText: input.targetText,
  });

  return {
    wpm: calculateWpm(charStats.correct, durationSeconds),
    rawWpm: calculateWpm(rawCount, durationSeconds),
    accuracy: calculateAccuracy(input.eventLog, true),
    consistency: consistencyFromChart(chartData.wpm),
    keyConsistency: null,
    durationSeconds: roundTo2(durationSeconds),
    charStats,
    charTotal: charBreakdown.allCorrect + charStats.incorrect + charStats.extra,
    chartData,
    mode: input.config.mode,
    mode2: input.config.mode2,
    language: input.config.language,
    punctuation: input.config.punctuation,
    numbers: input.config.numbers,
    difficulty: input.config.difficulty,
    blindMode: input.config.blindMode,
    lazyMode: input.config.lazyMode,
    funboxes: [...input.config.funboxes],
    stopOnError: input.config.stopOnError,
    bailedOut: input.bailedOut ?? false,
    invalidReason,
  };
}

type TypingResultConfig = Pick<
  TypingResult,
  | "mode"
  | "mode2"
  | "language"
  | "punctuation"
  | "numbers"
  | "difficulty"
  | "blindMode"
  | "lazyMode"
  | "funboxes"
  | "stopOnError"
>;

function consistencyFromChart(wpm: number[]): number {
  if (wpm.length <= 1) return 100;
  const mean = wpm.reduce((total, value) => total + value, 0) / wpm.length;
  if (mean === 0) return 0;
  const variance =
    wpm.reduce((total, value) => total + Math.pow(value - mean, 2), 0) /
    wpm.length;
  return roundTo2(Math.max(0, 100 - (Math.sqrt(variance) / mean) * 100));
}
