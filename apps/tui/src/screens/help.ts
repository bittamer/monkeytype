import type { TuiConfig } from "../config.js";
import { colorize } from "../spike/ansi.js";
import { renderScreen } from "./layout.js";
import type { RenderOptions } from "./types.js";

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
    "  esc             back/cancel; quits typing/dashboard/result",
    "  ctrl+c          quit immediately",
    "  q               quit from non-text screens",
    "",
    "result",
    "  c               continue with new content",
    "  enter or tab    redo same content",
    "  s               stats",
    "  m               menu",
    "",
    "screens",
    "  t               typing test from dashboard",
    "  s               stats from dashboard",
    "  h               history from dashboard",
    "  #               tags from dashboard/result",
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
  return renderScreen(lines, options);
}
