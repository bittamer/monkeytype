import type { AnsiTheme, ResolvedColorMode } from "../spike/ansi.js";

export type RenderOptions = {
  columns: number;
  rows?: number;
  color: boolean;
  colorMode?: ResolvedColorMode;
  theme?: AnsiTheme;
  screenControls?: boolean;
  now?: number;
  maxWordRows?: number;
  compact?: boolean;
  showCommandHints?: boolean;
};
