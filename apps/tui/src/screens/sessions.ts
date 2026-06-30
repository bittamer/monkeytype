import type { SavedSession, SessionSummary } from "@monkeytype/local-user-data";
import { colorize } from "../spike/ansi.js";
import type { TuiSessionState } from "../state/app-state.js";
import { renderScreen } from "./layout.js";
import { downsampleSeries, renderSparkline } from "./result-chart.js";
import type { RenderOptions } from "./types.js";
import {
  renderFooter,
  renderKeyValueGrid,
  renderProgressBar,
  renderSection,
  renderTable,
} from "./widgets.js";

export function renderSessionsScreen(
  session: TuiSessionState,
  options: RenderOptions,
): string {
  const lines = [colorize("Monkeytype TUI", "main", options), "Sessions", ""];
  if (session.status !== null) {
    lines.push(colorize(session.status, "sub", options), "");
  }
  lines.push(
    ...renderSection(
      "active",
      activeLines(session, childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "summary",
      summaryLines(session.summary, childOptions(options)),
      options,
    ),
    "",
    ...renderSection(
      "recent",
      recentLines(session.recent, childOptions(options)),
      options,
    ),
    "",
    renderFooter(footerActions(options), options),
  );
  return renderScreen(lines, options);
}

function activeLines(state: TuiSessionState, options: RenderOptions): string[] {
  if (state.active === null) {
    return ["none", "n fixed 10  f free"];
  }
  const summary = state.summary;
  const planned = state.active.plannedTests;
  const progress =
    summary === null
      ? 0
      : planned === null
        ? summary.resultCount
        : Math.min(summary.resultCount, planned);
  const max = planned ?? Math.max(progress, 1);
  return [
    `${state.active.name ?? state.active.mode}  ${sessionPlan(state.active)}`,
    renderProgressBar(progress, max, Math.max(options.columns - 8, 8), options),
    `started ${dateOnly(state.active.createdAt)}  tags ${tagText(state.active.tags)}`,
  ];
}

function summaryLines(
  summary: SessionSummary | null,
  options: RenderOptions,
): string[] {
  if (summary === null) return ["none yet"];
  const childOptions = {
    ...options,
    columns: Math.max(options.columns - 2, 1),
  };
  return [
    ...renderKeyValueGrid(
      [
        { key: "tests", value: summary.resultCount },
        { key: "time", value: formatDuration(summary.totalSeconds) },
        { key: "avg", value: summary.averageWpm.toFixed(2) },
        { key: "best", value: summary.bestWpm.toFixed(2) },
        { key: "acc", value: `${summary.averageAccuracy.toFixed(2)}%` },
        {
          key: "last",
          value:
            summary.lastResultAt === null
              ? "-"
              : dateOnly(summary.lastResultAt),
        },
      ],
      childOptions,
    ),
    `trend ${
      renderSparkline(
        downsampleSeries(
          summary.wpmHistory.map((point) => point.wpm),
          Math.max(options.columns - 8, 8),
        ),
      ) || "-"
    }`,
  ];
}

function recentLines(
  sessions: readonly SavedSession[],
  options: RenderOptions,
): string[] {
  if (sessions.length === 0) return ["none yet"];
  return renderTable(
    sessions.slice(0, 8),
    [
      {
        key: "created",
        header: "created",
        render: (session) => dateOnly(session.createdAt),
      },
      {
        key: "mode",
        header: "mode",
        render: (session) => session.mode,
      },
      {
        key: "plan",
        header: "plan",
        render: (session) => sessionPlan(session),
      },
      {
        key: "state",
        header: "state",
        render: (session) => (session.completedAt === null ? "active" : "done"),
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
      { key: "enter", label: "continue" },
      { key: "n", label: "fixed" },
      { key: "f", label: "free" },
      { key: "x", label: "end" },
      { key: "q", label: "quit" },
    ];
  }
  return [
    { key: "enter", label: "continue" },
    { key: "n", label: "new fixed" },
    { key: "f", label: "free" },
    { key: "x", label: "end active" },
    { key: "m", label: "menu" },
    { key: "esc", label: "back" },
    { key: "q", label: "quit" },
  ];
}

function sessionPlan(session: SavedSession): string {
  if (session.plannedTests !== null) return `${session.plannedTests} tests`;
  if (session.plannedSeconds !== null)
    return formatDuration(session.plannedSeconds);
  return "open";
}

function tagText(tags: readonly string[]): string {
  return tags.length === 0 ? "none" : tags.map((tag) => `#${tag}`).join(" ");
}

function childOptions(options: RenderOptions): RenderOptions {
  return { ...options, columns: Math.max(options.columns - 2, 1) };
}

function dateOnly(value: string): string {
  return value.slice(0, 10);
}

function formatDuration(seconds: number): string {
  const totalSeconds = Math.max(0, Math.round(seconds));
  const minutes = Math.floor(totalSeconds / 60);
  const remainingSeconds = totalSeconds % 60;
  if (minutes > 0) return `${minutes}m ${remainingSeconds}s`;
  return `${remainingSeconds}s`;
}
