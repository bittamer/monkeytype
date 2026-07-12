import { colorize } from "../spike/ansi.js";
import type { TuiConfig } from "../config.js";
import type { TuiTagState } from "../state/contracts.js";
import { formatTagListForEdit } from "../tag-list.js";
import { renderScreenWithFooter } from "./layout.js";
import type { RenderOptions } from "./types.js";
import {
  type FooterAction,
  renderFooter,
  renderSection,
  renderTable,
  truncateMiddle,
} from "./widgets.js";

const TAG_VIEWPORT = 12;

export function renderTagsScreen(
  tags: TuiTagState,
  config: TuiConfig,
  options: RenderOptions,
): string {
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    `Tags  ${tags.summaries.length}`,
    `defaults ${formatTagListForEdit(config.defaultResultTags) || "none"}`,
    "",
  ];

  if (tags.inputMode === "renameTag") {
    lines.push(...renderSection("rename", [tags.draft || " "], options));
  } else if (tags.inputMode === "defaultTags") {
    lines.push(...renderSection("default tags", [tags.draft || " "], options));
  } else if (tags.summaries.length === 0) {
    lines.push(...renderSection("tags", ["none yet"], options));
  } else {
    lines.push(...renderSection("tags", tagRows(tags, options), options));
  }

  if (tags.status !== null)
    lines.push("", colorize(tags.status, "sub", options));

  return renderScreenWithFooter(
    lines,
    renderFooter(footerActions(tags, options), options),
    options,
  );
}

function footerActions(
  tags: TuiTagState,
  options: RenderOptions,
): FooterAction[] {
  if (tags.inputMode !== "none") {
    return [
      { key: "enter", label: "save" },
      { key: "esc", label: "cancel" },
    ];
  }
  if (options.columns < 42) {
    return [
      { key: "j/k", label: "move" },
      { key: "enter", label: "hist" },
      { key: "n", label: "defs" },
      { key: "q", label: "quit" },
    ];
  }
  return [
    { key: "j/k", label: "move" },
    { key: "enter", label: "history" },
    { key: "r", label: "rename" },
    { key: "d", label: "delete" },
    { key: "n", label: "defaults" },
    { key: "esc", label: "back" },
    { key: "q", label: "quit" },
  ];
}

export function renderTagEditorScreen(
  tags: TuiTagState,
  options: RenderOptions,
): string {
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    "Tag Editor",
    "",
    ...renderSection(
      "tags",
      [truncateMiddle(tags.draft || " ", Math.max(options.columns - 2, 1))],
      options,
    ),
    ...(tags.status === null
      ? []
      : ["", colorize(tags.status, "sub", options)]),
  ];

  return renderScreenWithFooter(
    lines,
    renderFooter(
      [
        { key: "enter", label: "save" },
        { key: "esc", label: "cancel" },
      ],
      options,
    ),
    options,
  );
}

function tagRows(tags: TuiTagState, options: RenderOptions): string[] {
  const offset = Math.min(
    Math.max(Math.floor(tags.list.offset), 0),
    Math.max(tags.summaries.length - TAG_VIEWPORT, 0),
  );
  const visible = tags.summaries.slice(offset, offset + TAG_VIEWPORT);
  if (options.columns < 42) {
    return visible.map((tag, index) => {
      const selected = offset + index === tags.list.cursor ? ">" : " ";
      return `${selected} #${truncateMiddle(tag.name, Math.max(options.columns - 8, 1))} ${tag.resultCount}`;
    });
  }
  return renderTable(
    visible,
    [
      {
        key: "selected",
        header: " ",
        width: 1,
        render: (_, index) => (offset + index === tags.list.cursor ? ">" : " "),
      },
      {
        key: "tag",
        header: "tag",
        render: (tag) => `#${tag.name}`,
      },
      {
        key: "count",
        header: "count",
        align: "right",
        render: (tag) => tag.resultCount,
      },
      {
        key: "avg",
        header: "avg",
        align: "right",
        render: (tag) => tag.averageWpm.toFixed(2),
      },
      {
        key: "best",
        header: "best",
        align: "right",
        render: (tag) => tag.bestWpm.toFixed(2),
      },
      {
        key: "last",
        header: "last",
        render: (tag) => tag.lastUsedAt?.slice(0, 10) ?? "-",
      },
    ],
    options,
  );
}
