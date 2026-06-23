import type { Key } from "node:readline";

export type TerminalInputEvent =
  | { type: "insert"; text: string; now: number }
  | { type: "deleteBackward"; granularity: "char" | "word"; now: number }
  | { type: "restart"; now: number }
  | { type: "submit"; now: number }
  | { type: "quit"; now: number }
  | { type: "noop"; now: number };

export function normalizeKeypress(
  sequence: string | undefined,
  key: Key,
  now: number,
): TerminalInputEvent {
  if (key.ctrl === true && key.name === "c") return { type: "quit", now };
  if (key.name === "escape") return { type: "quit", now };
  if (key.ctrl === true && key.name === "r") return { type: "restart", now };
  if (key.ctrl === true && key.name === "w") {
    return { type: "deleteBackward", granularity: "word", now };
  }
  if (key.ctrl === true && key.name === "j") {
    return { type: "insert", text: "\n", now };
  }
  if (key.name === "tab") return { type: "restart", now };
  if (key.name === "backspace") {
    return { type: "deleteBackward", granularity: "char", now };
  }
  if (key.name === "return" || key.name === "enter") {
    return { type: "submit", now };
  }
  if (sequence !== undefined && isPrintable(sequence)) {
    return { type: "insert", text: sequence, now };
  }
  return { type: "noop", now };
}

function isPrintable(value: string): boolean {
  if (value.length === 0) return false;
  return Array.from(value).every((char) => {
    const codePoint = char.codePointAt(0);
    return codePoint !== undefined && codePoint > 0x1f && codePoint !== 0x7f;
  });
}
