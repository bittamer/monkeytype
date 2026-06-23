import type { TuiConfig } from "../config.js";
import { ansi, rgbBackground, serikaDarkTheme } from "../spike/ansi.js";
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
    "",
    "enter/esc close",
  ];

  const background = options.color ? rgbBackground(serikaDarkTheme.bg) : "";
  return `${ansi.clear}${background}${lines.join("\n")}${ansi.reset}`;
}

function onOff(value: boolean): string {
  return value ? "on" : "off";
}
