import type { TuiConfig } from "../config.js";
import { ansi, background, colorize } from "../spike/ansi.js";
import type { RenderOptions } from "./test.js";

export function renderHelpScreen(
  config: TuiConfig,
  options: RenderOptions,
): string {
  const lines = [
    "Monkeytype TUI",
    "Help",
    "",
    "typing",
    "  type text       insert",
    "  backspace       delete char",
    "  ctrl+w          delete word",
    "  enter           finish / close",
    "  ctrl+r or tab   restart",
    "  esc or ctrl+c   back / quit",
    "",
    "screens",
    `  ${config.keybindings.settings}  settings`,
    `  ${config.keybindings.commandPalette}  command palette`,
    `  ${config.keybindings.help}  help`,
    "",
    "terminal notes",
    "  Unicode input is supported after the terminal commits it.",
    "  IME preview and bidi layout are terminal-dependent.",
    "",
    "enter/esc close",
  ];

  lines[0] = colorize(lines[0] ?? "", "main", options);
  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}
