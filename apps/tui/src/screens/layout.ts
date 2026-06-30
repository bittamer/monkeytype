import { ansi, background, stripAnsi } from "../spike/ansi.js";
import { cellWidth, graphemes } from "../spike/unicode.js";
import type { RenderOptions } from "./types.js";

export function renderScreen(lines: string[], options: RenderOptions): string {
  const fitted = fitScreenLines(lines, options);
  const controls = options.screenControls !== false;
  return `${controls ? ansi.clear : ""}${background(options)}${fitted.join("\n")}${controls ? ansi.reset : ""}`;
}

export function renderScreenWithFooter(
  lines: string[],
  footer: string,
  options: RenderOptions,
): string {
  const rows =
    options.rows === undefined
      ? Number.MAX_SAFE_INTEGER
      : Math.max(Math.floor(options.rows), 1);
  if (rows === 1) return renderScreen([footer], options);
  if (rows === 2) {
    return renderScreen(
      [...fitScreenLines(lines, { ...options, rows: 1 }), footer],
      options,
    );
  }
  const bodyRows =
    rows === Number.MAX_SAFE_INTEGER ? rows : Math.max(rows - 2, 1);
  return renderScreen(
    [...fitScreenLines(lines, { ...options, rows: bodyRows }), "", footer],
    options,
  );
}

export function fitScreenLines(
  lines: string[],
  options: RenderOptions,
): string[] {
  const columns = Math.max(Math.floor(options.columns ?? 80), 1);
  const rows =
    options.rows === undefined
      ? Number.MAX_SAFE_INTEGER
      : Math.max(Math.floor(options.rows), 1);
  const wrapped = lines.flatMap((line) =>
    line.split("\n").flatMap((part) => wrapLine(part, columns)),
  );

  if (wrapped.length <= rows) return wrapped;
  if (rows === 1) return [truncatePlain("...", columns)];
  return [...wrapped.slice(0, rows - 1), truncatePlain("... more", columns)];
}

function wrapLine(line: string, columns: number): string[] {
  const plain = stripAnsi(line);
  if (cellWidth(plain) <= columns) return [line];
  if (line !== plain) return [truncatePlain(plain, columns)];

  const wrapped: string[] = [];
  let current = "";
  for (const word of line.split(" ")) {
    const wordWidth = cellWidth(word);
    if (wordWidth > columns) {
      if (current.length > 0) {
        wrapped.push(current);
        current = "";
      }
      wrapped.push(...wrapByCells(word, columns));
      continue;
    }

    const next = current.length === 0 ? word : `${current} ${word}`;
    if (cellWidth(next) <= columns) {
      current = next;
    } else {
      wrapped.push(current);
      current = word;
    }
  }
  if (current.length > 0) wrapped.push(current);
  return wrapped.length > 0 ? wrapped : [line.slice(0, columns)];
}

function truncatePlain(value: string, columns: number): string {
  if (cellWidth(value) <= columns) return value;
  if (columns <= 3) return ".".repeat(columns);
  return `${takeCells(value, columns - 3)}...`;
}

function wrapByCells(value: string, columns: number): string[] {
  const wrapped: string[] = [];
  let current = "";
  let currentWidth = 0;
  for (const part of graphemes(value)) {
    const width = cellWidth(part);
    if (current.length > 0 && currentWidth + width > columns) {
      wrapped.push(current);
      current = "";
      currentWidth = 0;
    }
    if (width > columns) {
      wrapped.push(takeCells(part, columns));
      continue;
    }
    current += part;
    currentWidth += width;
  }
  if (current.length > 0) wrapped.push(current);
  return wrapped.length > 0 ? wrapped : [""];
}

function takeCells(value: string, columns: number): string {
  let output = "";
  let width = 0;
  for (const part of graphemes(value)) {
    const partWidth = cellWidth(part);
    if (width + partWidth > columns) break;
    output += part;
    width += partWidth;
  }
  return output.length > 0 ? output : ".".repeat(Math.max(columns, 0));
}
