import type { TuiConfig } from "../config.js";
import { ansi, background, colorize } from "../spike/ansi.js";
import type { RenderOptions } from "./test.js";

export function renderMenuScreen(
  config: TuiConfig,
  options: RenderOptions,
): string {
  const mode2 = config.mode === "time" ? `${config.time}s` : config.words;
  const lines = [
    colorize("Monkeytype TUI", "main", options),
    "Main Menu",
    "",
    `current  ${config.mode} ${mode2}  ${config.language}`,
    "",
    "1 / t / enter  typing test",
    "2 / s          stats",
    "3 / g          settings",
    "4 / h          help",
    "5 / k          command palette",
    "",
    "q or esc/ctrl+c quit",
  ];

  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}
