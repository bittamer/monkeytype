import type { EngineSnapshot } from "@monkeytype/typing-core";
import {
  ansi,
  background,
  colorize,
  renderColorMode,
  type AnsiTheme,
  type ResolvedColorMode,
} from "../spike/ansi.js";
import { cellWidth, graphemes } from "../spike/unicode.js";

export type RenderOptions = {
  columns: number;
  rows?: number;
  color: boolean;
  colorMode?: ResolvedColorMode;
  theme?: AnsiTheme;
  now?: number;
  maxWordRows?: number;
  compact?: boolean;
  showCommandHints?: boolean;
};

export function renderTestScreen(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const compact = isCompact(options);
  const lines = compact
    ? [
        renderSummary(snapshot, options),
        renderWords(snapshot, wordRenderOptions(options)),
        renderStatus(snapshot, options),
      ]
    : [
        colorize("Monkeytype TUI", "main", options),
        renderSummary(snapshot, options),
        "",
        renderWords(snapshot, wordRenderOptions(options)),
        "",
        renderStatus(snapshot, options),
        ...(options.showCommandHints === false
          ? []
          : ["ctrl+r restart  enter finish  esc/ctrl+c quit"]),
      ];

  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}

export function renderWords(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  if (snapshot.config.mode === "zen") {
    return renderZenInput(snapshot, options);
  }

  const input = graphemes(snapshot.input);
  const maxColumns = terminalColumns(options);
  const maxRows = visibleWordRows(options);
  const writer = createWrappedWriter(maxColumns, maxRows, options);
  let index = 0;

  for (const segment of wordSegments(snapshot.target)) {
    const segmentParts = graphemes(segment);
    const segmentWidth = cellWidth(segment);
    if (
      !segment.startsWith(" ") &&
      writer.lineWidth > 0 &&
      segmentWidth <= maxColumns &&
      writer.lineWidth + segmentWidth > maxColumns &&
      !writer.newLine()
    ) {
      return writer.value();
    }

    for (const targetPart of segmentParts) {
      if (
        !writer.push(
          renderPart(targetPart, input[index], index === input.length, options),
          cellWidth(targetPart),
        )
      ) {
        return writer.value();
      }
      index++;
    }
  }

  for (const extra of input.slice(index)) {
    if (!writer.push(colorize(extra, "error", options), cellWidth(extra))) {
      return writer.value();
    }
  }

  return writer.value();
}

function renderZenInput(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const input = graphemes(snapshot.input);
  if (input.length === 0) return "[type freely]";
  const writer = createWrappedWriter(
    terminalColumns(options),
    visibleWordRows(options),
    options,
  );

  for (const part of input) {
    if (!writer.push(colorize(part, "text", options), cellWidth(part))) {
      return writer.value();
    }
  }

  return writer.value();
}

function renderSummary(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const mode2 =
    snapshot.config.mode === "time"
      ? `${snapshot.config.mode2}s`
      : String(snapshot.config.mode2);
  return colorize(
    `${snapshot.config.mode} ${mode2}  ${snapshot.config.language}`,
    "sub",
    options,
  );
}

function renderStatus(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const typed = graphemes(snapshot.input).length;
  if (snapshot.config.mode === "time") {
    return colorize(
      [
        `status ${snapshot.status}`,
        `time ${remainingSeconds(snapshot, options.now).toFixed(0)}s`,
        `chars ${typed}`,
      ].join("  "),
      "main",
      options,
    );
  }

  if (snapshot.config.mode === "zen") {
    return colorize(
      [`status ${snapshot.status}`, `chars ${typed}`].join("  "),
      "main",
      options,
    );
  }

  return colorize(
    [
      `status ${snapshot.status}`,
      `chars ${typed}/${graphemes(snapshot.target).length}`,
    ].join("  "),
    "main",
    options,
  );
}

function remainingSeconds(snapshot: EngineSnapshot, now = 0): number {
  if (snapshot.startedAt === null) return snapshot.config.mode2;
  const elapsed = Math.max(now - snapshot.startedAt, 0) / 1000;
  return Math.max(snapshot.config.mode2 - elapsed, 0);
}

function renderPart(
  targetPart: string,
  inputPart: string | undefined,
  isCaret: boolean,
  options: RenderOptions,
): string {
  const style =
    inputPart === undefined
      ? "sub"
      : inputPart === targetPart
        ? "text"
        : "error";
  const part = colorize(targetPart, style, options);

  if (!isCaret) return part;
  return renderColorMode(options) === "none"
    ? `${ansi.inverse}${targetPart}${ansi.reset}`
    : `${ansi.inverse}${part}${ansi.reset}`;
}

function wordRenderOptions(options: RenderOptions): RenderOptions {
  return {
    ...options,
    maxWordRows: options.maxWordRows ?? visibleWordRows(options),
  };
}

function visibleWordRows(options: RenderOptions): number {
  if (options.maxWordRows !== undefined) return options.maxWordRows;
  const compact = isCompact(options);
  const rows = Math.max(options.rows ?? 24, 3);
  const available = rows - (compact ? 2 : 6);
  return clamp(available, compact ? 2 : 3, compact ? 3 : 5);
}

function isCompact(options: RenderOptions): boolean {
  return options.compact === true || (options.rows ?? 24) < 12;
}

function terminalColumns(options: RenderOptions): number {
  return Math.max(Math.floor(options.columns), 1);
}

function wordSegments(text: string): string[] {
  return text.match(/\S+\s*/gu) ?? [];
}

function createWrappedWriter(
  maxColumns: number,
  maxRows: number,
  options: RenderOptions,
): {
  readonly lineWidth: number;
  push: (value: string, width: number) => boolean;
  newLine: () => boolean;
  value: () => string;
} {
  const output: string[] = [];
  let lineWidth = 0;
  let rows = 1;
  let truncated = false;

  const appendEllipsis = (): void => {
    if (truncated) return;
    truncated = true;
    const remainingColumns = maxColumns - lineWidth;
    if (remainingColumns <= 0) return;
    const ellipsis = ".".repeat(Math.min(remainingColumns, 3));
    output.push(colorize(ellipsis, "sub", options));
  };

  return {
    get lineWidth() {
      return lineWidth;
    },
    push(value: string, width: number): boolean {
      if (truncated) return false;
      if (lineWidth > 0 && lineWidth + width > maxColumns && !this.newLine()) {
        appendEllipsis();
        return false;
      }
      output.push(value);
      lineWidth += width;
      return true;
    },
    newLine(): boolean {
      if (rows >= maxRows) {
        appendEllipsis();
        return false;
      }
      output.push("\n");
      rows++;
      lineWidth = 0;
      return true;
    },
    value() {
      return output.join("");
    },
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
