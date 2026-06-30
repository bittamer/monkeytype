import type { SavedResult } from "@monkeytype/local-user-data";
import { colorize } from "../spike/ansi.js";
import type { TuiHistoryState } from "../state/app-state.js";
import { renderScreenWithFooter } from "./layout.js";
import { renderResultChart } from "./result-chart.js";
import type { RenderOptions } from "./types.js";
import {
  type FooterAction,
  renderFooter,
  renderSection,
  renderTable,
  truncateMiddle,
} from "./widgets.js";

const HISTORY_VIEWPORT = 12;

export function renderHistoryScreen(
  history: TuiHistoryState,
  options: RenderOptions,
): string {
  const childOptions = indentedOptions(options);
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    `History  ${history.totalCount} results`,
    `filter ${history.appliedFilterText || "all"}  sort ${history.sort}`,
    "",
  ];

  if (history.inputMode === "filter") {
    lines.push(
      ...renderSection(
        "filter",
        [
          history.filterText.length === 0 ? " " : history.filterText,
          'examples: mode:words lang:english #daily min:70 max:110 acc:95 pb:true sort:wpmDesc tag:"space tag"',
        ],
        options,
      ),
    );
  } else if (history.results.length === 0) {
    lines.push(...renderSection("results", ["none yet"], options));
  } else {
    lines.push(
      ...renderSection("results", historyRows(history, childOptions), options),
    );
  }

  if (history.status !== null) {
    lines.push("", colorize(history.status, "sub", options));
  }
  if (history.filterErrors.length > 0) {
    lines.push(
      ...history.filterErrors.map((error) => colorize(error, "error", options)),
    );
  }

  return renderScreenWithFooter(
    lines,
    renderFooter(footerActions(history, options), options),
    options,
  );
}

export function renderResultDetailScreen(
  history: TuiHistoryState,
  options: RenderOptions,
): string {
  const saved = history.detail;
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    "Result Detail",
    "",
  ];

  if (saved === null) {
    lines.push("No result selected.");
  } else {
    const result = saved.result;
    lines.push(
      ...renderSection(
        "summary",
        [
          `id ${saved.id}`,
          `created ${saved.createdAt}`,
          `mode ${result.mode} ${result.mode2}  ${result.language}`,
          `wpm ${result.wpm.toFixed(2)}  raw ${result.rawWpm.toFixed(2)}  acc ${result.accuracy.toFixed(2)}%`,
          `consistency ${result.consistency.toFixed(2)}%  duration ${result.durationSeconds.toFixed(2)}s`,
          `chars ${result.charStats.correct}/${result.charStats.incorrect}/${result.charStats.extra}/${result.charStats.missed}`,
          `pb ${saved.isPb ? "yes" : "no"}  xp ${saved.xp}`,
          `tags ${saved.tags.length > 0 ? saved.tags.join(", ") : "none"}`,
          `terminal ${saved.terminal ?? "unknown"} ${saved.terminalColumns ?? "?"}x${saved.terminalRows ?? "?"}`,
        ],
        options,
      ),
      "",
      renderResultChart(result.chartData, options),
    );
  }

  if (history.status !== null) {
    lines.push("", colorize(history.status, "sub", options));
  }

  return renderScreenWithFooter(
    lines,
    renderFooter(
      [
        { key: "enter", label: "back" },
        { key: "#", label: "tags" },
        { key: "d", label: "delete" },
        { key: "e", label: "export" },
        { key: "v", label: "replay" },
        { key: "m", label: "dashboard" },
        { key: "q", label: "quit" },
      ],
      options,
    ),
    options,
  );
}

function footerActions(
  history: TuiHistoryState,
  options: RenderOptions,
): FooterAction[] {
  if (history.inputMode === "filter") {
    return [
      { key: "enter", label: "apply" },
      { key: "esc", label: "cancel" },
    ];
  }
  if (options.columns < 42) {
    return [
      { key: "j/k", label: "move" },
      { key: "enter", label: "detail" },
      { key: "/", label: "filter" },
      { key: "q", label: "quit" },
    ];
  }
  return [
    { key: "j/k", label: "move" },
    { key: "enter", label: "detail" },
    { key: "/", label: "filter" },
    { key: "q", label: "quit" },
    { key: "x", label: "clear" },
    { key: "d", label: "delete" },
    { key: "e", label: "export" },
    { key: "o", label: "json" },
    { key: "c", label: "csv" },
    { key: "esc", label: "back" },
  ];
}

function historyRows(
  history: TuiHistoryState,
  options: RenderOptions,
): string[] {
  const offset = normalizedOffset(
    history.list.offset,
    history.results.length,
    HISTORY_VIEWPORT,
  );
  const visible = history.results.slice(offset, offset + HISTORY_VIEWPORT);
  return renderTable(
    visible,
    [
      {
        key: "selected",
        header: " ",
        width: 1,
        render: (_, index) =>
          offset + index === history.list.cursor ? ">" : " ",
      },
      {
        key: "created",
        header: "created",
        render: (saved) => formatCreated(saved.createdAt),
      },
      {
        key: "mode",
        header: "mode",
        render: (saved) => `${saved.result.mode} ${saved.result.mode2}`,
      },
      {
        key: "language",
        header: "language",
        render: (saved) => saved.result.language,
      },
      {
        key: "wpm",
        header: "wpm",
        align: "right",
        render: (saved) => saved.result.wpm.toFixed(2),
      },
      {
        key: "accuracy",
        header: "acc",
        align: "right",
        render: (saved) => `${saved.result.accuracy.toFixed(1)}%`,
      },
      {
        key: "tags",
        header: "tags",
        render: tagText,
      },
    ],
    options,
  );
}

function tagText(saved: SavedResult): string {
  if (saved.isPb && saved.tags.length === 0) return "PB";
  const tags = saved.tags.map((tag) => `#${tag}`).join(" ");
  return truncateMiddle(saved.isPb ? `${tags} PB` : tags || "-", 24);
}

function formatCreated(value: string): string {
  return value.replace("T", " ").slice(0, 16);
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
