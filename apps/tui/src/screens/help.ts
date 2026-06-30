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
    "typing: type text, backspace delete, ctrl+w delete word, enter finish",
    "typing: ctrl+r/tab restart, esc cancel/quit typing, ctrl+c quit",
    "result: c continue, enter/tab redo, s stats, h history, l library",
    "result: # tags, p practice missed, e export, v replay, m menu, q quit",
    "dashboard: t test, s stats, h history, # tags, l library, p sessions",
    "history: / filter, o or c          export filtered history, d delete",
    "sessions: n/f/x           new/free/end session, c continue",
    "settings: w/t/o mode, p/n punctuation/numbers, +/- adjust, enter edit",
    "lists: j/k move, h/l tabs, a               stats chart mode",
    `keys: ${config.keybindings.settings} settings, ${config.keybindings.commandPalette} command palette, ${config.keybindings.help} help`,
    "",
    "terminal notes",
    "  Unicode input is supported after the terminal commits it.",
    "  IME preview and bidi rendering are terminal-dependent.",
    "  Color is optional; no-color mode keeps caret and error markers visible.",
    "",
    "enter/esc close  q quit outside text entry",
  ];

  lines[0] = colorize(lines[0] ?? "", "main", options);
  return renderScreen(lines, options);
}
