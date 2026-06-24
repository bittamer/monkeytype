import type { TuiConfig } from "../config.js";
import { ansi, background, colorize } from "../spike/ansi.js";
import type { RenderOptions } from "./test.js";

export function renderSettingsScreen(
  config: TuiConfig,
  options: RenderOptions,
): string {
  const lines = [
    "Monkeytype TUI",
    "Settings",
    "",
    "test",
    `  mode           ${config.mode}`,
    `  words          ${config.words}`,
    `  time           ${config.time}s`,
    `  language       ${config.language}`,
    `  quote length   ${quoteLengthName(config.quoteLength)}`,
    `  funbox         ${config.funboxes.length > 0 ? config.funboxes.join(", ") : "none"}`,
    "",
    "behavior",
    `  punctuation    ${onOff(config.punctuation)}`,
    `  numbers        ${onOff(config.numbers)}`,
    `  difficulty     ${config.difficulty}`,
    `  stop errors    ${config.stopOnError}`,
    `  save results   ${onOff(config.resultSaving)}`,
    "",
    "appearance",
    `  theme          ${config.theme}`,
    `  color          ${config.colorMode}`,
    `  compact        ${onOff(config.compactMode)}`,
    `  word rows      ${config.maxWordRows}`,
    "",
    "keys",
    "  w/t/o mode     p punctuation    n numbers",
    "  d difficulty   s stop errors    r save results",
    "  c compact",
    "  +/- limit      enter/esc close    q quit",
  ];

  lines[0] = colorize(lines[0] ?? "", "main", options);
  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}

function onOff(value: boolean): string {
  return value ? "on" : "off";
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
