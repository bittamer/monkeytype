import type { TypingResult } from "@monkeytype/typing-core";
import type { WpmHistoryPoint } from "@monkeytype/local-user-data";
import type { TuiConfig } from "../config.js";
import { colorize } from "../spike/ansi.js";
import type {
  TuiStatsChartMode,
  TuiStatsSnapshot,
} from "../state/app-state.js";
import { renderScreen } from "./layout.js";
import {
  downsampleSeries,
  renderSparkline,
  seriesStats,
} from "./result-chart.js";
import type { RenderOptions } from "./types.js";

const WPM_AVERAGE_WINDOW = 5;

export function renderStatsScreen(
  stats: TuiStatsSnapshot | null,
  result: TypingResult | null,
  chartMode: TuiStatsChartMode,
  config: TuiConfig,
  options: RenderOptions,
): string {
  const lines = [colorize("Monkeytype TUI", "main", options), "Stats", ""];

  if (stats === null) {
    lines.push(
      "Persistent stats unavailable.",
      "",
      `current  ${config.mode} ${currentLimit(config)}  ${config.language}`,
    );
  } else {
    lines.push(
      "all time",
      `  tests ${stats.local.totalTests}  time ${formatDuration(stats.local.totalSeconds)}  xp ${stats.local.totalXp}`,
      `  wpm ${stats.local.averageWpm.toFixed(2)}  raw ${stats.local.averageRawWpm.toFixed(2)}  best ${stats.local.bestWpm.toFixed(2)}`,
      `  active days ${stats.local.activeDays}  streak ${stats.local.currentStreak}  best ${stats.local.bestStreak}`,
      `  last active ${stats.local.lastActivityDay ?? "none"}`,
      storageLine(stats.storagePath, options),
      "",
      "wpm trend",
      ...renderWpmTrend(stats.wpmHistory, chartMode, options),
      "",
      "personal bests",
      ...listOrNone(
        stats.personalBests.slice(0, 3),
        (best) =>
          `  ${compactPbKey(best.pbKey)}  ${best.wpm.toFixed(2)} wpm  ${best.accuracy.toFixed(2)}%`,
      ),
      "",
      "recent results",
      ...listOrNone(stats.recentResults.slice(0, 4), (saved) => {
        const test = saved.result;
        return `  ${dateOnly(saved.createdAt)}  ${test.mode} ${test.mode2}  ${test.wpm.toFixed(2)} wpm  ${test.accuracy.toFixed(2)}%${saved.isPb ? " PB" : ""}`;
      }),
      "",
      "activity",
      ...listOrNone(
        stats.activityDays.slice(0, 3),
        (day) =>
          `  ${day.day}  ${day.testCount} tests  ${formatDuration(day.seconds)}  ${day.xp} xp`,
      ),
      "",
      "weak words",
      `  ${weakWords(stats.weakWords)}`,
    );
  }

  if (result !== null) {
    lines.push("", "last result", ...renderLastResult(result));
  }

  lines.push("", "a chart  c continue  t test  m menu  enter/esc back  q quit");

  return renderScreen(lines, options);
}

function renderLastResult(result: TypingResult): string[] {
  if (result.bailedOut || result.invalidReason !== null) {
    return [
      `  invalid ${result.invalidReason ?? "bailedOut"}`,
      `  duration ${result.durationSeconds.toFixed(2)}s`,
      `  chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
      `  mode ${result.mode} ${result.mode2}  ${result.language}`,
    ];
  }

  return [
    `  wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
    `  consistency ${result.consistency.toFixed(2)}%  duration ${result.durationSeconds.toFixed(2)}s`,
    `  chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
    `  mode ${result.mode} ${result.mode2}  ${result.language}`,
  ];
}

function currentLimit(config: TuiConfig): string {
  if (config.mode === "time") return `${config.time}s`;
  if (config.mode === "words") return String(config.words);
  if (config.mode === "quote")
    return `quote ${quoteLengthName(config.quoteLength)}`;
  return config.mode;
}

function formatDuration(seconds: number): string {
  const totalSeconds = Math.max(0, Math.round(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

function listOrNone<T>(values: T[], render: (value: T) => string): string[] {
  if (values.length === 0) return ["  none yet"];
  return values.map(render);
}

function compactPbKey(pbKey: string): string {
  const [mode, mode2, language] = pbKey.split(":");
  return [mode, mode2, language].filter(Boolean).join(" ");
}

function dateOnly(value: string): string {
  return value.slice(0, 10);
}

function weakWords(words: TuiStatsSnapshot["weakWords"]): string {
  if (words.length === 0) return "none yet";
  return words
    .slice(0, 5)
    .map((word) => `${word.word}(${word.misses})`)
    .join(" ");
}

function renderWpmTrend(
  history: readonly WpmHistoryPoint[],
  mode: TuiStatsChartMode,
  options: RenderOptions,
): string[] {
  if (history.length === 0) return ["  none yet"];
  const values = history.map((point) => point.wpm);
  const average = movingAverage(values, WPM_AVERAGE_WINDOW);
  const stats = seriesStats(values);
  const width = chartWidth(options.columns);
  const lines: string[] = [
    `  mode ${chartModeName(mode)}  tests ${history.length}  window ${Math.min(WPM_AVERAGE_WINDOW, history.length)}`,
  ];
  if (mode === "both" || mode === "raw") {
    lines.push(
      `  data ${colorize(renderSparkline(downsampleSeries(values, width)), "main", options)}`,
    );
  }
  if (mode === "both" || mode === "average") {
    lines.push(
      `  avg  ${colorize(renderSparkline(downsampleSeries(average, width)), "sub", options)}`,
    );
  }
  lines.push(
    `  min ${stats.min.toFixed(0)}  avg ${stats.avg.toFixed(0)}  max ${stats.max.toFixed(0)}`,
  );
  return lines;
}

function movingAverage(
  values: readonly number[],
  windowSize: number,
): number[] {
  return values.map((_, index) => {
    const start = Math.max(0, index - windowSize + 1);
    const bucket = values.slice(start, index + 1);
    return bucket.reduce((total, value) => total + value, 0) / bucket.length;
  });
}

function chartModeName(mode: TuiStatsChartMode): string {
  if (mode === "raw") return "data";
  if (mode === "average") return "average";
  return "both";
}

function chartWidth(columns: number): number {
  return Math.max(Math.min(Math.floor(columns) - 9, 72), 8);
}

function storageLine(path: string | null, options: RenderOptions): string {
  if (path === null) return "  storage unavailable";
  return `  storage ${truncateMiddle(path, Math.max(20, (options.columns ?? 80) - 12))}`;
}

function truncateMiddle(value: string, maxLength: number): string {
  if (value.length <= maxLength) return value;
  const head = Math.max(1, Math.floor((maxLength - 3) / 2));
  const tail = Math.max(1, maxLength - 3 - head);
  return `${value.slice(0, head)}...${value.slice(value.length - tail)}`;
}

function quoteLengthName(value: TuiConfig["quoteLength"]): string {
  switch (value) {
    case 0:
      return "short";
    case 1:
      return "medium";
    case 2:
      return "long";
    case 3:
      return "thicc";
    default:
      return "unknown";
  }
}
