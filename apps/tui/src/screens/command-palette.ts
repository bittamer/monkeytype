import type { TuiConfig } from "../config.js";
import { ansi, background, colorize } from "../spike/ansi.js";
import type { RenderOptions } from "./test.js";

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
  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}

function onOff(value: boolean): string {
  return value ? "on" : "off";
}
