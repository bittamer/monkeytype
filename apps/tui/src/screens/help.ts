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
    "  q               quit from non-typing screens",
    "",
    "result",
    "  c               continue with new content",
    "  enter or tab    redo same content",
    "  s               stats",
    "  m               menu",
    "",
    "screens",
    "  t               typing test from menu",
    "  s               stats from menu",
    `  ${config.keybindings.settings}  settings`,
    `  ${config.keybindings.commandPalette}  command palette`,
    `  ${config.keybindings.help}  help`,
    "",
    "terminal notes",
    "  Unicode input is supported after the terminal commits it.",
    "  IME preview and bidi rendering are terminal-dependent.",
    "",
    "enter/esc close  q quit",
  ];

  lines[0] = colorize(lines[0] ?? "", "main", options);
  return `${ansi.clear}${background(options)}${lines.join("\n")}${ansi.reset}`;
}
