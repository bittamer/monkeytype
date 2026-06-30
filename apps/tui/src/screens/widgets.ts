import { colorize } from "../spike/ansi.js";
import { cellWidth, graphemes } from "../spike/unicode.js";
import type { RenderOptions } from "./types.js";

export type ColorSlot =
  | "main"
  | "caret"
  | "sub"
  | "text"
  | "error"
  | "errorExtra";

export type TextPart =
  | string
  | {
      text: string;
      slot?: ColorSlot;
    };

export type KeyValueItem = {
  key: string;
  value: string | number;
};

export type TableColumn<T> = {
  key: string;
  header: string;
  width?: number;
  align?: "left" | "right";
  render: (row: T, index: number) => string | number;
};

export type FooterAction = {
  key: string;
  label: string;
};

export type HistogramBucket = {
  label: string;
  count: number;
};

export type CalendarDay = {
  day: string;
  value: number;
};

export function renderSection(
  title: string,
  lines: readonly string[],
  options: RenderOptions,
): string[] {
  return [
    colorize(title, "main", options),
    ...lines.map((line) => `  ${line}`),
  ];
}

export function renderEmptyState(
  title: string,
  detail: string,
  options: RenderOptions,
): string[] {
  return [
    colorize(title, "main", options),
    `  ${colorize(detail, "sub", options)}`,
  ];
}

export function renderKeyValueGrid(
  items: readonly KeyValueItem[],
  options: RenderOptions,
): string[] {
  if (items.length === 0) return [];
  const columns = Math.max(Math.floor(options.columns), 1);
  const maxKeyWidth = Math.min(
    Math.max(...items.map((item) => cellWidth(item.key)), 0),
    Math.max(8, Math.floor(columns / 3)),
  );
  return items.map(
    (item) =>
      `${padRight(truncateCells(item.key, maxKeyWidth), maxKeyWidth)}  ${truncateCells(String(item.value), Math.max(columns - maxKeyWidth - 2, 1))}`,
  );
}

export function renderTabs(
  tabs: readonly string[],
  active: string,
  options: RenderOptions,
): string {
  const parts = tabs.flatMap((tab, index): TextPart[] => [
    ...(index === 0 ? [] : [" "]),
    tab === active ? { text: `[${tab}]`, slot: "main" } : ` ${tab} `,
  ]);
  return renderParts(parts, options, Math.max(Math.floor(options.columns), 1));
}

export function renderFooter(
  actions: readonly FooterAction[],
  options: RenderOptions,
): string {
  const columns = Math.max(Math.floor(options.columns), 1);
  const parts = actions.flatMap((action, index): TextPart[] => [
    ...(index === 0 ? [] : ["  "]),
    { text: action.key, slot: "main" },
    " ",
    { text: action.label, slot: "sub" },
  ]);
  return renderParts(parts, options, columns);
}

export function renderTable<T>(
  rows: readonly T[],
  columns: readonly TableColumn<T>[],
  options: RenderOptions,
): string[] {
  if (columns.length === 0) return [];
  const visibleColumns = columns.slice(
    0,
    maxVisibleTableColumns(columns.length, options.columns),
  );
  const widths = tableWidths(rows, visibleColumns, options.columns);
  const header = visibleColumns
    .map((column, index) =>
      alignCell(column.header, widths[index] as number, column.align),
    )
    .join("  ");
  const body = rows.map((row, rowIndex) =>
    visibleColumns
      .map((column, index) =>
        alignCell(
          String(column.render(row, rowIndex)),
          widths[index] as number,
          column.align,
        ),
      )
      .join("  "),
  );
  return [colorize(header, "sub", options), ...body];
}

export function renderProgressBar(
  value: number,
  max: number,
  width: number,
  options: RenderOptions,
): string {
  const normalizedWidth = Math.max(Math.floor(width), 1);
  const ratio = max <= 0 ? 0 : Math.min(Math.max(value / max, 0), 1);
  const filled = Math.round(ratio * normalizedWidth);
  return `${colorize("#".repeat(filled), "main", options)}${colorize("-".repeat(normalizedWidth - filled), "sub", options)}`;
}

export function renderHistogram(
  buckets: readonly HistogramBucket[],
  options: RenderOptions,
): string[] {
  if (buckets.length === 0) return ["none yet"];
  const columns = Math.max(Math.floor(options.columns), 1);
  const labelWidth = Math.min(
    Math.max(...buckets.map((bucket) => cellWidth(bucket.label)), 0),
    Math.max(6, Math.floor(columns / 3)),
  );
  const countWidth = Math.max(
    ...buckets.map((bucket) => String(bucket.count).length),
    1,
  );
  const barWidth = Math.max(columns - labelWidth - countWidth - 4, 1);
  const maxCount = Math.max(...buckets.map((bucket) => bucket.count), 0);
  return buckets.map((bucket) => {
    const bar = renderProgressBar(bucket.count, maxCount, barWidth, options);
    return `${padRight(truncateCells(bucket.label, labelWidth), labelWidth)} ${bar} ${padLeft(String(bucket.count), countWidth)}`;
  });
}

export function renderCalendarHeatmap(
  days: readonly CalendarDay[],
  options: RenderOptions,
): string[] {
  if (days.length === 0) return ["none yet"];
  const maxValue = Math.max(...days.map((day) => day.value), 0);
  const cells = days.map((day) => heatCell(day.value, maxValue));
  const columns = Math.max(
    Math.min(Math.floor((options.columns - 6) / 2), 24),
    1,
  );
  const rows: string[] = [];
  for (let index = 0; index < cells.length; index += columns) {
    rows.push(cells.slice(index, index + columns).join(" "));
  }
  return rows;
}

export function truncateEnd(value: string, width: number): string {
  return truncateCells(value, width);
}

export function truncateMiddle(value: string, width: number): string {
  const normalizedWidth = Math.max(Math.floor(width), 0);
  if (cellWidth(value) <= normalizedWidth) return value;
  if (normalizedWidth <= 1) return normalizedWidth === 1 ? "." : "";
  if (normalizedWidth <= 3) return ".".repeat(normalizedWidth);
  const available = normalizedWidth - 3;
  const head = Math.ceil(available / 2);
  const tail = Math.floor(available / 2);
  return `${takeCells(value, head)}...${takeLastCells(value, tail)}`;
}

export function renderParts(
  parts: readonly TextPart[],
  options: RenderOptions,
  maxCells = Number.MAX_SAFE_INTEGER,
): string {
  let remaining = Math.max(Math.floor(maxCells), 0);
  let output = "";
  for (const part of parts) {
    if (remaining <= 0) break;
    const normalized =
      typeof part === "string" ? { text: part, slot: undefined } : part;
    const text =
      cellWidth(normalized.text) <= remaining
        ? normalized.text
        : truncateCells(normalized.text, remaining);
    output +=
      normalized.slot === undefined
        ? text
        : colorize(text, normalized.slot, options);
    remaining -= cellWidth(text);
  }
  return output;
}

function tableWidths<T>(
  rows: readonly T[],
  columns: readonly TableColumn<T>[],
  totalWidth: number,
): number[] {
  const fixed = columns.map((column) => column.width);
  const natural = columns.map((column) =>
    Math.max(
      cellWidth(column.header),
      ...rows.map((row, index) => cellWidth(String(column.render(row, index)))),
      1,
    ),
  );
  const spacing = Math.max(columns.length - 1, 0) * 2;
  const available = Math.max(Math.floor(totalWidth) - spacing, columns.length);
  const requested = natural.map((width, index) =>
    Math.max(Math.min(fixed[index] ?? width, width), 1),
  );
  const total = requested.reduce((sum, width) => sum + width, 0);
  if (total <= available) return requested;

  const minWidth = 1;
  const widths = requested.map((width) =>
    Math.max(Math.min(width, minWidth), 1),
  );
  let remaining = available - widths.reduce((sum, width) => sum + width, 0);
  let index = 0;
  while (
    remaining > 0 &&
    widths.some((width, column) => width < (requested[column] ?? 0))
  ) {
    const column = index % widths.length;
    if ((widths[column] as number) < (requested[column] as number)) {
      widths[column] = (widths[column] as number) + 1;
      remaining--;
    }
    index++;
  }
  return widths;
}

function maxVisibleTableColumns(count: number, totalWidth: number): number {
  if (count <= 1) return count;
  return Math.max(
    1,
    Math.min(count, Math.floor((Math.max(Math.floor(totalWidth), 1) + 2) / 3)),
  );
}

function alignCell(
  value: string,
  width: number,
  align: "left" | "right" = "left",
): string {
  const truncated = truncateCells(value, width);
  return align === "right"
    ? padLeft(truncated, width)
    : padRight(truncated, width);
}

function heatCell(value: number, maxValue: number): string {
  if (value <= 0 || maxValue <= 0) return ".";
  const chars = ".:-=+*#%@";
  const index = Math.max(
    1,
    Math.round((value / maxValue) * (chars.length - 1)),
  );
  return chars[index] ?? chars.at(-1) ?? "@";
}

function truncateCells(value: string, width: number): string {
  const normalizedWidth = Math.max(Math.floor(width), 0);
  if (cellWidth(value) <= normalizedWidth) return value;
  if (normalizedWidth <= 1) return normalizedWidth === 1 ? "." : "";
  return `${takeCells(value, normalizedWidth - 1)}.`;
}

function takeCells(value: string, width: number): string {
  let output = "";
  let used = 0;
  for (const part of graphemes(value)) {
    const partWidth = cellWidth(part);
    if (used + partWidth > width) break;
    output += part;
    used += partWidth;
  }
  return output;
}

function takeLastCells(value: string, width: number): string {
  let output = "";
  let used = 0;
  for (const part of [...graphemes(value)].reverse()) {
    const partWidth = cellWidth(part);
    if (used + partWidth > width) break;
    output = `${part}${output}`;
    used += partWidth;
  }
  return output;
}

function padRight(value: string, width: number): string {
  return `${value}${" ".repeat(Math.max(width - cellWidth(value), 0))}`;
}

function padLeft(value: string, width: number): string {
  return `${" ".repeat(Math.max(width - cellWidth(value), 0))}${value}`;
}
