import type { TypingResult } from "@monkeytype/typing-core";
import type { SavedResult } from "@monkeytype/local-user-data";
import type { TuiConfig } from "../config.js";
import { colorize } from "../spike/ansi.js";
import type { TuiStatsSnapshot } from "../state/contracts.js";
import type { ListNavigationState } from "../state/navigation.js";
import { renderScreenWithFooter } from "./layout.js";
import type { RenderOptions } from "./types.js";
import {
  renderEmptyState,
  renderFooter,
  renderKeyValueGrid,
  renderSection,
  renderTable,
  truncateMiddle,
} from "./widgets.js";

export function renderDashboardScreen(
  config: TuiConfig,
  stats: TuiStatsSnapshot | null,
  lastResult: TypingResult | null,
  recentNavigation: ListNavigationState,
  options: RenderOptions,
  storageAvailable = true,
  persistenceStatus: string | null = null,
): string {
  const childOptions = indentedOptions(options);
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    "Dashboard",
    "",
    `current  ${config.mode} ${currentModeDetail(config)}  ${config.language}`,
    ...(persistenceStatus === null
      ? []
      : ["", colorize(persistenceStatus, "error", options)]),
    "",
  ];

  if (stats === null) {
    lines.push(
      ...renderEmptyState(
        "stats",
        storageAvailable
          ? "local stats unavailable; storage status unknown"
          : "storage unavailable; results will not be saved",
        options,
      ),
    );
  } else {
    lines.push(
      ...renderSection(
        "all time",
        renderKeyValueGrid(
          [
            { key: "tests", value: stats.local.totalTests },
            { key: "time", value: formatDuration(stats.local.totalSeconds) },
            { key: "avg", value: stats.local.averageWpm.toFixed(2) },
            { key: "best", value: stats.local.bestWpm.toFixed(2) },
            { key: "xp", value: stats.local.totalXp },
            { key: "streak", value: stats.local.currentStreak },
          ],
          childOptions,
        ),
        options,
      ),
      "",
      ...renderSection("activity", activityLines(stats), options),
      "",
      ...renderSection(
        "recent",
        recentLines(stats.recentResults, recentNavigation, childOptions),
        options,
      ),
    );
  }

  if (lastResult !== null) {
    lines.push(
      "",
      ...renderSection("last result", lastResultLines(lastResult), options),
    );
  }

  return renderScreenWithFooter(
    lines,
    renderFooter(footerActions(options), options),
    options,
  );
}

function activityLines(stats: TuiStatsSnapshot): string[] {
  const latest = stats.activityDays[0];
  if (latest === undefined) {
    return [
      `active days ${stats.local.activeDays}  streak ${stats.local.currentStreak}/${stats.local.bestStreak}`,
      `last active ${stats.local.lastActivityDay ?? "none"}`,
    ];
  }
  return [
    `${latest.day}  ${latest.testCount} tests  ${formatDuration(latest.seconds)}  ${latest.xp} xp`,
    `active days ${stats.local.activeDays}  streak ${stats.local.currentStreak}/${stats.local.bestStreak}`,
  ];
}

function recentLines(
  results: readonly SavedResult[],
  navigation: ListNavigationState,
  options: RenderOptions,
): string[] {
  if (results.length === 0) return ["none yet"];
  const viewportSize = 4;
  const offset = normalizedOffset(
    navigation.offset,
    results.length,
    viewportSize,
  );
  const visible = results.slice(offset, offset + viewportSize);
  return renderTable(
    visible,
    [
      {
        key: "selected",
        header: " ",
        width: 1,
        render: (_, index) =>
          offset + index === navigation.cursor ? ">" : " ",
      },
      {
        key: "time",
        header: "time",
        render: (saved) => timeOnly(saved.createdAt),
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

function footerActions(
  options: RenderOptions,
): { key: string; label: string }[] {
  if (options.columns < 42) {
    return [
      { key: "enter", label: "test" },
      { key: "s", label: "stats" },
      { key: "h", label: "history" },
      { key: "q", label: "quit" },
    ];
  }
  return [
    { key: "enter", label: "test" },
    { key: "s", label: "stats" },
    { key: "h", label: "history" },
    { key: "#", label: "tags" },
    { key: "l", label: "library" },
    { key: "p", label: "sessions" },
    { key: "q", label: "quit" },
    { key: "g", label: "settings" },
    { key: "?", label: "help" },
    { key: "ctrl+k", label: "palette" },
  ];
}

function indentedOptions(options: RenderOptions): RenderOptions {
  return { ...options, columns: Math.max(Math.floor(options.columns) - 2, 1) };
}

function normalizedOffset(
  offset: number,
  itemCount: number,
  viewportSize: number,
): number {
  return Math.min(
    Math.max(Math.floor(offset), 0),
    Math.max(itemCount - viewportSize, 0),
  );
}

function lastResultLines(result: TypingResult): string[] {
  return [
    `${result.mode} ${result.mode2}  ${result.language}`,
    `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
  ];
}

function currentModeDetail(config: TuiConfig): string {
  if (config.mode === "time") return `${config.time}s`;
  if (config.mode === "words") return String(config.words);
  if (config.mode === "quote") {
    return config.quoteId === null
      ? quoteLengthName(config.quoteLength)
      : String(config.quoteId);
  }
  if (config.mode === "custom") {
    if (config.customText !== null) {
      return String(
        config.customText.trim().split(/\s+/u).filter(Boolean).length,
      );
    }
    return config.customTextName ?? "text";
  }
  return "free";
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

function formatDuration(seconds: number): string {
  const totalSeconds = Math.max(0, Math.round(seconds));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const remainingSeconds = totalSeconds % 60;
  if (hours > 0) return `${hours}h ${minutes}m`;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}

function timeOnly(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.valueOf())) return value.slice(0, 5);
  return date.toISOString().slice(11, 16);
}
