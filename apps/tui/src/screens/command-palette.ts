import type { TuiConfig } from "../config.js";
import { colorize } from "../spike/ansi.js";
import { renderScreen } from "./layout.js";
import type { RenderOptions } from "./types.js";

export function renderCommandPaletteScreen(
  config: TuiConfig,
  options: RenderOptions,
): string {
  const lines = [
    "Monkeytype TUI",
    "Command Palette",
    "",
    "press a number",
    `  1  toggle punctuation (${onOff(config.punctuation)})`,
    `  2  toggle numbers (${onOff(config.numbers)})`,
    "  3  words 25",
    "  4  time 30",
    "  5  restart test",
    "  6  open settings",
    "  7  open help",
    "  8  main menu",
    "  9  stats",
    "",
    "enter/esc close  q quit",
  ];

  lines[0] = colorize(lines[0] ?? "", "main", options);
  return renderScreen(lines, options);
}

function onOff(value: boolean): string {
  return value ? "on" : "off";
}
