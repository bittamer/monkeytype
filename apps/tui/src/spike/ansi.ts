import type { TerminalTheme } from "@monkeytype/terminal-assets";
import type { ColorMode } from "../config.js";

export type Rgb = readonly [red: number, green: number, blue: number];
export type ResolvedColorMode = "none" | "256" | "truecolor";
export type ColorRenderOptions = {
  color: boolean;
  colorMode?: ResolvedColorMode;
  theme?: AnsiTheme;
};

export type AnsiTheme = {
  bg: Rgb;
  main: Rgb;
  caret: Rgb;
  sub: Rgb;
  subAlt: Rgb;
  text: Rgb;
  error: Rgb;
  errorExtra: Rgb;
};

export const serikaDarkTheme: AnsiTheme = {
  bg: [50, 52, 55],
  main: [226, 183, 20],
  caret: [226, 183, 20],
  sub: [100, 102, 105],
  subAlt: [42, 44, 47],
  text: [209, 209, 209],
  error: [218, 51, 51],
  errorExtra: [121, 43, 43],
};

export const ansi = {
  clear: "\x1b[2J\x1b[H",
  hideCursor: "\x1b[?25l",
  showCursor: "\x1b[?25h",
  reset: "\x1b[0m",
  bold: "\x1b[1m",
  dim: "\x1b[2m",
  inverse: "\x1b[7m",
};

export function rgbForeground(color: Rgb): string {
  return `\x1b[38;2;${color[0]};${color[1]};${color[2]}m`;
}

export function rgbBackground(color: Rgb): string {
  return `\x1b[48;2;${color[0]};${color[1]};${color[2]}m`;
}

export function ansiForeground(color: Rgb, mode: ResolvedColorMode): string {
  if (mode === "none") return "";
  if (mode === "256") return `\x1b[38;5;${rgbToAnsi256(color)}m`;
  return rgbForeground(color);
}

export function ansiBackground(color: Rgb, mode: ResolvedColorMode): string {
  if (mode === "none") return "";
  if (mode === "256") return `\x1b[48;5;${rgbToAnsi256(color)}m`;
  return rgbBackground(color);
}

export function background(options: ColorRenderOptions): string {
  const mode = renderColorMode(options);
  if (mode === "none") return "";
  return ansiBackground(renderTheme(options).bg, mode);
}

export function colorize(
  value: string,
  slot: keyof Pick<
    AnsiTheme,
    "main" | "caret" | "sub" | "text" | "error" | "errorExtra"
  >,
  options: ColorRenderOptions,
): string {
  const mode = renderColorMode(options);
  if (mode === "none") return value;
  return `${ansiForeground(renderTheme(options)[slot], mode)}${value}${ansi.reset}`;
}

export function renderColorMode(
  options: ColorRenderOptions,
): ResolvedColorMode {
  return options.color ? (options.colorMode ?? "truecolor") : "none";
}

export function renderTheme(options: ColorRenderOptions): AnsiTheme {
  return options.theme ?? serikaDarkTheme;
}

export function resolveColorMode(
  configured: ColorMode,
  terminal: { color: boolean; color256?: boolean; colorDepth?: number },
): ResolvedColorMode {
  if (configured === "none" || !terminal.color) return "none";
  if (configured === "truecolor") return "truecolor";
  if (configured === "256") return terminal.color256 === false ? "none" : "256";
  if ((terminal.colorDepth ?? 0) >= 24) return "truecolor";
  return terminal.color256 === false ? "none" : "256";
}

export function themeFromTerminalTheme(theme: TerminalTheme): AnsiTheme {
  return {
    bg: hexToRgb(theme.bg),
    main: hexToRgb(theme.main),
    caret: hexToRgb(theme.caret),
    sub: hexToRgb(theme.sub),
    subAlt: hexToRgb(theme.subAlt),
    text: hexToRgb(theme.text),
    error: hexToRgb(theme.error),
    errorExtra: hexToRgb(theme.errorExtra),
  };
}

export function stripAnsi(value: string): string {
  let output = "";
  for (let index = 0; index < value.length; index++) {
    const char = value[index];
    if (char !== "\u001b" || value[index + 1] !== "[") {
      output += char;
      continue;
    }

    index += 2;
    while (index < value.length && !/[A-Za-z]/u.test(value[index] as string)) {
      index++;
    }
  }
  return output;
}

function hexToRgb(hex: string): Rgb {
  const normalized = normalizeHexRgb(hex);
  return [
    Number.parseInt(normalized.slice(1, 3), 16),
    Number.parseInt(normalized.slice(3, 5), 16),
    Number.parseInt(normalized.slice(5, 7), 16),
  ];
}

function normalizeHexRgb(hex: string): string {
  if (hex.length === 4 || hex.length === 5) {
    return `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  }
  return hex.slice(0, 7);
}

function rgbToAnsi256(color: Rgb): number {
  const [red, green, blue] = color;
  if (Math.abs(red - green) < 8 && Math.abs(green - blue) < 8) {
    if (red < 8) return 16;
    if (red > 248) return 231;
    return Math.round(((red - 8) / 247) * 24) + 232;
  }
  const r = Math.round((red / 255) * 5);
  const g = Math.round((green / 255) * 5);
  const b = Math.round((blue / 255) * 5);
  return 16 + 36 * r + 6 * g + b;
}
