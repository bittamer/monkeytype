import type { EngineSnapshot } from "@monkeytype/typing-core";
import {
  ansi,
  rgbBackground,
  rgbForeground,
  serikaDarkTheme,
} from "../spike/ansi.js";
import { cellWidth, graphemes } from "../spike/unicode.js";

export type RenderOptions = {
  columns: number;
  color: boolean;
  now?: number;
  maxWordRows?: number;
};

export function renderTestScreen(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const lines = [
    "Monkeytype TUI",
    renderSummary(snapshot),
    "",
    renderWords(snapshot, options),
    "",
    renderStatus(snapshot, options),
    "ctrl+r restart  enter finish  esc/ctrl+c quit",
  ];

  const background = options.color ? rgbBackground(serikaDarkTheme.bg) : "";
  return `${ansi.clear}${background}${lines.join("\n")}${ansi.reset}`;
}

export function renderWords(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  if (snapshot.config.mode === "zen") {
    return renderZenInput(snapshot, options);
  }

  const target = graphemes(snapshot.target);
  const input = graphemes(snapshot.input);
  const output: string[] = [];
  let lineWidth = 0;
  let rows = 1;
  const maxRows = options.maxWordRows ?? 5;
  const maxColumns = Math.max(options.columns, 20);

  for (let index = 0; index < target.length; index++) {
    const targetPart = target[index] as string;
    const inputPart = input[index];
    const rendered = renderPart(
      targetPart,
      inputPart,
      index === input.length,
      options,
    );
    const width = cellWidth(targetPart);

    if (lineWidth + width > maxColumns) {
      if (rows >= maxRows) {
        output.push(colorize(" ...", "sub", options));
        return output.join("");
      }
      output.push("\n");
      rows++;
      lineWidth = 0;
    }

    output.push(rendered);
    lineWidth += width;
  }

  for (const extra of input.slice(target.length)) {
    output.push(colorize(extra, "error", options));
  }

  return output.join("");
}

function renderZenInput(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const input = graphemes(snapshot.input);
  if (input.length === 0) return "[type freely]";
  const output: string[] = [];
  let lineWidth = 0;
  const maxColumns = Math.max(options.columns, 20);

  for (const part of input) {
    const width = cellWidth(part);
    if (lineWidth + width > maxColumns) {
      output.push("\n");
      lineWidth = 0;
    }
    output.push(colorize(part, "text", options));
    lineWidth += width;
  }

  return output.join("");
}

function renderSummary(snapshot: EngineSnapshot): string {
  const mode2 =
    snapshot.config.mode === "time"
      ? `${snapshot.config.mode2}s`
      : String(snapshot.config.mode2);
  return `${snapshot.config.mode} ${mode2}  ${snapshot.config.language}`;
}

function renderStatus(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const typed = graphemes(snapshot.input).length;
  if (snapshot.config.mode === "time") {
    return [
      `status ${snapshot.status}`,
      `time ${remainingSeconds(snapshot, options.now).toFixed(0)}s`,
      `chars ${typed}`,
    ].join("  ");
  }

  if (snapshot.config.mode === "zen") {
    return [`status ${snapshot.status}`, `chars ${typed}`].join("  ");
  }

  return [
    `status ${snapshot.status}`,
    `chars ${typed}/${graphemes(snapshot.target).length}`,
  ].join("  ");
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
  return options.color
    ? `${ansi.inverse}${part}${ansi.reset}`
    : `[${targetPart}]`;
}

function colorize(
  value: string,
  style: "text" | "sub" | "error",
  options: RenderOptions,
): string {
  if (!options.color) return value;
  return `${rgbForeground(serikaDarkTheme[style])}${value}${ansi.reset}`;
}
