import type { EngineSnapshot } from "@monkeytype/typing-core";
import { ansi, rgbBackground, rgbForeground, serikaDarkTheme } from "./ansi.js";
import { cellWidth, graphemes } from "./unicode.js";

export type RenderOptions = {
  columns: number;
  color: boolean;
};

export function renderSpike(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const lines = [
    "Monkeytype TUI",
    "",
    renderWords(snapshot, options),
    "",
    renderStatus(snapshot),
    "ctrl+r restart  esc/ctrl+c quit",
  ];

  const background = options.color ? rgbBackground(serikaDarkTheme.bg) : "";
  return `${ansi.clear}${background}${lines.join("\n")}${ansi.reset}`;
}

export function renderWords(
  snapshot: EngineSnapshot,
  options: RenderOptions,
): string {
  const target = graphemes(snapshot.target);
  const input = graphemes(snapshot.input);
  const output: string[] = [];
  let lineWidth = 0;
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
      output.push("\n");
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

function renderStatus(snapshot: EngineSnapshot): string {
  if (snapshot.result === null) {
    const typed = graphemes(snapshot.input).length;
    const total = graphemes(snapshot.target).length;
    return `status ${snapshot.status}  chars ${typed}/${total}`;
  }

  const stats = snapshot.result;
  return [
    `wpm ${stats.wpm.toFixed(2)}`,
    `raw ${stats.rawWpm.toFixed(2)}`,
    `acc ${stats.accuracy.toFixed(2)}%`,
    `duration ${stats.durationSeconds.toFixed(2)}s`,
    `chars ${stats.charStats.correct}/${stats.charStats.incorrect}/${stats.charStats.extra}/${stats.charStats.missed}`,
  ].join("  ");
}
