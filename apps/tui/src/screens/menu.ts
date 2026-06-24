import type { TuiConfig } from "../config.js";
import { colorize } from "../spike/ansi.js";
import { renderScreen } from "./layout.js";
import type { RenderOptions } from "./types.js";

export function renderMenuScreen(
  config: TuiConfig,
  options: RenderOptions,
): string {
  const mode2 = currentModeDetail(config);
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

  return renderScreen(lines, options);
}

function currentModeDetail(config: TuiConfig): string {
  if (config.mode === "time") return `${config.time}s`;
  if (config.mode === "words") return String(config.words);
  if (config.mode === "quote") return quoteLengthName(config.quoteLength);
  if (config.mode === "custom") {
    if (config.customText !== null) {
      return String(
        config.customText.trim().split(/\s+/u).filter(Boolean).length,
      );
    }
    return config.customTextName ?? "text";
  }
  return "free";
}

function quoteLengthName(value: TuiConfig["quoteLength"]): string {
  switch (value) {
    case 0:
      return "short";
    case 1:
      return "medium";
    case 2:
      return "long";
    case 3:
      return "thicc";
    default:
      return "unknown";
  }
}
