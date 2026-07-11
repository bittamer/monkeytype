import type { TuiConfig } from "../config.js";
import {
  SETTINGS_TABS,
  settingsItems,
  settingsTabLabel,
  type SettingsItem,
} from "../settings-model.js";
import { colorize } from "../spike/ansi.js";
import { cellWidth } from "../spike/unicode.js";
import type { TuiSettingsState } from "../state/contracts.js";
import { renderScreenWithFooter } from "./layout.js";
import type { RenderOptions } from "./types.js";
import {
  renderFooter,
  renderParts,
  renderTabs,
  truncateMiddle,
} from "./widgets.js";

export function renderSettingsScreen(
  config: TuiConfig,
  settings: TuiSettingsState,
  options: RenderOptions,
  storagePath: string | null = null,
): string {
  const items = settingsItems(config, settings.tab, { storagePath });
  const header = [
    colorize("Monkeytype TUI", "main", options),
    "Settings",
    renderSettingsTabs(settings.tab, options),
    "",
  ];
  const status =
    settings.status === null ? [] : [colorize(settings.status, "sub", options)];
  const footer = renderFooter(settingsFooter(options), options);
  const rows = renderVisibleRows(items, settings, options, {
    reservedRows: header.length + status.length + 2,
  });

  return renderScreenWithFooter(
    [...header, ...status, ...rows],
    footer,
    options,
  );
}

function renderVisibleRows(
  items: SettingsItem[],
  settings: TuiSettingsState,
  options: RenderOptions,
  input: { reservedRows: number },
): string[] {
  if (items.length === 0) return ["No settings."];
  const rowBudget =
    options.rows === undefined
      ? items.length
      : Math.max(Math.floor(options.rows) - input.reservedRows, 1);
  const visibleCount = Math.min(items.length, rowBudget);
  const list = settings.lists[settings.tab];
  const cursor = Math.min(Math.max(list.cursor, 0), items.length - 1);
  const start = Math.max(Math.min(cursor - 2, items.length - visibleCount), 0);
  return items
    .slice(start, start + visibleCount)
    .map((item, index) =>
      renderSettingsRow(item, start + index === cursor, options),
    );
}

function renderSettingsRow(
  item: SettingsItem,
  selected: boolean,
  options: RenderOptions,
): string {
  const columns = Math.max(Math.floor(options.columns), 1);
  const marker = selected ? ">" : " ";
  const showHint = columns >= 56;
  const hintWidth = showHint
    ? Math.min(Math.max(cellWidth(item.hint), 8), 16)
    : 0;
  const labelWidth = Math.min(
    Math.max(10, Math.floor(columns * 0.32)),
    Math.max(columns - hintWidth - 8, 1),
  );
  const valueWidth = Math.max(columns - labelWidth - hintWidth - 5, 1);
  const parts = [
    selected ? { text: marker, slot: "main" as const } : marker,
    " ",
    truncateMiddle(item.label, labelWidth).padEnd(labelWidth),
    " ",
    { text: truncateMiddle(item.value, valueWidth), slot: "text" as const },
    ...(showHint
      ? [
          " ",
          {
            text: truncateMiddle(item.hint, hintWidth).padEnd(hintWidth),
            slot: "sub" as const,
          },
        ]
      : []),
  ];
  return renderParts(parts, options, columns);
}

function renderSettingsTabs(
  activeTab: TuiSettingsState["tab"],
  options: RenderOptions,
): string {
  const labels = SETTINGS_TABS.map((tab) => numberedTabLabel(tab));
  const activeLabel = numberedTabLabel(activeTab);
  if (tabLineWidth(labels, activeLabel) <= options.columns) {
    return renderTabs(labels, activeLabel, options);
  }

  const activeIndex = SETTINGS_TABS.indexOf(activeTab);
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

function numberedTabLabel(tab: TuiSettingsState["tab"]): string {
  return `${SETTINGS_TABS.indexOf(tab) + 1} ${settingsTabLabel(tab)}`;
}

function tabLineWidth(labels: readonly string[], activeLabel: string): number {
  return labels.reduce((total, label, index) => {
    const width =
      label === activeLabel ? `[${label}]`.length : ` ${label} `.length;
    return total + width + (index === 0 ? 0 : 1);
  }, 0);
}

function settingsFooter(options: RenderOptions): {
  key: string;
  label: string;
}[] {
  if (options.columns < 32) {
    return [
      { key: "esc", label: "back" },
      { key: "q", label: "quit" },
      { key: "enter", label: "edit" },
    ];
  }
  if (options.columns < 42) {
    return [
      { key: "j/k", label: "move" },
      { key: "enter", label: "edit" },
      { key: "q", label: "quit" },
      { key: "esc", label: "back" },
    ];
  }
  if (options.columns < 56) {
    return [
      { key: "1-5", label: "tab" },
      { key: "j/k", label: "move" },
      { key: "enter", label: "edit" },
      { key: "q", label: "quit" },
      { key: "esc", label: "back" },
    ];
  }
  return [
    { key: "1-5", label: "tab" },
    { key: "h/l", label: "tab" },
    { key: "j/k", label: "move" },
    { key: "enter/space", label: "edit" },
    { key: "+/-", label: "value" },
    { key: "esc", label: "back" },
    { key: "q", label: "quit" },
  ];
}
