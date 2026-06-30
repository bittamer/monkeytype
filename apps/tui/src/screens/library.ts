import { colorize } from "../spike/ansi.js";
import { graphemes } from "../spike/unicode.js";
import type {
  TuiFavoriteQuoteSummary,
  TuiLibraryState,
} from "../state/app-state.js";
import type { ListNavigationState } from "../state/navigation.js";
import { renderScreenWithFooter } from "./layout.js";
import type { RenderOptions } from "./types.js";
import {
  renderEmptyState,
  renderFooter,
  renderSection,
  renderTable,
  renderTabs,
  truncateMiddle,
} from "./widgets.js";

const LIBRARY_VIEWPORT = 12;

export function renderLibraryScreen(
  library: TuiLibraryState,
  options: RenderOptions,
  state: { currentQuoteAvailable?: boolean } = {},
): string {
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    `Library  ${renderTabs(["1 custom", "2 quotes"], activeTab(library), options)}`,
    "",
  ];

  if (library.inputMode === "customName") {
    lines.push(...renderSection("name", [library.draft || " "], options));
  } else if (library.inputMode === "customText") {
    lines.push(
      ...renderSection(
        `text ${library.draftName || "custom"}`,
        draftTextLines(library.draft, options),
        options,
      ),
    );
  } else if (library.tab === "custom") {
    if (library.customTexts.length === 0) {
      lines.push(...renderEmptyState("custom texts", "none saved", options));
    } else {
      lines.push(
        ...renderSection("custom texts", customRows(library, options), options),
      );
    }
  } else if (library.favoriteQuotes.length === 0) {
    lines.push(...renderEmptyState("favorite quotes", "none saved", options));
  } else {
    lines.push(
      ...renderSection("favorite quotes", quoteRows(library, options), options),
    );
  }

  if (library.status !== null) {
    lines.push("", colorize(library.status, "sub", options));
  }

  return renderScreenWithFooter(
    lines,
    renderFooter(
      footerActions(library, state.currentQuoteAvailable === true, options),
      options,
    ),
    options,
  );
}

function activeTab(library: TuiLibraryState): string {
  return library.tab === "custom" ? "1 custom" : "2 quotes";
}

function customRows(
  library: TuiLibraryState,
  options: RenderOptions,
): string[] {
  const offset = normalizedOffset(
    library.customList,
    library.customTexts.length,
  );
  const visible = library.customTexts.slice(offset, offset + LIBRARY_VIEWPORT);
  if (options.columns < 42) {
    return visible.map((text, index) => {
      const selected = offset + index === library.customList.cursor ? ">" : " ";
      return `${selected} ${truncateMiddle(text.name, Math.max(options.columns - 16, 1))} ${wordCount(text.text)}w ${graphemes(text.text).length}c`;
    });
  }
  return renderTable(
    visible,
    [
      {
        key: "selected",
        header: " ",
        width: 1,
        render: (_, index) =>
          offset + index === library.customList.cursor ? ">" : " ",
      },
      {
        key: "name",
        header: "name",
        render: (text) => text.name,
      },
      {
        key: "words",
        header: "words",
        align: "right",
        render: (text) => wordCount(text.text),
      },
      {
        key: "chars",
        header: "chars",
        align: "right",
        render: (text) => graphemes(text.text).length,
      },
      {
        key: "updated",
        header: "updated",
        render: (text) => text.updatedAt.slice(0, 10),
      },
    ],
    options,
  );
}

function quoteRows(library: TuiLibraryState, options: RenderOptions): string[] {
  const offset = normalizedOffset(
    library.quoteList,
    library.favoriteQuotes.length,
  );
  const visible = library.favoriteQuotes.slice(
    offset,
    offset + LIBRARY_VIEWPORT,
  );
  if (options.columns < 42) {
    return visible.map((quote, index) => {
      const selected = offset + index === library.quoteList.cursor ? ">" : " ";
      const detail = quote.missing
        ? "missing"
        : `${quote.length ?? "?"}c ${quote.source ?? "unknown"}`;
      return `${selected} ${quote.language} ${quote.quoteId} ${truncateMiddle(detail, Math.max(options.columns - 16, 1))}`;
    });
  }
  return renderTable(
    visible,
    [
      {
        key: "selected",
        header: " ",
        width: 1,
        render: (_, index) =>
          offset + index === library.quoteList.cursor ? ">" : " ",
      },
      {
        key: "language",
        header: "lang",
        render: (quote) => quote.language,
      },
      {
        key: "id",
        header: "id",
        align: "right",
        render: (quote) => quote.quoteId,
      },
      {
        key: "length",
        header: "len",
        align: "right",
        render: (quote) => quote.length ?? "-",
      },
      {
        key: "source",
        header: "source",
        render: quoteSource,
      },
      {
        key: "preview",
        header: "preview",
        render: (quote) => quote.preview ?? "-",
      },
    ],
    options,
  );
}

function quoteSource(quote: TuiFavoriteQuoteSummary): string {
  return quote.missing ? "missing asset" : (quote.source ?? "unknown");
}

function draftTextLines(value: string, options: RenderOptions): string[] {
  const lines = value.length === 0 ? [" "] : value.split("\n");
  const visible = lines.slice(0, Math.max(Math.min(options.rows ?? 8, 8), 1));
  return visible.map((line) =>
    truncateMiddle(
      line.length === 0 ? " " : line,
      Math.max(options.columns - 4, 1),
    ),
  );
}

function footerActions(
  library: TuiLibraryState,
  currentQuoteAvailable: boolean,
  options: RenderOptions,
): { key: string; label: string }[] {
  if (library.pendingDelete !== null) {
    return [
      { key: "y", label: "confirm" },
      { key: "n", label: "cancel" },
      { key: "q", label: "quit" },
    ];
  }
  if (library.inputMode === "customName") {
    return [
      { key: "enter", label: "next" },
      { key: "esc", label: "cancel" },
    ];
  }
  if (library.inputMode === "customText") {
    return [
      { key: "enter", label: "save" },
      { key: "ctrl+j", label: "newline" },
      { key: "esc", label: "cancel" },
    ];
  }
  if (library.tab === "custom") {
    if (library.inputMode === "none" && library.pendingDelete === null) {
      return options.columns < 42
        ? [
            { key: "j/k", label: "move" },
            { key: "enter", label: "test" },
            { key: "n", label: "new" },
            { key: "q", label: "quit" },
          ]
        : [
            { key: "j/k", label: "move" },
            { key: "enter", label: "test" },
            { key: "n", label: "new" },
            { key: "e", label: "edit" },
            { key: "d", label: "delete" },
            { key: "tab", label: "quotes" },
            { key: "esc", label: "back" },
            { key: "q", label: "quit" },
          ];
    }
    return [
      { key: "j/k", label: "move" },
      { key: "enter", label: "test" },
      { key: "n", label: "new" },
      { key: "e", label: "edit" },
      { key: "d", label: "delete" },
      { key: "tab", label: "quotes" },
      { key: "esc", label: "back" },
      { key: "q", label: "quit" },
    ];
  }
  if (library.inputMode === "none" && library.pendingDelete === null) {
    return options.columns < 42
      ? [
          { key: "j/k", label: "move" },
          { key: "enter", label: "test" },
          { key: "t", label: "pool" },
          { key: "q", label: "quit" },
        ]
      : [
          { key: "j/k", label: "move" },
          { key: "enter", label: "test" },
          { key: "t", label: "pool" },
          { key: "d", label: "remove" },
          ...(currentQuoteAvailable ? [{ key: "f", label: "current" }] : []),
          { key: "tab", label: "custom" },
          { key: "esc", label: "back" },
          { key: "q", label: "quit" },
        ];
  }
  return [
    { key: "j/k", label: "move" },
    { key: "enter", label: "test" },
    { key: "t", label: "pool" },
    { key: "d", label: "remove" },
    ...(currentQuoteAvailable ? [{ key: "f", label: "current" }] : []),
    { key: "tab", label: "custom" },
    { key: "esc", label: "back" },
    { key: "q", label: "quit" },
  ];
}

function normalizedOffset(
  navigation: ListNavigationState,
  itemCount: number,
): number {
  return Math.min(
    Math.max(Math.floor(navigation.offset), 0),
    Math.max(itemCount - LIBRARY_VIEWPORT, 0),
  );
}

function wordCount(text: string): number {
  return text.trim().split(/\s+/u).filter(Boolean).length;
}
