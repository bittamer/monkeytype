import { colorize } from "../spike/ansi.js";
import type { TuiCommandPaletteState } from "../state/contracts.js";
import type { CommandMatch } from "../state/commands.js";
import { renderScreenWithFooter } from "./layout.js";
import type { RenderOptions } from "./types.js";
import { renderFooter, renderParts, truncateMiddle } from "./widgets.js";

export type CommandPaletteView = {
  palette: TuiCommandPaletteState;
  items: readonly CommandMatch[];
};

export function renderCommandPaletteScreen(
  view: CommandPaletteView,
  options: RenderOptions,
): string {
  const visibleCount = Math.max(Math.min((options.rows ?? 18) - 7, 12), 3);
  const start = Math.max(
    Math.min(
      view.palette.cursor,
      Math.max(view.items.length - visibleCount, 0),
    ),
    0,
  );
  const items = view.items.slice(start, start + visibleCount);
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    colorize("Command Palette", "text", options),
    "",
    renderParts(
      [
        { text: "query", slot: "sub" },
        " ",
        view.palette.query.length === 0 ? " " : view.palette.query,
      ],
      options,
      options.columns,
    ),
    ...(view.palette.status === null
      ? []
      : [colorize(view.palette.status, "error", options)]),
    ...commandLines(items, start, view.palette.cursor, options),
  ];
  return renderScreenWithFooter(
    lines,
    renderFooter(footerActions(view.palette.query), options),
    options,
  );
}

function footerActions(query: string): { key: string; label: string }[] {
  if (query.length === 0) {
    return [
      { key: "type", label: "filter" },
      { key: "j/k", label: "move" },
      { key: "enter", label: "run" },
      { key: "esc", label: "close" },
    ];
  }
  return [
    { key: "type", label: "filter" },
    { key: "up/down", label: "move" },
    { key: "bs", label: "edit" },
    { key: "enter", label: "run" },
    { key: "esc", label: "close" },
  ];
}

function commandLines(
  items: readonly CommandMatch[],
  start: number,
  cursor: number,
  options: RenderOptions,
): string[] {
  if (items.length === 0) return [colorize("no commands", "sub", options)];
  return items.map((item, index) => {
    const selected = start + index === cursor;
    const marker = selected ? ">" : " ";
    const hint = item.keyHint === undefined ? "" : ` ${item.keyHint}`;
    const suffix = `${item.group}${hint}`;
    const titleWidth = Math.max(options.columns - suffix.length - 5, 1);
    return renderParts(
      [
        selected ? { text: marker, slot: "main" } : marker,
        " ",
        selected
          ? { text: truncateMiddle(item.title, titleWidth), slot: "main" }
          : truncateMiddle(item.title, titleWidth),
        "  ",
        { text: suffix, slot: "sub" },
      ],
      options,
      options.columns,
    );
  });
}
