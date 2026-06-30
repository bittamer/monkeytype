import type { TypingResult } from "@monkeytype/typing-core";
import type { SavedResult, WpmHistoryPoint } from "@monkeytype/local-user-data";
import type { TuiConfig } from "../config.js";
import {
  buildAccuracySummary,
  buildCalendarPoints,
  buildDistributionSummary,
  buildTrendSummary,
  histogram,
  languageGroups,
  latestActivityDay,
  modeGroups,
  movingAverage,
  optionGroups,
  tagGroups,
  type StatsGroup,
} from "../stats/derived.js";
import { colorize } from "../spike/ansi.js";
import type {
  TuiStatsChartMode,
  TuiStatsSnapshot,
  TuiStatsTab,
} from "../state/app-state.js";
import { renderScreenWithFooter } from "./layout.js";
import {
  downsampleSeries,
  renderSparkline,
  seriesStats,
} from "./result-chart.js";
import type { RenderOptions } from "./types.js";
import {
  renderCalendarHeatmap,
  renderFooter,
  renderHistogram,
  renderKeyValueGrid,
  renderSection,
  renderTable,
  renderTabs,
  truncateMiddle,
} from "./widgets.js";

const WPM_AVERAGE_WINDOW = 5;
const STATS_TABS: readonly TuiStatsTab[] = [
  "overview",
  "trends",
  "distribution",
  "accuracy",
  "weak",
  "calendar",
  "compare",
];

export function renderStatsScreen(
  stats: TuiStatsSnapshot | null,
  result: TypingResult | null,
  chartMode: TuiStatsChartMode,
  tab: TuiStatsTab,
  config: TuiConfig,
  status: string | null,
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
    const activeTab = STATS_TABS.includes(tab) ? tab : "overview";
    lines.push(renderStatsTabHeader(activeTab, options), "");
    if (status !== null) {
      lines.push(colorize(status, "sub", options), "");
    }
    lines.push(...renderStatsTab(stats, chartMode, activeTab, options));
  }

  if (result !== null) {
    lines.push("", "last result", ...renderLastResult(result));
  }

  if (status !== null && stats === null) {
    lines.push("", colorize(status, "sub", options));
  }

  return renderScreenWithFooter(
    lines,
    renderFooter(footerActions(options), options),
    options,
  );
}

function renderStatsTab(
  stats: TuiStatsSnapshot,
  chartMode: TuiStatsChartMode,
  tab: TuiStatsTab,
  options: RenderOptions,
): string[] {
  switch (tab) {
    case "trends":
      return renderTrends(stats, chartMode, options);
    case "distribution":
      return renderDistribution(stats, options);
    case "accuracy":
      return renderAccuracy(stats, options);
    case "weak":
      return renderWeakSpots(stats, options);
    case "calendar":
      return renderCalendar(stats, options);
    case "compare":
      return renderCompare(stats, options);
    case "overview":
    default:
      return renderOverview(stats, chartMode, options);
  }
}

function renderOverview(
  stats: TuiStatsSnapshot,
  chartMode: TuiStatsChartMode,
  options: RenderOptions,
): string[] {
  return [
    "all time",
    `  tests ${stats.local.totalTests}  time ${formatDuration(stats.local.totalSeconds)}  xp ${stats.local.totalXp}`,
    `  wpm ${stats.local.averageWpm.toFixed(2)}  raw ${stats.local.averageRawWpm.toFixed(2)}  best ${stats.local.bestWpm.toFixed(2)}`,
    `  median ${stats.aggregate.medianWpm.toFixed(2)}  p95 ${stats.aggregate.p95Wpm.toFixed(2)}  acc ${stats.aggregate.averageAccuracy.toFixed(2)}%`,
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
  ];
}

function renderTrends(
  stats: TuiStatsSnapshot,
  chartMode: TuiStatsChartMode,
  options: RenderOptions,
): string[] {
  const trend = buildTrendSummary(stats.wpmHistory);
  return [
    ...renderSection(
      "trend summary",
      renderKeyValueGrid(
        [
          { key: "tests", value: trend.count },
          { key: "best recent", value: trend.bestRecent.toFixed(2) },
          { key: "volatility", value: trend.volatility.toFixed(2) },
          { key: "slope", value: formatSigned(trend.slope) },
        ],
        childOptions(options),
      ),
      options,
    ),
    "",
    ...renderSection(
      "rolling averages",
      [
        rollingLine("last 5", trend.recent5),
        rollingLine("last 10", trend.recent10),
        rollingLine("last 25", trend.recent25),
      ],
      options,
    ),
    "",
    "wpm trend",
    ...renderWpmTrend(stats.wpmHistory, chartMode, options),
    ...renderRawTrend(stats.wpmHistory, options),
  ];
}

function renderDistribution(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string[] {
  const summary = buildDistributionSummary(stats.historyResults);
  const accuracies = stats.historyResults.map((saved) => saved.result.accuracy);
  const durations = stats.historyResults.map(
    (saved) => saved.result.durationSeconds,
  );
  return [
    ...renderSection("wpm percentiles", percentileLines(summary.wpm), options),
    "",
    ...renderSection(
      "wpm histogram",
      renderHistogram(stats.wpmDistribution, childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "accuracy percentiles",
      percentileLines(summary.accuracy, "%"),
      options,
    ),
    "",
    ...renderSection(
      "accuracy histogram",
      renderHistogram(histogram(accuracies, 5), childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "duration histogram",
      renderHistogram(histogram(durations, 15), childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "best results",
      resultRows(summary.best, childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "lowest results",
      resultRows(summary.worst, childOptions(options)),
      options,
    ),
  ];
}

function renderAccuracy(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string[] {
  const summary = buildAccuracySummary(stats.historyResults);
  return [
    ...renderSection(
      "accuracy",
      renderKeyValueGrid(
        [
          { key: "average", value: `${summary.averageAccuracy.toFixed(2)}%` },
          { key: "median", value: `${summary.medianAccuracy.toFixed(2)}%` },
          { key: "error rate", value: `${summary.errorRate.toFixed(2)}%` },
          { key: "raw gap", value: summary.rawSpread.toFixed(2) },
        ],
        childOptions(options),
      ),
      options,
    ),
    "",
    ...renderSection(
      "by mode",
      groupRows(summary.byMode, childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "stop on error",
      groupRows(optionGroups(stats.historyResults), childOptions(options)),
      options,
    ),
  ];
}

function renderWeakSpots(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string[] {
  return [
    ...renderSection(
      "weak words",
      stats.weakWords.length === 0
        ? ["none yet"]
        : renderTable(
            stats.weakWords,
            [
              { key: "word", header: "word", render: (word) => word.word },
              {
                key: "misses",
                header: "misses",
                align: "right",
                render: (word) => word.misses,
              },
            ],
            childOptions(options),
          ),
      options,
    ),
    "",
    ...renderSection(
      "recent low accuracy",
      resultRows(
        [...stats.historyResults]
          .sort(
            (left, right) =>
              left.result.accuracy - right.result.accuracy ||
              left.result.wpm - right.result.wpm,
          )
          .slice(0, 5),
        childOptions(options),
      ),
      options,
    ),
  ];
}

function renderCalendar(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string[] {
  return [
    ...renderSection(
      "calendar",
      renderCalendarHeatmap(
        buildCalendarPoints(
          stats.activityDays,
          84,
          calendarEndDay(stats, options),
        ),
        childOptions(options),
      ),
      options,
    ),
    "",
    ...renderSection(
      "recent days",
      stats.activityDays.length === 0
        ? ["none yet"]
        : renderTable(
            stats.activityDays.slice(0, 7),
            [
              { key: "day", header: "day", render: (day) => day.day },
              {
                key: "tests",
                header: "tests",
                align: "right",
                render: (day) => day.testCount,
              },
              {
                key: "time",
                header: "time",
                align: "right",
                render: (day) => formatDuration(day.seconds),
              },
              {
                key: "xp",
                header: "xp",
                align: "right",
                render: (day) => day.xp,
              },
            ],
            childOptions(options),
          ),
      options,
    ),
  ];
}

function renderCompare(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string[] {
  return [
    ...renderSection(
      "mode",
      groupRows(modeGroups(stats.historyResults), childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "language",
      groupRows(languageGroups(stats.historyResults), childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "tags",
      tagCompareRows(stats, childOptions(options)),
      options,
    ),
  ];
}

function resultRows(
  results: readonly SavedResult[],
  options: RenderOptions,
): string[] {
  if (results.length === 0) return ["none yet"];
  return renderTable(
    results,
    [
      {
        key: "date",
        header: "date",
        render: (saved) => dateOnly(saved.createdAt),
      },
      {
        key: "mode",
        header: "mode",
        render: (saved) => `${saved.result.mode} ${saved.result.mode2}`,
      },
      {
        key: "wpm",
        header: "wpm",
        align: "right",
        render: (saved) => saved.result.wpm.toFixed(2),
      },
      {
        key: "acc",
        header: "acc",
        align: "right",
        render: (saved) => `${saved.result.accuracy.toFixed(1)}%`,
      },
      {
        key: "tags",
        header: "tags",
        render: (saved) =>
          saved.tags.length === 0
            ? "-"
            : truncateMiddle(`#${saved.tags.join(" #")}`, 18),
      },
    ],
    options,
  );
}

function groupRows(
  groups: readonly StatsGroup[],
  options: RenderOptions,
): string[] {
  if (groups.length === 0) return ["none yet"];
  const trendWidth = Math.max(Math.min(options.columns - 42, 18), 6);
  return renderTable(
    groups.slice(0, 8),
    [
      {
        key: "label",
        header: "group",
        render: (group) => truncateMiddle(group.label, 18),
      },
      {
        key: "count",
        header: "n",
        align: "right",
        render: (group) => group.count,
      },
      {
        key: "avg",
        header: "avg",
        align: "right",
        render: (group) => group.averageWpm.toFixed(1),
      },
      {
        key: "best",
        header: "best",
        align: "right",
        render: (group) => group.bestWpm.toFixed(1),
      },
      {
        key: "acc",
        header: "acc",
        align: "right",
        render: (group) => `${group.averageAccuracy.toFixed(1)}%`,
      },
      {
        key: "trend",
        header: "trend",
        render: (group) =>
          renderSparkline(downsampleSeries(group.values, trendWidth)),
      },
    ],
    options,
  );
}

function tagCompareRows(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string[] {
  if (stats.tagSummaries.length === 0) {
    return groupRows(tagGroups(stats.historyResults), options);
  }
  return renderTable(
    stats.tagSummaries.slice(0, 8),
    [
      {
        key: "tag",
        header: "tag",
        render: (tag) => truncateMiddle(`#${tag.name}`, 18),
      },
      {
        key: "count",
        header: "n",
        align: "right",
        render: (tag) => tag.resultCount,
      },
      {
        key: "avg",
        header: "avg",
        align: "right",
        render: (tag) => tag.averageWpm.toFixed(1),
      },
      {
        key: "best",
        header: "best",
        align: "right",
        render: (tag) => tag.bestWpm.toFixed(1),
      },
      {
        key: "acc",
        header: "acc",
        align: "right",
        render: (tag) => `${tag.averageAccuracy.toFixed(1)}%`,
      },
      {
        key: "last",
        header: "last",
        render: (tag) =>
          tag.lastUsedAt === null ? "-" : dateOnly(tag.lastUsedAt),
      },
    ],
    options,
  );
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

function renderRawTrend(
  history: readonly WpmHistoryPoint[],
  options: RenderOptions,
): string[] {
  if (history.length === 0) return [];
  const width = chartWidth(options.columns);
  const raw = history.map((point) => point.rawWpm);
  return [
    `  raw  ${colorize(renderSparkline(downsampleSeries(raw, width)), "sub", options)}`,
  ];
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

function percentileLines(
  summary: {
    median: number;
    p75: number;
    p90: number;
    p95: number;
  },
  suffix = "",
): string[] {
  return [
    `median ${summary.median.toFixed(2)}${suffix}  p75 ${summary.p75.toFixed(2)}${suffix}`,
    `p90 ${summary.p90.toFixed(2)}${suffix}  p95 ${summary.p95.toFixed(2)}${suffix}`,
  ];
}

function rollingLine(
  label: string,
  summary: {
    currentAverage: number | null;
    previousAverage: number | null;
    change: number | null;
  },
): string {
  return `${label}  current ${formatNullable(summary.currentAverage)}  previous ${formatNullable(summary.previousAverage)}  change ${formatNullableSigned(summary.change)}`;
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
  return `  storage ${truncateMiddle(path, Math.max(20, options.columns - 12))}`;
}

function childOptions(options: RenderOptions): RenderOptions {
  return {
    ...options,
    columns: Math.max(options.columns - 2, 1),
  };
}

function tabLabels(): string[] {
  return STATS_TABS.map((tab) => numberedTabLabel(tab));
}

function renderStatsTabHeader(
  activeTab: TuiStatsTab,
  options: RenderOptions,
): string {
  const labels = tabLabels();
  const activeLabel = numberedTabLabel(activeTab);
  if (tabLineWidth(labels, activeLabel) <= options.columns) {
    return renderTabs(labels, activeLabel, options);
  }

  const activeIndex = STATS_TABS.indexOf(activeTab);
  let start = activeIndex;
  let end = activeIndex + 1;
  let preferRight = true;
  while (start > 0 || end < labels.length) {
    const nextStart = !preferRight && start > 0 ? start - 1 : start;
    const nextEnd = preferRight && end < labels.length ? end + 1 : end;
    if (nextStart === start && nextEnd === end) {
      preferRight = !preferRight;
      continue;
    }

    const candidate = labels.slice(nextStart, nextEnd);
    if (tabLineWidth(candidate, activeLabel) > options.columns) break;
    start = nextStart;
    end = nextEnd;
    preferRight = !preferRight;
  }

  return renderTabs(labels.slice(start, end), activeLabel, options);
}

function tabLineWidth(labels: readonly string[], activeLabel: string): number {
  return labels.reduce((total, label, index) => {
    const labelWidth =
      label === activeLabel ? `[${label}]`.length : ` ${label} `.length;
    return total + labelWidth + (index === 0 ? 0 : 1);
  }, 0);
}

function numberedTabLabel(tab: TuiStatsTab): string {
  return `${STATS_TABS.indexOf(tab) + 1} ${statsTabLabel(tab)}`;
}

function statsTabLabel(tab: TuiStatsTab): string {
  switch (tab) {
    case "weak":
      return "weak spots";
    default:
      return tab;
  }
}

function footerActions(
  options: RenderOptions,
): { key: string; label: string }[] {
  if (options.columns < 42) {
    return [
      { key: "1-7", label: "tab" },
      { key: "h/l", label: "move" },
      { key: "q", label: "quit" },
    ];
  }
  return [
    { key: "1-7", label: "tab" },
    { key: "h/l", label: "move" },
    { key: "a", label: "chart" },
    { key: "e", label: "export" },
    { key: "c", label: "continue" },
    { key: "t", label: "test" },
    { key: "m", label: "menu" },
    { key: "q", label: "quit" },
  ];
}

function formatNullable(value: number | null): string {
  return value === null ? "-" : value.toFixed(2);
}

function formatNullableSigned(value: number | null): string {
  return value === null ? "-" : formatSigned(value);
}

function formatSigned(value: number): string {
  if (value > 0) return `+${value.toFixed(2)}`;
  return value.toFixed(2);
}

function calendarEndDay(
  stats: TuiStatsSnapshot,
  options: RenderOptions,
): string | undefined {
  if (options.now !== undefined) {
    return dateOnly(new Date(options.now).toISOString());
  }
  return latestActivityDay(stats.activityDays);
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
