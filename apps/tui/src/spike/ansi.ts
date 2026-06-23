export type Rgb = readonly [red: number, green: number, blue: number];

export type AnsiTheme = {
  bg: Rgb;
  main: Rgb;
  caret: Rgb;
  sub: Rgb;
  text: Rgb;
  error: Rgb;
};

export const serikaDarkTheme: AnsiTheme = {
  bg: [50, 52, 55],
  main: [226, 183, 20],
  caret: [226, 183, 20],
  sub: [100, 102, 105],
  text: [209, 209, 209],
  error: [218, 51, 51],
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
